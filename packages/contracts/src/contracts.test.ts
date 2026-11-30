import { describe, expect, it } from 'vitest';
import { changePasswordSchema, profileSchema, registerSchema } from './index';

describe('account inputs', () => {
  it('normalizes email without modifying a password', () => {
    const result = registerSchema.parse({ name: ' Ada ', email: ' ADA@EXAMPLE.COM ', password: ' long passphrase ', timezone: 'UTC' });
    expect(result).toMatchObject({ name: 'Ada', email: 'ada@example.com', password: ' long passphrase ' });
  });
  it('rejects short passwords and attempts to inject ownership fields', () => {
    const input = { name: 'Ada', email: 'ada@example.com', password: 'long passphrase', timezone: 'UTC' };
    expect(registerSchema.safeParse({ ...input, password: 'short' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...input, userId: 'another-user' }).success).toBe(false);
  });
  it('rejects unchanged passwords and invalid timezones', () => {
    expect(changePasswordSchema.safeParse({ currentPassword: 'a long password', newPassword: 'a long password' }).success).toBe(false);
    expect(profileSchema.safeParse({ name: 'Ada', timezone: 'Not/A_Timezone' }).success).toBe(false);
  });
});
