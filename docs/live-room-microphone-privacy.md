# Live Room microphone privacy

## Findings and behavior

The web member room, web guest room and native room previously passed the join
response's microphone setting to LiveKitRoom as its audio option. The API returned
an unmuted start for open sessions and hosts. The installed LiveKit component's
SignalConnected handler calls setMicrophoneEnabled with that option. This explains
automatic activation when joining. The inspected chat and tab handlers do not
directly enable the microphone. A chat action could coincide with room lifecycle
work, but the reported chat incident itself was not reproduced on a device.

The web scripture overlay occupied the same stage as the controls. It could cover
them. The default LiveKit control bar also hides controls according to permissions.
The presentation and controls now occupy separate rows, with an explicit microphone
button outside the scripture layer. Mobile controls remain mounted during chat input.

All clients connect with audio disabled. A deliberate microphone button press is
the only application path to enable the local microphone. The LiveKit participant
and its permissions supply the displayed state. The shared controller invalidates
pending activation when silenced. Permission loss, a final disconnect and leaving the
room silence the microphone. A hidden page, a locked phone or a short network drop
does not, so nobody is cut off while speaking. Nothing but a press turns it on.

Speaking permission allows a person to use their own control. Leaders can mute an
active microphone, grant or revoke access, and remove participants using the
existing room endpoints. Grants do not unmute. Revocation mutes microphone tracks
and removes microphone publishing permission. Screen-share audio is separate.
The API checks the authenticated church leader and resolves the session within
that church before addressing the participant in its LiveKit room. Livestream
audience members cannot be granted microphone access.

