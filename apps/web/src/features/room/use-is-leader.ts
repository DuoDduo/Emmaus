"use client";

import { useOptionalChurch } from "@/features/church/church-context";

/**
 * True when the signed-in person is a leader (or above) in this church.
 * Guests are in no church here, so never.
 * This only decides which controls to show; the API still checks every action.
 */
export function useIsLeader(): boolean {
  return useOptionalChurch()?.can("leader") ?? false;
}
