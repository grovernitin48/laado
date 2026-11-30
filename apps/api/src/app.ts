import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { ConsoleLogger, Controller, DynamicModule, Get, Inject, Module, ServiceUnavailableException } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { json, type Request, type Response, type NextFunction } from 'express';
import helmet from 'helmet';
import { type AppConfig } from './config';
import { Database, PlatformModule } from './platform/platform.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { HttpErrorFilter } from './common/http';

@Controller('health')
class HealthController {
  constructor(@Inject(Database) private readonly db: Database) {}
  @Get('live') live() { return { status: 'ok' }; }
  @Get('ready') async ready() {
    try { await this.db.$queryRaw`SELECT 1`; }
    catch { throw new ServiceUnavailableException('Database is unavailable.'); }
    return { status: 'ok' };
  }
}
@Module({})
class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [PlatformModule.forRoot(config), ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]), AuthModule, UsersModule],
      controllers: [HealthController],
      providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
    };
  }
}
export async function createApplication(config: AppConfig) {
  const app = await NestFactory.create(AppModule.forRoot(config), {
    bodyParser: false,
    logger: config.NODE_ENV === 'test' ? false : new ConsoleLogger({ json: true }),
  });
  app.use(helmet());
  app.use((request: Request, response: Response, next: NextFunction) => {
    response.setHeader('X-Request-Id', randomUUID());
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Referrer-Policy', 'no-referrer');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      if (request.headers.origin !== config.APP_ORIGIN || request.headers['sec-fetch-site'] === 'cross-site') {
        response.status(403).json({ statusCode: 403, code: 'ORIGIN_REJECTED', message: 'This request origin is not allowed.', requestId: response.getHeader('X-Request-Id') });
        return;
      }
      if (!request.is('application/json')) {
        response.status(415).json({ statusCode: 415, code: 'CONTENT_TYPE_REJECTED', message: 'Use application/json.', requestId: response.getHeader('X-Request-Id') });
        return;
      }
    }
    next();
  });
  app.use(json({ limit: '16kb' }));
  app.use((error: unknown, _request: Request, response: Response, next: NextFunction) => {
    if (error instanceof Error && 'type' in error && (error.type === 'entity.parse.failed' || error.type === 'entity.too.large')) {
      const status = error.type === 'entity.too.large' ? 413 : 400;
      response.status(status).json({ statusCode: status, code: 'INVALID_BODY', message: status === 413 ? 'Request body is too large.' : 'Invalid JSON body.', requestId: response.getHeader('X-Request-Id') });
      return;
    }
    next(error);
  });
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new HttpErrorFilter());
  if (config.NODE_ENV !== 'production') {
    const document = SwaggerModule.createDocument(app, new DocumentBuilder()
      .setTitle('Laado account API').setVersion('0.1.0')
      .setDescription('Cookie sessions. Mutations require the configured Origin and JSON; authenticated mutations also require X-CSRF-Token returned by login/session.')
      .addCookieAuth('laado-session').build());
    SwaggerModule.setup('api/docs', app, document, { swaggerOptions: { persistAuthorization: false } });
  }
  app.enableShutdownHooks();
  await app.init();
  return app;
}
