import { describe, expect, it } from 'vitest';
import { parseConfig } from './config';

const environment = {
  DATABASE_URL: 'postgresql://test:test@localhost/laado_test',
  CSRF_SECRET: 'a'.repeat(64),
  APP_ORIGIN: 'http://localhost:5173',
  SMTP_HOST: '127.0.0.1',
  SMTP_PORT: '10259',
  SMTP_SECURE: 'false',
  MAIL_FROM: 'hello@laado.local',
};
describe('environment configuration', () => {
  it('rejects insecure production origins and placeholder secrets', () => {
    expect(() => parseConfig({ ...environment, NODE_ENV: 'production' })).toThrow('APP_ORIGIN');
    expect(() => parseConfig({ ...environment, CSRF_SECRET: 'GENERATE_CSRF_SECRET' })).toThrow('CSRF_SECRET');
  });
  it('rejects incomplete SMTP credentials without disclosing their values', () => {
    expect(() => parseConfig({ ...environment, SMTP_PASSWORD: 'private-value' })).toThrow('SMTP_USER');
    expect(() => parseConfig({ ...environment, DATABASE_URL: 'a-secret-that-is-not-a-url' })).toThrow('DATABASE_URL');
    try { parseConfig({ ...environment, DATABASE_URL: 'a-secret-that-is-not-a-url' }); }
    catch (error) {
      expect(String(error)).not.toContain('a-secret-that-is-not-a-url');
    }
  });
  it('parses false as false rather than JavaScript truthiness', () => {
    expect(parseConfig(environment).SMTP_SECURE).toBe(false);
  });
});
