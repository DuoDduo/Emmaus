import { X } from "lucide-react";

const DEVICE_ERRORS = new Set([
  "NotAllowedError",
  "SecurityError",
  "NotFoundError",
  "NotReadableError",
  "OverconstrainedError",
  "AbortError",
  "DeviceUnsupportedError",
]);

/** The browser could not give us the camera or microphone: the person said no, has none,
 * or another app is using it. The room itself is fine, so nobody should be sent away. */
export function isDeviceError(error: Error): boolean {
  return DEVICE_ERRORS.has(error.name);
}

/** Says why others cannot see or hear this person, without closing the room. */
export function DeviceNote({ onClose }: { onClose: () => void }) {
  return (
    <div
      role="status"
      className="flex shrink-0 items-center gap-3 border-b border-line bg-chip px-4 py-2 text-text"
    >
      <p className="flex-1 text-small">
        Emmaus could not use your camera or microphone. You can still watch, listen and chat. To be
        seen and heard, allow them for this site in your browser, then turn them on below the
        video.
      </p>
      <button type="button" aria-label="Hide this message" onClick={onClose} className="p-1">
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
