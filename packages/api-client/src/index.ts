import {
  activitySchema, errorSchema, exportSchema, messageSchema, sessionSchema, userSchema,
  type ChangePasswordInput, type LoginInput, type ProfileInput, type RegisterInput,
} from '@laado/contracts';
import { z } from 'zod';

export class ApiError extends Error {
  constructor(public readonly status: number, message: string, public readonly requestId?: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export function createApiClient(options: { baseUrl: string; fetch: typeof fetch; getCsrfToken: () => string | undefined }) {
  async function request<T>(path: string, schema: z.ZodType<T>, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const csrf = options.getCsrfToken();
    if (csrf) headers['X-CSRF-Token'] = csrf;
    const response = await options.fetch(`${options.baseUrl}${path}`, {
      method, headers, credentials: 'include', ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const value: unknown = await response.json();
    if (!response.ok) {
      const error = errorSchema.safeParse(value);
      throw new ApiError(response.status, error.success ? error.data.message : 'The request could not be completed.', error.success ? error.data.requestId : undefined);
    }
    return schema.parse(value);
  }
  return {
    session: () => request('/auth/session', sessionSchema),
    register: (input: RegisterInput) => request('/auth/register', messageSchema, input),
    login: (input: LoginInput) => request('/auth/login', sessionSchema, input),
    logout: () => request('/auth/logout', messageSchema, {}),
    verifyEmail: (token: string) => request('/auth/verify-email', messageSchema, { token }),
    resendVerification: (email: string) => request('/auth/resend-verification', messageSchema, { email }),
    forgotPassword: (email: string) => request('/auth/forgot-password', messageSchema, { email }),
    resetPassword: (token: string, password: string) => request('/auth/reset-password', messageSchema, { token, password }),
    changePassword: (input: ChangePasswordInput) => request('/auth/change-password', sessionSchema, input),
    updateProfile: (input: ProfileInput) => request('/users/me', userSchema, input, 'PATCH'),
    activity: () => request('/users/me/activity', activitySchema),
    exportAccount: (password: string) => request('/users/me/export', exportSchema, { password }),
    deleteAccount: (password: string) => request('/users/me', messageSchema, { password }, 'DELETE'),
  };
}
