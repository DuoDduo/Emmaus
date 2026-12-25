# Admission review and UX audit

Part 1 was a report first. The owner approved it on 25 December 2026 and it is now built; "today"
in it means before that. Part 2 is what the other
screens looked like before this work and what was decided for each.

## 1. Why members must be let in every time (approved and built)

### 1.1 The cause

It is a server rule, made permanent by the forms. It is not a fault in the live room.

- `admit_or_wait` in `apps/api/app/services/live_room.py` decides who enters. Leaders and above
  go in. When the session has a waiting room, everybody else gets the status `waiting`, whether
  they are a member of the church or a guest. Membership was already checked before this point
  (the route takes `OrgMember`), but the rule does not use it.
- The decision is stored per person **per session** (`room_admissions`). Each week of a repeating
  study is its own session, so a member waits again every week.
- `sessions.waiting_room` is `true` by default in the database, in the API schema and in the
  shared schema. Both "plan a session" forms also send `waitingRoom: true`, and no screen on the
  website or in the app shows the setting. A leader cannot turn it off or see that it is on.

| Layer    | Part it plays                                                            |
| -------- | ------------------------------------------------------------------------ |
| Policy   | Members and guests share one waiting room. This is the real cause.       |
| Backend  | `admit_or_wait` applies the policy.                                      |
| Frontend | Forms always switch the waiting room on and never show it.               |
| LiveKit  | None. A token is only made after admission, which is right and stays so. |

### 1.2 How Google Meet does it

