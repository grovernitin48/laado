import { createApiClient } from '@laado/api-client';
import { QueryClient } from '@tanstack/react-query';
import type { Session } from '@laado/contracts';

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 30_000 }, mutations: { retry: false } },
});
export const api = createApiClient({
  baseUrl: '/api/v1',
  fetch: (...arguments_) => fetch(...arguments_),
  getCsrfToken: () => queryClient.getQueryData<Session | null>(['session'])?.csrfToken,
});
export function updateSession(session: Session | null) {
  queryClient.setQueryData(['session'], session);
}
export function clearSession() {
  // Update the session query in place: mounted screens observe it and must see the sign-out.
  // Clearing the whole cache first would detach those observers from the new value.
  queryClient.setQueryData(['session'], null);
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'session' });
  queryClient.getMutationCache().clear();
}
