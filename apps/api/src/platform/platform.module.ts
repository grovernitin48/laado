import { DynamicModule, Global, Inject, Injectable, Module, OnModuleDestroy, OnModuleInit, ServiceUnavailableException, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import nodemailer from 'nodemailer';
import { APP_CONFIG, type AppConfig } from '../config';
import { LocalObjectStorage, OBJECT_STORAGE } from './object-storage';

@Injectable()
export class Database extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(@Inject(APP_CONFIG) configuration: AppConfig) {
    super({ datasources: { db: { url: configuration.DATABASE_URL } } });
  }
  async onModuleInit() { await this.$connect(); }
  async onModuleDestroy() { await this.$disconnect(); }
}

@Injectable()
export class Mailer implements OnModuleDestroy {
  private readonly logger = new Logger(Mailer.name);
  private readonly transport;
  constructor(@Inject(APP_CONFIG) private readonly configuration: AppConfig) {
    this.transport = nodemailer.createTransport({
      host: configuration.SMTP_HOST,
      port: configuration.SMTP_PORT,
      secure: configuration.SMTP_SECURE,
      requireTLS: configuration.NODE_ENV === 'production',
      ...(configuration.SMTP_USER ? { auth: { user: configuration.SMTP_USER, pass: configuration.SMTP_PASSWORD } } : {}),
      connectionTimeout: 10_000,
      socketTimeout: 15_000,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
  }
  async sendLink(email: string, token: string, purpose: 'verify-email' | 'reset-password') {
    const verification = purpose === 'verify-email';
    const link = `${this.configuration.APP_ORIGIN}/${purpose}#token=${token}`;
    try {
      await this.transport.sendMail({
        from: this.configuration.MAIL_FROM,
        to: email,
        subject: verification ? 'Verify your Laado email' : 'Reset your Laado password',
        text: `${verification ? 'Welcome to Laado. Verify your email' : 'Reset your Laado password'} using this link:\n\n${link}\n\nThis link expires in ${verification ? '24 hours' : '30 minutes'} and can be used once. If you did not request it, ignore this email.`,
      });
    } catch {
      this.logger.error({ event: 'email_delivery_failed', purpose });
      throw new ServiceUnavailableException('Email delivery is unavailable. Please request a new link shortly.');
    }
  }
  onModuleDestroy() { this.transport.close(); }
}

@Global()
@Module({})
export class PlatformModule {
  static forRoot(configuration: AppConfig): DynamicModule {
    return {
      module: PlatformModule,
      providers: [
        { provide: APP_CONFIG, useValue: configuration },
        { provide: OBJECT_STORAGE, useFactory: () => new LocalObjectStorage(configuration.STORAGE_DIR) },
        Database,
        Mailer,
      ],
      exports: [APP_CONFIG, OBJECT_STORAGE, Database, Mailer],
    };
  }
}
