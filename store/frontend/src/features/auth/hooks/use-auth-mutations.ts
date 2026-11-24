import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAppLocale } from "@/hooks/use-app-locale";
import { shouldRetryRequest } from "@/lib/api/errors";
import {
  authService,
  type ChangePasswordInput,
  type Credentials,
  type RegisterInput,
  type ResetPasswordInput,
} from "../api/auth.service";
import { authKeys } from "../query-keys";

export function useLogin() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: Credentials) => authService.login(input),
    onSuccess: (user) => queryClient.setQueryData(authKeys.me(), user),
  });
}

export function useRegister() {
  const locale = useAppLocale();
  return useMutation({ mutationFn: (input: RegisterInput) => authService.register(input, locale) });
}

export function useVerifyEmail() {
  return useMutation({ mutationFn: (token: string) => authService.verifyEmail(token) });
}

export function useResendVerification() {
  const locale = useAppLocale();
  return useMutation({ mutationFn: (email: string) => authService.resendVerification(email, locale) });
}

export function useForgotPassword() {
  const locale = useAppLocale();
  return useMutation({ mutationFn: (email: string) => authService.forgotPassword(email, locale) });
}

export function useResetPassword() {
  const locale = useAppLocale();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: ResetPasswordInput) => authService.resetPassword(input, locale),
    // The reset signs out every device, including this one.
    onSuccess: () => queryClient.setQueryData(authKeys.me(), null),
  });
}

export function useChangePassword() {
  const locale = useAppLocale();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: ChangePasswordInput) => authService.changePassword(input, locale),
    onSuccess: async (user) => {
      // The server revoked every session and started a new one for this device.
      queryClient.setQueryData(authKeys.me(), user);
      await queryClient.invalidateQueries({ queryKey: authKeys.sessions() });
    },
  });
}

/**
 * Callers leave with a full page load afterwards, which discards every cached
 * and in-memory value, so the cache is intentionally not touched here.
 */
export function useLogout() {
  return useMutation({ mutationFn: () => authService.logout() });
}

export function useLogoutAll() {
  return useMutation({ mutationFn: () => authService.logoutAll() });
}

export function useSessions() {
  return useQuery({
    queryKey: authKeys.sessions(),
    queryFn: ({ signal }) => authService.listSessions(signal),
    staleTime: 30_000,
    retry: shouldRetryRequest,
  });
}

export function useRevokeSession() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => authService.revokeSession(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: authKeys.sessions() }),
  });
}