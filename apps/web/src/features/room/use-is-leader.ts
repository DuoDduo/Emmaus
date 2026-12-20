"use client";

import { useChurch } from "@/features/church/church-context";

/**
 * True when the signed-in person is a leader (or above) in this church.
 * This only decides which controls to show; the API still checks every action.
 */
export function useIsLeader(): boolean {
  return useChurch().can("leader");
}
