# Live Room Scripture navigation

## How it works

The room previously accepted typed references and displayed the provider's passage in a
stage overlay. The mobile personal Bible reader already had a book list and chapter stepping.
The room already stored the active reference and translation on the session.

The Bible tab now gives leaders book, chapter, navigation mode and verse selectors, a reference
jump, previous/next controls, and explicit present and stop actions. Leaders can also step on
the reading stage. Chapter navigation crosses book boundaries. Verse navigation uses the
selected translation's available verse numbers. A range moves by its length within a chapter.
At a chapter boundary it starts at the adjacent chapter, shortening the range if necessary.
The personal reader and local hide/show controls do not publish room changes.

Changing the translation selector changes the presenter's selection. Use **Apply translation
to shared passage** to change an already presented passage for everyone. Presenting a new
passage uses the selected translation.

The stage reads actual passage text through the existing Bible API and preserves copyright.
Explicit bracketed verse numbers receive distinct styling. Unnumbered provider text remains
intact. The interface retains the reference and shows an error when retrieval fails.

## Synchronization and access

The existing session columns `scripture_reference` and `scripture_translation` are the
authority. Apply the existing `20261224000600_room_scripture_state.sql` migration before
deploying. Leaders write through the existing role-protected room endpoint. The API validates
reference syntax and the requested translation. Guests can read only after admission.

LiveKit messages from leaders show the passage at once. Clients load the saved state on
entry, reconnection and every minute while running. The session retains the passage when the
presenter disconnects. In-flight older reads are discarded after a newer request or local write.
Presentation does not call microphone or camera controls.

The new Bible verse-list endpoint uses the same provider and translation validation as passage
retrieval. It exposes only available verse numbers. API.Bible documents this endpoint at
https://docs.api.bible/guides/verses/ . Guest access uses the existing private guest key.
No new database migration is introduced by the navigation feature.

## Following the presenter

Everyone moves with the presenter's page unless they choose not to. The presenter's screen
sends which verse is at the top and how far through it, so screens of any size agree. It goes
out at most about three times a second, and only when it changed. Nothing is written to the
database.

- **Stop following** is a button, and scrolling by hand does the same. The person then reads on
  their own, even when the leader changes passage. **Follow** brings them to where the leader is.
- A follower's scrolling is never sent. Leaders who are not presenting follow like anyone else.
- On joining or reconnecting, a screen asks for the place once, and the presenter also says it.
- Messages are `bible.scroll` and `bible.where`. A position counts only from someone whose room
  token says they lead. Older apps ignore both messages and still get the passage.

If the whole passage fits on the presenter's screen there is nothing to scroll, so a phone that
cannot show it all stays at the top. Presenting a verse or a range avoids this.

## Implementation files

- `packages/shared/src/scripture-follow.ts` works out positions and spaces out messages; its
  tests are `packages/shared/tests/scripture-follow.test.cjs`. `use-follow-scroll.ts` in each
  app ties it to the page.

- `packages/shared/src/bible-books.ts`, `scripture-navigation.ts`, `index.ts` share book
  metadata, reference parsing, stepping and verse display helpers.
- `apps/mobile/src/features/room/scripture-navigation.tsx` and `scripture.tsx` provide
  native selection, stage navigation, local reading and synchronization.
- `apps/web/src/features/room/use-scripture-stepper.ts`,
  `components/scripture-navigation.tsx`, `components/live-scripture-navigation.tsx`,
  `components/scripture-text.tsx`, `components/bible-panel.tsx`,
  `components/scripture-stage.tsx`, `shared-scripture.tsx` and `bible-api.ts`
  provide the web experience and data access.
- `apps/api/app/clients/bible.py`, `schemas/bible.py`, `services/bible.py`,
  `api/routes/bible.py`, `api/routes/session_links.py`, `services/guests.py` and
  `api/routes/room.py` add verse metadata and validate presentation writes.
- `apps/api/tests/fakes.py`, `test_scripture_navigation.py`, `test_room.py`,
  `test_guests.py` and `packages/shared/tests/scripture-navigation.test.cjs` cover
  metadata, permissions, persistence and navigation.

## Limitations

Verse navigation is unavailable for editions with segmented or bridged identifiers that cannot
be represented as simple verse numbers. Whole-chapter reading remains available. The reference
jumper supports a chapter, verse or same-chapter range; the existing personal reader still
accepts the API's cross-chapter syntax. The canonical selector contains the 66 books already
used by the mobile reader. Other canons are outside this selector's scope.

Automated tests use fake Bible and room services. Verify real licensed translations and
multi-device LiveKit synchronization before release. Test a leader and a guest on separate
devices, change verses and translation, join late, disconnect and reconnect, hide and reopen
the stage, and confirm that microphone and camera remain unchanged.
