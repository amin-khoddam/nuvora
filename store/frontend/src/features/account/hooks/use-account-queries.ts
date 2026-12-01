import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { authKeys } from "@/features/auth/query-keys";
import { useAppLocale } from "@/hooks/use-app-locale";
import { shouldRetryRequest } from "@/lib/api/errors";
import { accountService, type AddressInput, type EmailChangeInput, type IdentityInput } from "../api/account.service";
import type { Profile } from "../api/schemas";
import { accountKeys } from "../query-keys";

export function useProfile() {
  return useQuery({
    queryKey: accountKeys.profile(),
    queryFn: ({ signal }) => accountService.profile(signal),
    staleTime: 60_000,
    retry: shouldRetryRequest,
  });
}

export function useCountries() {
  const locale = useAppLocale();

  return useQuery({
    queryKey: accountKeys.countries(locale),
    queryFn: ({ signal }) => accountService.countries(locale, signal),
    staleTime: 60 * 60_000,
    retry: shouldRetryRequest,
  });
}

/** Stores the saved profile, and refreshes the session user, whose name the header shows. */
function useProfileSaved() {
  const queryClient = useQueryClient();

  return async (profile: Profile) => {
    queryClient.setQueryData(accountKeys.profile(), profile);
    await queryClient.invalidateQueries({ queryKey: authKeys.me() });
  };
}

export function useUpdateIdentity() {
  const saved = useProfileSaved();
  return useMutation({ mutationFn: (input: IdentityInput) => accountService.updateIdentity(input), onSuccess: saved });
}

export function useUpdatePhone() {
  const saved = useProfileSaved();
  return useMutation({ mutationFn: (phone: string | null) => accountService.updatePhone(phone), onSuccess: saved });
}

/** Nothing changes until the link sent to the new address is opened. */
export function useRequestEmailChange() {
  const locale = useAppLocale();
  return useMutation({ mutationFn: (input: EmailChangeInput) => accountService.requestEmailChange(input, locale) });
}

export function useConfirmEmailChange() {
  const locale = useAppLocale();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (token: string) => accountService.confirmEmailChange(token, locale),
    // The server signed out every device, including this one.
    onSuccess: () => queryClient.setQueryData(authKeys.me(), null),
  });
}

export function useAddresses() {
  return useQuery({
    queryKey: accountKeys.addresses(),
    queryFn: ({ signal }) => accountService.addresses(signal),
    staleTime: 30_000,
    retry: shouldRetryRequest,
  });
}

interface SaveAddressInput {
  /** `null` creates a new address. */
  id: string | null;
  input: AddressInput;
}

/** Resolves after the list has been refetched, so the modal closes onto an up-to-date list. */
export function useSaveAddress() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: SaveAddressInput) =>
      id === null ? accountService.createAddress(input) : accountService.updateAddress(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: accountKeys.addresses() }),
  });
}

export function useDeleteAddress() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => accountService.deleteAddress(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: accountKeys.addresses() }),
  });
}

export function useSetDefaultAddress() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => accountService.setDefaultAddress(id),
    onSuccess: (addresses) => queryClient.setQueryData(accountKeys.addresses(), addresses),
  });
}

/** The caller leaves with a full page load afterwards, so no cache is touched here. */
export function useDeleteAccount() {
  const locale = useAppLocale();
  return useMutation({ mutationFn: (password: string) => accountService.deleteAccount(password, locale) });
}