LiveKit Cloud revokes tokens on permission updates, with a default one-minute
clock buffer. Self-hosted LiveKit does not revoke old tokens. Join tokens now
expire after ten minutes to limit stale permission reuse. A cached token can
still retain its original grants until expiry on self-hosted deployments.
Confirm the deployment type and test token reuse before release. Strict immediate
revocation requires a deployment that supports it. See the
[LiveKit token lifecycle documentation](https://docs.livekit.io/frontends/reference/tokens-grants/).

## Verification

From the repository root, run the following using the installed project tools.

    node --test packages/shared/tests/microphone-privacy.test.mjs packages/shared/tests/live-room-components.test.cjs
    apps/api/.venv/Scripts/python.exe -m pytest -q apps/api/tests/test_mics.py apps/api/tests/test_room.py apps/api/tests/test_guests.py
    pnpm --filter @emmaus/web typecheck
    pnpm --filter @emmaus/mobile typecheck
    pnpm --filter @emmaus/shared typecheck
    pnpm --filter @emmaus/web build

The controller tests exercise activation, denial, lifecycle invalidation and
failure handling with a fake port. The stage test renders the real stage with
stubbed LiveKit components. Entry-point and navigation checks inspect source.
API tests use a fake LiveKit service. None establishes real device audio behavior.

## Changed files

- API room and guest schemas use a muted join default. The microphone service
  enforces muted joins and distinguishes microphone tracks from screen audio.
  The room route uses the shared mute operation and the duplicate service
  operation was removed. The microphone, room and guest tests cover these rules.
- Shared microphone-privacy and its index export provide the activation guard.
  The two shared test files cover the controller and web stage/navigation.
- Web room-view, room-screen and guest-room disable automatic audio and use the
  shared room stage. Room-stage, microphone-control and conference separate
  presentation from controls and expose explicit activation. Globals provides
  responsive sizing. People-panel and room-sidebar expose microphone management.
  Session mic-labels explain the join policy.
- Mobile room and stage keep controls available and disable automatic audio.
  The microphone adapter handles native lifecycle events. Panels expose access
  management, the room route defaults to muted, and session API labels describe
  the join policy.

File inventory, relative to the repository root

| File                                                         | Purpose                                                     |
| ------------------------------------------------------------ | ----------------------------------------------------------- |
| apps/api/app/api/routes/room.py                              | Route mute through the microphone service.                  |
| apps/api/app/core/constants.py                               | Limit the lifetime of stale join grants.                    |
| apps/api/app/schemas/guest.py                                | Default guest joins to muted.                               |
| apps/api/app/schemas/room.py                                 | Default member joins to muted.                              |
| apps/api/app/services/live_room.py                           | Remove duplicate mute implementation.                       |
| apps/api/app/services/mics.py                                | Enforce muted joins and restrict mute to microphone tracks. |
| apps/api/app/services/room.py                                | Remove the outdated token lifetime description.             |
| apps/api/tests/test_guests.py                                | Assert guest joins muted.                                   |
| apps/api/tests/test_mics.py                                  | Cover grants, revocation, join policy and authorization.    |
| apps/api/tests/test_room.py                                  | Update microphone track fixtures and mute coverage.         |
| apps/mobile/src/app/c/[slug]/room/[id].tsx                   | Default missing join state to muted.                        |
| apps/mobile/src/features/room/messages.ts                    | Treat missing permissions as unavailable.                   |
| apps/mobile/src/features/room/microphone.ts                  | Adapt explicit activation to native lifecycle events.       |
| apps/mobile/src/features/room/panels.tsx                     | Expose microphone access management.                        |
| apps/mobile/src/features/room/room.tsx                       | Disable automatic audio and keep controls reachable.        |
| apps/mobile/src/features/room/stage.tsx                      | Show microphone state and leader management controls.       |
| apps/mobile/src/features/sessions/api.ts                     | Explain muted joins in session settings.                    |
| apps/web/src/features/guests/components/guest-room.tsx       | Use the privacy-first room stage for guests.                |
| apps/web/src/features/room/components/conference.tsx         | Keep presentation separate from controls.                   |
| apps/web/src/features/room/components/microphone-control.tsx | Provide explicit activation and lifecycle handling.         |
| apps/web/src/features/room/components/people-panel.tsx       | Expose access and mute actions with feedback.               |
| apps/web/src/features/room/components/room-screen.tsx        | Default missing join state to muted.                        |
| apps/web/src/features/room/components/room-sidebar.tsx       | Link leaders directly to participant management.            |
| apps/web/src/features/room/components/room-stage.tsx         | Separate presentation and controls.                         |
| apps/web/src/features/room/components/room-view.tsx          | Disable automatic audio for members.                        |
| apps/web/src/features/room/mic-access.ts                     | Treat missing permissions as unavailable.                   |
| apps/web/src/features/sessions/mic-labels.ts                 | Explain the join policy.                                    |
| apps/web/src/styles/globals.css                              | Size and arrange the responsive stage.                      |
| packages/shared/src/index.ts                                 | Export the privacy controller.                              |
| packages/shared/src/microphone-privacy.ts                    | Guard activation against lifecycle races.                   |
| packages/shared/tests/microphone-privacy.test.mjs            | Exercise controller behavior.                               |
| packages/shared/tests/live-room-components.test.cjs          | Check stage, navigation and native controls.                |
| docs/live-room-microphone-privacy.md                         | Record findings and release checks.                         |

## Native and release verification

Release is blocked until real devices and a real LiveKit deployment pass these
checks. Use a host and two participants, including a guest where supported.
Repeat on Android and iOS development builds containing LiveKit, and on supported
desktop and mobile browsers.

From `apps/mobile`, create development clients with the existing EAS profile.
The iOS build requires Apple signing credentials.

    pnpm dlx eas-cli build --profile development --platform android
    pnpm dlx eas-cli build --profile development --platform ios
    pnpm exec expo start --dev-client

Install each resulting development client, open it against Metro, and point the
app and web client at the same staging API and LiveKit project. Expo Go cannot
test the native LiveKit integration. Record device, OS, app version, room policy,
observed microphone indicators and remote audio for each test.

1. Join open and hosts-only sessions as a host, member and guest. Confirm the
   OS microphone indicator stays off and a second participant hears nothing.
2. Open and close Chat, send messages, switch Bible/People/Tools, and show or
   hide Scripture. Confirm no microphone prompt or audio. Check portrait,
   landscape, small screens and keyboard visibility.
3. Grant speaking access from the host device. Confirm the recipient remains
   silent until pressing Turn on. Deny OS permission and confirm the control
   stays off with recovery guidance. Restore permission and retry explicitly.
4. While speaking, mute from the host, then revoke access. Confirm audio stops,
   the recipient can turn on again only when permitted, and revocation prevents
   publication. Verify screen-share audio is unaffected by microphone mute.
5. While speaking, interrupt the network, background and foreground the app,
   and return to the room. Confirm people still hear the speaker after recovery.
   On a new install, confirm the first press works once permission is given.
6. Attempt leader API actions as a member and a different church's leader.
   Confirm rejection and no LiveKit permission changes. Verify host controls
   on phone and desktop and participant removal under the existing room policy.
7. Deploy the API and web changes together, distribute updated native builds,
   and require clients with the fix for live use. Verify production with a
   controlled session before opening access. Avoid rolling back to clients
   that automatically activate audio.

After staging passes, deploy the API and web through the normal release pipeline.
From `apps/mobile`, build signed store releases with
`pnpm dlx eas-cli build --profile production --platform android` and
`pnpm dlx eas-cli build --profile production --platform ios`. Submit through
the configured store process and verify the released builds in a controlled
session before broad rollout.
