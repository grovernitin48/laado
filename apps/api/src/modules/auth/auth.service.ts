import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { AccountTokenType, Prisma, type User } from '@prisma/client';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import argon2 from 'argon2';
import type { ChangePasswordInput, LoginInput, RegisterInput, Session, UserProfile } from '@laado/contracts';
import { APP_CONFIG, type AppConfig } from '../../config';
import { Database, Mailer } from '../../platform/platform.module';

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
export const passwordOptions = { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 } as const;
export interface AuthContext { user: User; sessionId: string; token: string }
export interface IssuedSession { body: Session; token: string; expiresAt: Date }
export function publicUser(user: User): UserProfile {
  return { id: user.id, name: user.name, email: user.email, timezone: user.timezone, emailVerified: user.emailVerifiedAt !== null, createdAt: user.createdAt.toISOString() };
}
const emailMessage = { message: 'If this address is eligible, an email with the next step has been sent.' };

@Injectable()
export class AuthService implements OnModuleInit {
  private dummyHash = '';
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(Mailer) private readonly mailer: Mailer,
    @Inject(APP_CONFIG) private readonly configuration: AppConfig,
  ) {}
  async onModuleInit() { this.dummyHash = await argon2.hash(randomBytes(32), passwordOptions); }
  csrf(token: string) { return createHmac('sha256', this.configuration.CSRF_SECRET).update(token).digest('hex'); }
  validCsrf(token: string, provided: string | undefined) {
    if (!provided || !/^[a-f0-9]{64}$/.test(provided)) return false;
    return timingSafeEqual(Buffer.from(this.csrf(token), 'hex'), Buffer.from(provided, 'hex'));
  }
  async authenticate(token: string | undefined): Promise<AuthContext> {
    if (!token || !/^[a-f0-9]{64}$/.test(token)) throw new UnauthorizedException('Please sign in to continue.');
    const session = await this.db.session.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
    if (!session || session.expiresAt <= new Date() || !session.user.emailVerifiedAt) throw new UnauthorizedException('Your session has expired. Please sign in again.');
    return { user: session.user, sessionId: session.id, token };
  }
  async register(input: RegisterInput) {
    const passwordHash = await argon2.hash(input.password, passwordOptions);
    let user: User;
    try {
      user = await this.db.user.create({
        data: { email: input.email, name: input.name, timezone: input.timezone, passwordHash, auditEvents: { create: { action: 'ACCOUNT_CREATED' } } },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return emailMessage;
      throw error;
    }
    await this.sendToken(user, AccountTokenType.EMAIL_VERIFICATION);
    return emailMessage;
  }
  private async sendToken(user: User, type: AccountTokenType) {
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + (type === 'EMAIL_VERIFICATION' ? 24 * 60 : 30) * 60_000);
    await this.db.$transaction(async (tx) => {
      // Serializing issuance on the user prevents simultaneous resends accumulating valid tokens.
      await tx.user.update({ where: { id: user.id }, data: { updatedAt: new Date() } });
      await tx.accountToken.deleteMany({ where: { userId: user.id, type } });
      await tx.accountToken.create({ data: { userId: user.id, tokenHash: hashToken(token), type, expiresAt } });
    });
    await this.mailer.sendLink(user.email, token, type === 'EMAIL_VERIFICATION' ? 'verify-email' : 'reset-password');
  }
  async requestEmail(email: string, type: AccountTokenType) {
    const user = await this.db.user.findUnique({ where: { email } });
    if (user && (type !== 'EMAIL_VERIFICATION' || !user.emailVerifiedAt)) await this.sendToken(user, type);
    return emailMessage;
  }
  async verifyEmail(token: string) {
    await this.db.$transaction(async (tx) => {
      const accountToken = await this.consumeToken(tx, token, AccountTokenType.EMAIL_VERIFICATION);
      await tx.user.update({ where: { id: accountToken.userId }, data: { emailVerifiedAt: new Date() } });
      await tx.accountToken.deleteMany({ where: { userId: accountToken.userId, type: AccountTokenType.EMAIL_VERIFICATION } });
      await tx.auditEvent.create({ data: { userId: accountToken.userId, action: 'EMAIL_VERIFIED' } });
    });
    return { message: 'Email verified. You can now sign in.' };
  }
  private async consumeToken(tx: Prisma.TransactionClient, token: string, type: AccountTokenType) {
    const record = await tx.accountToken.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!record || record.type !== type || record.expiresAt <= new Date()) throw new BadRequestException('This link is invalid or has expired. Request a new one.');
    // Match issuance/password-change lock order: user first, then tokens.
    const user = await tx.user.updateMany({ where: { id: record.userId }, data: { updatedAt: new Date() } });
    if (user.count !== 1) throw new BadRequestException('This link is invalid or has expired.');
    const consumed = await tx.accountToken.deleteMany({ where: { id: record.id, expiresAt: { gt: new Date() } } });
    if (consumed.count !== 1) throw new BadRequestException('This link has already been used.');
    return record;
  }
  private async issue(tx: Prisma.TransactionClient, user: User): Promise<IssuedSession> {
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + this.configuration.SESSION_DAYS * 86_400_000);
    await tx.session.deleteMany({ where: { userId: user.id, expiresAt: { lte: new Date() } } });
    // Cap concurrent sessions without preventing a legitimate new login.
    const previous = await tx.session.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, select: { id: true }, skip: 9 });
    if (previous.length) await tx.session.deleteMany({ where: { id: { in: previous.map((session) => session.id) } } });
    await tx.session.create({ data: { userId: user.id, tokenHash: hashToken(token), expiresAt } });
    return { token, expiresAt, body: { user: publicUser(user), csrfToken: this.csrf(token) } };
  }
  async login(input: LoginInput) {
    const user = await this.db.user.findUnique({ where: { email: input.email } });
    const valid = await argon2.verify(user?.passwordHash ?? this.dummyHash, input.password);
    if (!user || !valid) throw new UnauthorizedException('Email or password is incorrect.');
    if (!user.emailVerifiedAt) throw new ForbiddenException('Verify your email before signing in. You can request a new link below.');
    return this.db.$transaction(async (tx) => {
      const current = await tx.user.updateMany({ where: { id: user.id, passwordVersion: user.passwordVersion }, data: { lastLoginAt: new Date() } });
      if (current.count !== 1) throw new UnauthorizedException('Your credentials changed. Please sign in again.');
      await tx.auditEvent.create({ data: { userId: user.id, action: 'SIGNED_IN' } });
      return this.issue(tx, user);
    });
  }
  async logout(auth: AuthContext) {
    await this.db.$transaction([
      this.db.session.deleteMany({ where: { id: auth.sessionId, userId: auth.user.id } }),
      this.db.auditEvent.create({ data: { userId: auth.user.id, action: 'SIGNED_OUT' } }),
    ]);
    return { message: 'You have been signed out.' };
  }
  async checkPassword(user: User, password: string) {
    if (!await argon2.verify(user.passwordHash, password)) throw new UnauthorizedException('Your current password is incorrect.');
  }
  async changePassword(auth: AuthContext, input: ChangePasswordInput) {
    await this.checkPassword(auth.user, input.currentPassword);
    const passwordHash = await argon2.hash(input.newPassword, passwordOptions);
    return this.db.$transaction(async (tx) => {
      const update = await tx.user.updateMany({
        where: { id: auth.user.id, passwordVersion: auth.user.passwordVersion },
        data: { passwordHash, passwordVersion: { increment: 1 } },
      });
      if (update.count !== 1) throw new ConflictException('Your credentials changed. Please sign in again.');
      await tx.session.deleteMany({ where: { userId: auth.user.id } });
      await tx.accountToken.deleteMany({ where: { userId: auth.user.id, type: AccountTokenType.PASSWORD_RESET } });
      await tx.auditEvent.create({ data: { userId: auth.user.id, action: 'PASSWORD_CHANGED' } });
      return this.issue(tx, auth.user);
    });
  }
  async resetPassword(token: string, password: string) {
    const passwordHash = await argon2.hash(password, passwordOptions);
    await this.db.$transaction(async (tx) => {
      const record = await this.consumeToken(tx, token, AccountTokenType.PASSWORD_RESET);
      await tx.user.update({ where: { id: record.userId }, data: { passwordHash, passwordVersion: { increment: 1 } } });
      await tx.session.deleteMany({ where: { userId: record.userId } });
      await tx.accountToken.deleteMany({ where: { userId: record.userId, type: AccountTokenType.PASSWORD_RESET } });
      await tx.auditEvent.create({ data: { userId: record.userId, action: 'PASSWORD_RESET' } });
    });
    return { message: 'Password reset. Sign in with your new password.' };
  }
}
