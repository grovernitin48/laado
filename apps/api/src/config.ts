import { resolve } from 'node:path';
import { config } from 'dotenv';
import { z } from 'zod';

export const APP_CONFIG = Symbol('APP_CONFIG');
const repositoryRoot = resolve(__dirname, '../../..');
export class ConfigurationError extends Error {
  override name = 'ConfigurationError';
}
const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().url().refine((value) => URL.canParse(value) && ['postgres:', 'postgresql:'].includes(new URL(value).protocol)),
  CSRF_SECRET: z.string().min(32).refine((value) => !value.includes('GENERATE_')),
  APP_ORIGIN: z.string().url().refine((value) => URL.canParse(value) && ['http:', 'https:'].includes(new URL(value).protocol) && new URL(value).origin === value, 'Use an HTTP(S) origin without a trailing slash or path.'),
  SESSION_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535),
  SMTP_SECURE: z.enum(['true', 'false']).transform((value) => value === 'true'),
  SMTP_USER: z.string().default(''),
  SMTP_PASSWORD: z.string().default(''),
  MAIL_FROM: z.string().email(),
  // A relative storage directory is anchored to the repository root, never the current working directory.
  STORAGE_DIR: z.string().min(1).default('.laado-storage').transform((value) => resolve(repositoryRoot, value)),
}).superRefine((value, context) => {
  if (value.NODE_ENV === 'production' && !value.APP_ORIGIN.startsWith('https://')) {
    context.addIssue({ code: 'custom', path: ['APP_ORIGIN'], message: 'Production requires HTTPS.' });
  }
  if (Boolean(value.SMTP_USER) !== Boolean(value.SMTP_PASSWORD)) {
    context.addIssue({ code: 'custom', path: ['SMTP_USER'], message: 'SMTP credentials must be provided together.' });
  }
});
export type AppConfig = z.infer<typeof environmentSchema>;
export function parseConfig(environment: Record<string, string | undefined>): AppConfig {
  const parsed = environmentSchema.safeParse(environment);
  if (!parsed.success) {
    // Report field names only: validation errors must not expose credential values.
    throw new ConfigurationError(`Invalid configuration: ${parsed.error.issues.map((issue) => issue.path.join('.')).join(', ')}`);
  }
  return parsed.data;
}
export function loadConfig(): AppConfig {
  config({ path: resolve(repositoryRoot, '.env'), quiet: true });
  return parseConfig(process.env);
}
