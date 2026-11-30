import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { z } from 'zod';
import {
  changePasswordSchema, emailRequestSchema, loginSchema, messageSchema, registerSchema, resetPasswordSchema, sessionSchema, tokenSchema,
  type ChangePasswordInput, type LoginInput, type RegisterInput,
} from '@laado/contracts';
import { APP_CONFIG, type AppConfig } from '../../config';
import { AcceptedResponseSchema, BodySchema, ResponseSchema, SchemaPipe } from '../../common/http';
import { AuthService, publicUser } from './auth.service';
import { SessionGuard, setSessionCookie, type AuthenticatedRequest } from './session.guard';

@ApiTags('Authentication')
@ApiHeader({ name: 'X-CSRF-Token', required: false, description: 'Required for logout/change-password. Obtain from login or session.' })
@Controller('auth')
@Throttle({ default: { limit: 10, ttl: 60_000 } })
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService, @Inject(APP_CONFIG) private readonly config: AppConfig) {}

  @Post('register') @HttpCode(202) @BodySchema(registerSchema)
  @AcceptedResponseSchema(messageSchema)
  register(@Body(new SchemaPipe(registerSchema)) input: RegisterInput) { return this.auth.register(input); }

  @Post('login') @HttpCode(200) @BodySchema(loginSchema) @ResponseSchema(sessionSchema)
  async login(@Body(new SchemaPipe(loginSchema)) input: LoginInput, @Res({ passthrough: true }) response: Response) {
    const session = await this.auth.login(input);
    setSessionCookie(response, this.config, session);
    return session.body;
  }

  @Get('session') @UseGuards(SessionGuard) @ApiCookieAuth() @ResponseSchema(sessionSchema)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  session(@Req() request: AuthenticatedRequest) { return { user: publicUser(request.auth.user), csrfToken: this.auth.csrf(request.auth.token) }; }

  @Post('logout') @HttpCode(200) @UseGuards(SessionGuard) @ApiCookieAuth() @ResponseSchema(messageSchema)
  async logout(@Req() request: AuthenticatedRequest, @Res({ passthrough: true }) response: Response) {
    const result = await this.auth.logout(request.auth);
    setSessionCookie(response, this.config);
    return result;
  }

  @Post('verify-email') @HttpCode(200) @BodySchema(tokenSchema) @ResponseSchema(messageSchema)
  verify(@Body(new SchemaPipe(tokenSchema)) input: z.infer<typeof tokenSchema>) { return this.auth.verifyEmail(input.token); }

  @Post('resend-verification') @HttpCode(202) @BodySchema(emailRequestSchema)
  @AcceptedResponseSchema(messageSchema)
  resend(@Body(new SchemaPipe(emailRequestSchema)) input: z.infer<typeof emailRequestSchema>) { return this.auth.requestEmail(input.email, 'EMAIL_VERIFICATION'); }

  @Post('forgot-password') @HttpCode(202) @BodySchema(emailRequestSchema)
  @AcceptedResponseSchema(messageSchema)
  forgot(@Body(new SchemaPipe(emailRequestSchema)) input: z.infer<typeof emailRequestSchema>) { return this.auth.requestEmail(input.email, 'PASSWORD_RESET'); }

  @Post('reset-password') @HttpCode(200) @BodySchema(resetPasswordSchema) @ResponseSchema(messageSchema)
  reset(@Body(new SchemaPipe(resetPasswordSchema)) input: z.infer<typeof resetPasswordSchema>) { return this.auth.resetPassword(input.token, input.password); }

  @Post('change-password') @HttpCode(200) @UseGuards(SessionGuard) @ApiCookieAuth() @BodySchema(changePasswordSchema) @ResponseSchema(sessionSchema)
  async change(@Req() request: AuthenticatedRequest, @Body(new SchemaPipe(changePasswordSchema)) input: ChangePasswordInput, @Res({ passthrough: true }) response: Response) {
    const session = await this.auth.changePassword(request.auth, input);
    setSessionCookie(response, this.config, session);
    return session.body;
  }
}
