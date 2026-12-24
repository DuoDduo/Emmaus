"use client";

import type {
  BillingSummary,
  CheckoutInput,
  CheckoutResult,
  CheckoutStarted,
  Plan,
} from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useChurch } from "@/features/church/church-context";
import { api, post, put } from "@/lib/api-client";

export function usePlans() {
  return useQuery({ queryKey: ["plans"], queryFn: () => api<Plan[]>("/plans") });
}

export function useBilling() {
  const church = useChurch();
  return useQuery({
    queryKey: ["billing", church.slug],
    queryFn: () => api<BillingSummary>(church.api("/billing")),
  });
}

/** Owners: get the provider's payment page and go there. */
export function useStartCheckout() {
  const church = useChurch();
  return useMutation({
    mutationFn: (input: CheckoutInput) =>
      post<CheckoutStarted>(church.api("/billing/checkout"), input),
    onSuccess: (started) => window.location.assign(started.url),
  });
}

/** Owners: stop Stripe charging again, or start it again. The paid time stays. */
export function useSetRenewal() {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (renew: boolean) => put<BillingSummary>(church.api("/billing/renewal"), { renew }),
    onSuccess: (summary) => queryClient.setQueryData(["billing", church.slug], summary),
  });
}

/**
 * After returning from the payment page: the API asks the provider whether the
 * payment went through. Checked every 4 seconds for up to a minute while pending.
 * (Its own key, so refreshing the summary does not ask again.)
 */
export function useConfirmCheckout(reference: string | null) {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ["billing-confirm", church.slug, reference],
    queryFn: async () => {
      const result = await post<CheckoutResult>(
        church.api(`/billing/checkout/${reference}/confirm`),
      );
      if (result.status === "paid") {
        await queryClient.invalidateQueries({ queryKey: ["billing", church.slug] });
      }
      return result;
    },
    enabled: Boolean(reference),
    retry: false,
    staleTime: Infinity,
    refetchInterval: (query) =>
      query.state.data?.status === "pending" && query.state.dataUpdateCount < 15 ? 4000 : false,
  });
}
