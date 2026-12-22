# Emmaus platform: product specification

**Emmaus. Walk the Word together.** A platform that churches register on to get
their own digital church: live services, Bible study, prayer, quizzes, media and
administration, under their own name and colours.

## Who uses it

| Actor | Scope | Example |
| --- | --- | --- |
| Visitor | Public site | Reads about Emmaus, registers a church |
| Member | One or more churches | Joins services, studies, answers quizzes |
| Leader | A church | Plans sessions, runs quizzes, records |
| Pastor | A church | Leader, plus member directory and reports |
| Church admin | A church | Members, roles, invitations, ministries, campuses, branding |
| Church owner | A church | Admin, plus billing, ownership and deletion |
| Platform admin | All of Emmaus | Churches, plans, health, support. Granted only by database operators |

Roles are **per church**: a person can be an admin at one church and a member at
another. Rank: member < leader < pastor < admin < owner.

## Decisions

| Decision | Choice | Why |
| --- | --- | --- |
| Church address | Path: `/c/{slug}` | Works on any host with no DNS. Subdomains and custom domains later. |
| Membership | Many churches per person | Families and visiting preachers belong to several. |
| Joining a church | Invitation link, or request to join that a leader approves | Churches control who sees member content. |
| Payments | Provider-neutral billing layer, Paystack and Stripe adapters | Owner's choice: both. |
| Sign-in | Email and password, or a one-time email link | Familiar, with a fallback for people who forget passwords. |
| Large broadcasts | LiveKit rooms up to about 100 viewers; HLS (LiveKit Egress to R2 or a CDN) beyond that | A meeting room is not a broadcast system. |
| Bible text | Licensed provider (API.Bible) with key; public-domain KJV/WEB as fallback | Never invent Scripture. |

## Screen inventory

Status: **Done** (working against the API), **Partial**, **Planned**.
The live status of each screen is kept in [progress.md](progress.md).

### Public website

| Route | Screen |
| --- | --- |
| `/` | Landing page |
| `/features` | Features (services, study, prayer, livestream, admin, multi-campus) |
| `/pricing` | Plans and comparison |
| `/contact` | Contact, sales and demo request |
| `/about`, `/faq`, `/help` | About, FAQ, help |
| `/terms`, `/privacy` | Legal pages (need the owner's legal text) |
| `/register` | Register a church |
| `/invite/{token}` | Accept an invitation |
| `/invite/staff/{token}` | Join the Emmaus staff from an invitation |
| `/join` | Find a church by name and ask to join |
| `/guest/{token}` | Join a session as a guest from a share link, without an account |
| `/support` | Help and support: ask Emmaus a question, follow the replies |
| `/sign-in`, `/sign-up` | Sign in, join |
| `/auth/error` | Expired or invalid link |

### Church member app: `/c/{slug}`

| Route | Screen |
| --- | --- |
| `/c/{slug}` | Church home and dashboard |
| `/c/{slug}/schedule` | Schedule and calendar |
| `/c/{slug}/sessions/{id}` | Live room |
| `/c/{slug}/library` | Media and recordings |
| `/c/{slug}/bible` | Bible reader |
| `/c/{slug}/directory` | Member directory |
| `/c/{slug}/notifications` | Notifications |
| `/c/{slug}/join` | Request to join (non-members) |

### Church admin: `/c/{slug}/admin`

| Route | Screen |
| --- | --- |
| `/admin` | Overview and setup checklist (resumable onboarding) |
| `/admin/members` | Members, roles, join requests |
| `/admin/invitations` | Invitations |
| `/admin/groups` | Ministries, departments, small groups |
| `/admin/campuses` | Campuses |
| `/admin/sessions`, `/admin/sessions/{id}` | Sessions, quizzes and recordings per session |
| `/admin/branding` | Logo, colours, welcome text |
| `/admin/settings` | Church profile, modules, deactivation |
| `/admin/billing` | Plan, usage, billing history |
| `/admin/reports` | Attendance and usage |
| `/admin/audit` | Audit log |

### Account: `/account`

Profile, photo, my churches, notification preferences, sign out, account deletion
request.

### Staff console: `/platform`

Overview (counts, late background jobs), support inbox (assignment, teams, priorities,
internal notes), error log (grouped, with email alerts), church applications, churches
and people (details, suspend, reactivate, delete accounts), staff and teams (roles,
invitations, two-step sign-in resets), activity log, and system health (email, LiveKit,
storage, payments).

| Staff role | Can |
| --- | --- |
| Viewer | Look at everything in the console, change nothing |
| Agent | Also answer and update support requests, work on errors |
| Admin | Also act on churches and people, review applications, give work to others, run teams |
| Owner | Also invite, change and remove staff, reset two-step sign-in, delete accounts |

Every member of staff must sign in with a code from an authenticator app.

## Permission matrix

| Action | Member | Leader | Pastor | Admin | Owner | Platform admin |
| --- | :-: | :-: | :-: | :-: | :-: | :-: |
| See the church's sessions, recordings, Bible | ✓ | ✓ | ✓ | ✓ | ✓ | |
| Join sessions, answer quizzes, set reminders | ✓ | ✓ | ✓ | ✓ | ✓ | |
| See the member directory (names, groups) | ✓ | ✓ | ✓ | ✓ | ✓ | |
| See members' email addresses | | | ✓ | ✓ | ✓ | |
| Plan sessions, write and run quizzes, record | | ✓ | ✓ | ✓ | ✓ | |
| Send announcements, approve join requests | | ✓ | ✓ | ✓ | ✓ | |
| See attendance reports, manage groups | | | ✓ | ✓ | ✓ | |
| Invite people, set roles up to leader, remove members and leaders | | | ✓ | ✓ | ✓ | |
| Branding, church details, message settings | | | ✓ | ✓ | ✓ | |
| Make or remove pastors, campuses, audit log | | | | ✓ | ✓ | |
| Make admins, billing, transfer ownership, delete church | | | | | ✓ | |
| Suspend churches, manage plans, see platform health | | | | | | ✓ |

Platform admins do **not** see church content by default: they manage churches, not
their members' data.

## Feature modules

Live sessions (video, voice, livestream, waiting room, chat, hand raise, host
controls), shared Bible (text, follow-the-leader, notes, bookmarks), quizzes
(library, formats, explanations, live run, reports), media (recordings, uploads,
series, speakers, playback), events (calendar, recurrence, registration,
attendance), notifications (email and in-app), church admin, platform admin,
subscriptions (plans, entitlements, usage limits, Paystack, Stripe).
