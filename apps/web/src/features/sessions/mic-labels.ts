import type { MicPolicy } from "@emmaus/shared";

/** How each microphone setting is named and explained on screen. */
export const MIC_LABELS: Record<MicPolicy, { label: string; help: string }> = {
  open: {
    label: "Everyone can talk",
    help: "Everyone joins muted and can turn on their own microphone.",
  },
  muted_on_join: {
    label: "Join muted, can unmute",
    help: "People join muted and can turn on their own microphone.",
  },
  hosts_only: {
    label: "Only hosts can talk",
    help:
      "People join muted and stay muted until a host lets them speak. " +
      "Leaders, pastors and admins can always talk.",
  },
};