Google Meet has three access types ([Google's help][meet], [announcement][meet-update]):

| Type       | Goes straight in                                                | Must ask      |
| ---------- | --------------------------------------------------------------- | ------------- |
| Open       | Anyone with the link                                            | Nobody        |
| Trusted    | Signed-in people of the host's organisation, and invited people | Everyone else |
| Restricted | Only people who were invited                                    | Everyone else |

There is also a separate choice for whether the host must arrive before anyone else. The idea to
borrow is **Trusted**: the church is the organisation, its active members are known, and guests
ask.

[meet]: https://support.google.com/meet/answer/9302870
[meet-update]: https://workspaceupdates.googleblog.com/2023/06/simplified-access-controls-for-google-meet.html

### 1.3 The change proposed

1. **Active members go straight in** once the session is live. `admit_or_wait` is only reached by
   a verified member, so the new rule is one branch: a member who has not been turned away or
   removed is admitted.
2. **Guests are unchanged.** They still wait when the session has a waiting room.
3. **Before the leader arrives, members wait on a "Starting soon" screen.** This matters. Today
   the waiting room is the only thing that stops a member entering early. LiveKit's
   `room_started` message makes the session live and sends "live now" to the whole church, so
   without this the first member to arrive early would start the service. The screen opens by
   itself when the leader starts, and nobody has to be approved.
4. **Leaders get a visible choice** when planning or managing a session, "Who can come straight
   in?": _Church members_ (the default) or _Nobody, I let each person in_ for private sessions.

### 1.4 How safety is kept

- Membership is still checked by the server on every join; a pending, removed or signed-out
  person, or a member of another church, is refused as now.
- A person a leader removed or turned away still has to ask again.
- `turn_away_if_not_allowed` still checks each arrival a second time.
- The room token still carries only what that person may do. Microphone rules do not change.
- Guests, the share link, chat and hand-raising rules do not change.
- Sessions can be linked to a group (`sessions.group_id`), but joining does not check group
  membership today and the form never sets it. If group-only sessions are wanted, that is a rule
  to add on purpose. The waiting room is what covers for it today, so private sessions should use
  _Nobody, I let each person in_ until then.

### 1.5 What would change

| Area      | Files                                                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Rule      | `apps/api/app/services/live_room.py`, `routes/sessions.py` (join)                                                                     |
| Schemas   | `apps/api/app/schemas/session.py`, `packages/shared/src/schemas/session.ts`                                                           |
| Website   | `session-form.tsx`, `session-manage.tsx`, `room-screen.tsx`, FAQ and features wording                                                 |
| App       | `admin/sessions/new.tsx`, `admin/sessions/[id].tsx`, `room/[id].tsx`                                                                  |
| Tests     | `test_room.py`, `test_guests.py`, `test_attendance_tracking.py`, `test_security.py`, `test_mics.py`, `test_tenancy.py`, `test_api.py` |
| Endpoints | None new. `POST /sessions/{id}/join` would also say when a session has not started.                                                   |

**Migration: one small one is recommended.** Add `sessions.members_wait boolean not null default
false`. Reusing `waiting_room` would need no migration, but then a leader could not run a private
session without also changing what happens to guests, and every session already planned has
`waiting_room = true` without anybody having chosen it. Apps already installed only know
`admitted` and `waiting`, so they must keep getting `waiting` with the reason beside it.

### 1.6 After the change

| Person                               | Today                | After                            |
| ------------------------------------ | -------------------- | -------------------------------- |
| Leader or above                      | Straight in          | Straight in                      |
| Member, session live                 | Waits to be approved | Straight in                      |
| Member, leader not there yet         | Waits to be approved | "Starting soon", opens by itself |
| Member, private session              | Waits to be approved | Waits to be approved             |
| Member who was removed               | Asks again           | Asks again                       |
| Guest                                | Waits to be approved | Waits to be approved             |
| Not signed in, or not in this church | Refused              | Refused                          |

## 2. The other screens

### 2.1 Bible reader

- **Before.** In the room, "Jump to reference" was the last field, under book, chapter,
  navigation and up to four buttons. The website's own reader had no book or chapter choice and
  no previous or next. The app's reader filled the first screen with a title, a form and two
  buttons before any Scripture. Neither remembered where the person had been reading.
- **Decision.** One bar, always in view: jump first, then the passage (opens book, chapter and
  verse), then the translation. Scripture starts right under it. Previous and next move by the
  same unit being read. A single verse offers its whole chapter.
- **Backend.** None. `/bible/verses` already lists the verses.

### 2.2 Following the leader's scrolling

- **Before.** The passage and translation were shared; the scroll position never was.
- **Decision.** The presenter's screen sends which verse is at the top and how far through it,
  not pixels, so a phone and a large screen agree. It is sent at most about three times a second
  and only when it changed. Anyone who scrolls by hand, or presses "Stop following", gets their
  own view, including when the leader changes passage. "Follow" returns to where the leader is
  now. Late and reconnecting people ask once, and one answer serves everybody who asked together.
- **Security.** Positions are only accepted from someone whose room token, written by the server,
  says they lead. Only the presenter sends them.
- **Backend.** None. Older apps ignore the new messages.

### 2.3 The app: your churches, church home, People

- **Before.** Every church row looked the same with a small mark. The church home put the next
  session in the same card as everything after it, and gave leaders nothing about people waiting.
  People was a list of names with no way to tell or find leaders.
- **Decision.** Churches show their own logo and colour, and what is live or next. The home leads
  with the one session that matters now and a single action. People has initials, roles,
  leadership first, and filters. Leaders see who is waiting to join.
- **Limits.** The directory holds active members only. Guests belong to one session, not to the
  church, so they appear in that session's attendance and not in People. There are no photos,
  because Emmaus does not store any.
- **Backend.** None.

### 2.4 Church administration

- **Before.** On a phone the website's ten sections were one sideways row, mostly out of view.
  Changing a role on the website took effect as soon as the list closed, with no question and no
  message; declining a request and sending an announcement did not ask either, though the app
  did. The member list had no search. Neither overview said what needed attention first.
- **Decision.** Overview starts with what needs doing. Sections open from one clear menu on
  phones. Members can be searched and filtered by role. Actions that affect other people ask
  first and then say what happened. In the app, owner-only actions sit apart from everyday
  settings.
- **Permissions.** Unchanged: the same roles see the same tools and the server still decides.

## 3. What was built

Both parts are built. Only admission changes the server: the rule in `admit_or_wait`, the setting
`sessions.members_wait`, and `reason` in the answer to joining. The migration
`20261225000100_members_wait.sql` must be applied before the release, because the server reads the
new column with every session.

It was tried on a test page that runs the real website and app screens with pretend people and a
pretend room. It has not been tried on a phone or in a real live room.

## 4. The Bible in the live room

- **Before.** On a phone a shared passage was drawn twice: squeezed over the video under rows of
  buttons, and again in the Bible tab below it. The words had a small strip to scroll in.
- **Decision.** One passage, once. With the Bible tab open it fills the screen down to the tabs,
  under one slim bar. "Change", or the Bible tab again, unfolds the chooser. Another tab splits the
  screen. Leaders have one form and one button, "Show everyone". The leader who is presenting has
  previous, next, change and stop; other leaders have "Lead from here" and stop.
- **Speed.** Each screen gets the next chapter a little early, at its own moment.
- **On the website on a phone**, "End session" and "Manage people" fold away while reading and come
  back with any other tab.
- **Backend.** None. The room's messages and the rules on who may lead are unchanged.

## 5. Church logos

Pastors and above upload a picture under Branding, on the website or in the app. It is made small
on their device, kept in the private bucket and handed out by the API under a random name. There is
no migration.
