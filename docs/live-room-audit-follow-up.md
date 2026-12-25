# Live Room privacy and operations

## Device consent

Web member, web guest and native rooms connect with audio and video disabled. Microphone and camera controls activate their respective devices separately. Once on, a device stays on through a short network drop, a hidden page or (microphone only) a locked phone, so a speaker is not cut off. Native camera capture is stopped when the app leaves the foreground. Device behavior still needs testing on each supported platform.

The web and native room options request `stopMicTrackOnMute`. LiveKit describes this as stopping the underlying media track on supported platforms. A muted publication, a stopped media track and released physical hardware are distinct. Check OS recording indicators and device behavior on actual hardware, including Bluetooth headsets.

## Speaking permissions

Apply `20261224000500_room_microphone_overrides.sql` before deploying the API. An unset `mic_allowed` follows the session policy. A leader's individual decision is stored on the session admission or guest record and used when issuing new tokens and applying policy changes. Granting access changes publication permission without unmuting the person. A blocked participant must receive an explicit grant before speaking again. Choosing "only hosts can talk" ends earlier grants; blocks stay.

LiveKit Cloud revokes existing tokens on permission updates and removal, subject to its revocation window and token refresh rules. Self-hosted LiveKit does not revoke previously issued tokens. Emmaus uses short-lived tokens, but a previously issued token can remain usable until expiry on self-hosted deployments. Confirm the actual deployment and test cached and refreshed tokens before release. See [LiveKit token lifecycle](https://docs.livekit.io/frontends/reference/tokens-grants/).

Removal and room deletion now report LiveKit errors except when the target is already absent. A policy update can be partially applied after the database saves the policy. Retry the same policy to reconcile connected participants. Verify the room before treating a failed update as complete. Database and LiveKit operations cannot be atomic.

## Device and release checks

1. Apply the migration in staging and deploy the API and clients together. Use a host, signed-in member and session-link guest on separate devices.
2. Join each device with permissions initially denied, then allowed. Verify no camera or microphone indicator appears on entry. Activate each device separately and check what the other devices receive.
3. Mute and inspect OS recording indicators. Navigate Chat, Bible and People and send messages. Confirm capture stays off. Then speak, lock the phone, switch app or tab and interrupt the network briefly. Confirm the microphone stays on and the phone's notification says so.
4. Block speaking for the member and guest. Test fresh joins and cached tokens, then restore permission and verify neither device starts recording until tapped. Repeat with the room policy changed while someone is blocked.
5. Remove each participant and end the room. Check actual disconnection and retry behavior with LiveKit unavailable. Test a late join during Scripture presentation after the presenter disconnects.
6. Check portrait layouts, permission denial, audio routing and camera switching on Android and iOS. Check browser permission prompts and hardware indicators on supported desktop browsers.
7. Resolve failures before production rollout. Monitor LiveKit errors and verify the deployed token TTL and revocation behavior.

Scripture references and translations are stored in the session and read on entry, on reconnection and every minute. LiveKit data messages show a passage at once, also from older apps that do not save it. Local hiding is preserved until the reference changes. Mobile screen sharing remains unsupported in the current room interface. Apply `20261224000600_room_scripture_state.sql` before deploying the API.

## Files in this follow-up

- `apps/api/app/api/routes/room.py`, `sessions.py` and `session_links.py` enforce access to persisted room state and apply individual microphone decisions.
- `apps/api/app/services/mics.py`, `guests.py` and `live_room.py` apply saved permissions, read Scripture state and surface LiveKit failures.
- `apps/api/app/schemas/room.py` defines the Scripture request and response.
- `apps/api/tests/test_mics.py`, `test_guests.py`, `test_room.py` and `test_screen_share.py` cover persistence, authorization and failures, and establish admitted test participants.
- `apps/web/src/features/room/components/camera-control.tsx` provides explicit camera activation and stops capture on interruption. `room-stage.tsx`, `room-view.tsx` and `apps/web/src/features/guests/components/guest-room.tsx` connect with devices off and wire controls and Scripture.
- `apps/web/src/features/room/room-options.ts` requests microphone track release. `components/people-panel.tsx` and `components/mic-controls.tsx` clarify status and policy retry. `shared-scripture.tsx` synchronizes the stored passage.
- `apps/mobile/src/features/room/room.tsx`, `stage.tsx`, `panels.tsx` and `scripture.tsx` disable automatic camera capture, handle interruptions, label controls and synchronize room state.
- `packages/shared/tests/camera-control.test.cjs` and `live-room-components.test.cjs` check camera interaction and room entry behavior.
- The two migrations in `supabase/migrations` add microphone overrides and Scripture state. This document records deployment and device checks.

The working tree also contained earlier uncommitted Live Room changes before this follow-up. Those were preserved.
