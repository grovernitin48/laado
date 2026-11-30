import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Injectable, Logger, PipeTransform, BadRequestException } from '@nestjs/common';
import { ApiAcceptedResponse, ApiBody, ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import type { SchemaObject } from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';

export function BodySchema(schema: z.ZodType) {
  return ApiBody({ schema: zodToJsonSchema(schema, { $refStrategy: 'none' }) as SchemaObject });
}
export function ResponseSchema(schema: z.ZodType) {
  return ApiOkResponse({ schema: zodToJsonSchema(schema, { $refStrategy: 'none' }) as SchemaObject });
}
export function CreatedResponseSchema(schema: z.ZodType) {
  return ApiCreatedResponse({ schema: zodToJsonSchema(schema, { $refStrategy: 'none' }) as SchemaObject });
}
export function AcceptedResponseSchema(schema: z.ZodType) {
  return ApiAcceptedResponse({ schema: zodToJsonSchema(schema, { $refStrategy: 'none' }) as SchemaObject });
}

@Injectable()
export class SchemaPipe implements PipeTransform<unknown> {
  constructor(private readonly schema: z.ZodType) {}
  transform(value: unknown) {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) throw new BadRequestException('Check the supplied fields and try again.');
    return parsed.data;
  }
}

@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpErrorFilter.name);
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const request = host.switchToHttp().getRequest<Request>();
    const status = error instanceof HttpException ? error.getStatus() : 500;
    const requestId = String(response.getHeader('X-Request-Id'));
    if (status >= 500) {
      this.logger.error({ event: 'request_failed', requestId, method: request.method, status, errorType: error instanceof Error ? error.name : 'Unknown' });
    }
    response.status(status).json({
      statusCode: status,
      code: status === 429 ? 'RATE_LIMITED' : status >= 500 ? 'SERVICE_ERROR' : 'REQUEST_REJECTED',
      message: error instanceof HttpException ? error.message : 'Something went wrong. Please try again.',
      requestId,
    });
  }
}
