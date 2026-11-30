import { useMutation, useQuery } from '@tanstack/react-query';
import { ApiError } from '@laado/api-client';
import { api, clearSession, queryClient, updateSession } from '../../lib/api';

export function useSession() {
  return useQuery({
    queryKey: ['session'],
    queryFn: async () => {
      try {
        return await api.session();
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          return null;
        }
        throw error;
      }
    },
  });
}
export function useLogin() {
  return useMutation({
    mutationFn: api.login,
    onSuccess: (session) => { queryClient.clear(); updateSession(session); },
  });
}
export function useLogout() {
  return useMutation({ mutationFn: api.logout, onSuccess: clearSession });
}
