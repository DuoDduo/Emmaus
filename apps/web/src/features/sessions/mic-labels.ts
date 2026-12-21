import type { MicPolicy } from "@emmaus/shared";

/** How each microphone setting is named and explained on screen. */
export const MIC_LABELS: Record<MicPolicy, { label: string; help: string }> = {
  open: {
    label: "Everyone can talk",
    help: "People join with their microphone on and can mute or unmute themselves.",
  },
  muted_on_join: {
    label: "Join muted, can unmute",
    help: "People join muted and can unmute themselves when they want to speak.",
  },
  hosts_only: {
    label: "Only hosts can talk",
    help:
      "People join muted and stay muted until a host lets them speak. " +
      "Pastors, admins and the session's host can always talk.",
  },
};
