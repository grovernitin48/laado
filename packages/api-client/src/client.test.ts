import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient } from './index';

describe('platform-independent API client', () => {
  it('includes cookies and CSRF on an authenticated mutation', async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ message: 'Signed out.' }), { status: 200 }));
    const client = createApiClient({ baseUrl: 'https://example.test/api/v1', fetch: transport, getCsrfToken: () => 'csrf-value' });
    await client.logout();
    expect(transport).toHaveBeenCalledWith('https://example.test/api/v1/auth/logout', expect.objectContaining({
      method: 'POST', credentials: 'include', headers: expect.objectContaining({ 'X-CSRF-Token': 'csrf-value' }),
    }));
  });
  it('preserves API errors and rejects malformed success responses', async () => {
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ statusCode: 401, code: 'REQUEST_REJECTED', message: 'Sign in again.', requestId: 'request-1' }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ user: {} }), { status: 200 }));
    const client = createApiClient({ baseUrl: '/api/v1', fetch: transport, getCsrfToken: () => undefined });
    await expect(client.session()).rejects.toMatchObject({ name: 'ApiError', status: 401, requestId: 'request-1' });
    await expect(client.session()).rejects.not.toBeInstanceOf(ApiError);
  });
});
