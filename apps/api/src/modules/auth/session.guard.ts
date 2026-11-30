import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { parse, serialize } from 'cookie';
import type { Request, Response } from 'express';
import { APP_CONFIG, type AppConfig } from '../../config';
import { AuthService, type AuthContext, type IssuedSession } from './auth.service';

export interface AuthenticatedRequest extends Request { auth: AuthContext }
export function cookieName(config: AppConfig) { return config.NODE_ENV === 'production' ? '__Host-laado' : 'laado-session'; }
export function setSessionCookie(response: Response, config: AppConfig, session?: IssuedSession) {
  response.setHeader('Set-Cookie', serialize(cookieName(config), session?.token ?? '', {
    httpOnly: true, secure: config.NODE_ENV === 'production', sameSite: 'lax', path: '/',
    ...(session ? { expires: session.expiresAt } : { maxAge: 0 }),
  }));
}
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(@Inject(AuthService) private readonly auth: AuthService, @Inject(APP_CONFIG) private readonly config: AppConfig) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    request.auth = await this.auth.authenticate(parse(request.headers.cookie ?? '')[cookieName(this.config)]);
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && !this.auth.validCsrf(request.auth.token, request.get('X-CSRF-Token'))) {
      throw new ForbiddenException('Your security token is invalid. Refresh the page and try again.');
    }
    return true;
  }
}
