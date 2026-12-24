# Security

How Emmaus protects churches and people, and the rules to keep when changing it. What the last
audit found is in [SECURITY_AUDIT.md](SECURITY_AUDIT.md).

## The main idea

The website and the phone app are not trusted. They decide which buttons to show; the API decides
what is allowed. The API is the only program that reads or writes the database, and the only one
with secret keys.

## Signing in

- Supabase handles passwords, email links and codes. The apps use it for nothing else.
- Every API call carries the person's sign-in token. `get_current_user` in `app/api/deps.py` asks
  Supabase whether it is valid, so signing out everywhere works at once. Suspended accounts are
  refused.
- After signing in, the website only returns to its own pages (`safeNext`).

## Roles and churches

- Church routes live under `/orgs/{slug}/` and take one of `OrgMember`, `OrgLeader`, `OrgPastor`,
  `OrgAdmin` or `OrgOwner`. That one check finds the church, the membership and the role.
- The API's database key skips row-level security, so **every query must filter by `org_id`**, and
  ids from the address must be looked up within the church.
- Emmaus staff have separate roles and must also pass two-step sign-in.
- The browser roles have no access to any table. Row-level security stays on as a second lock.

## Secrets

- Secrets live in the API's settings on Vercel, in GitHub's secrets and at expo.dev. Never in the
  repository, a document or a chat.
- Anything starting with `NEXT_PUBLIC_` or `EXPO_PUBLIC_` can be read by everyone.
- If a secret leaks, replace it at its provider first, then update the setting, then look at what
  was done with it.

## The phone app

- The session is kept in the phone's encrypted storage. Android backups are off.
- Signing out clears loaded data, saved spreadsheets and the phone's registration for notices.
- Links open known Emmaus pages only. Each page still asks the API.
- A guest's private key stays in memory, or in the tab on the website, and is sent in a header.

## Live rooms

- The API gives out a LiveKit pass for one room and one person, after checking the church, the
  role, the waiting room and the session.
- Leaders' controls go through the API. A pass lasts two hours, so each arrival is checked again
  and anyone who should not be there is taken out.
- Messages inside a room can be sent by anyone in it. Act on a leader's message only after
  `canLead(sender)`. Scores, chat and hands always come from the API.

## Recordings and uploads

- The storage bucket is private. Links are signed and end after an hour.
- Uploads are limited by type and by the plan, and the real size is checked at the end.

## Notifications

- A push notice goes only to people who were just told in the app, in that church. It carries a
  short title and a link, and opening the link asks the API again.

## Payments

- Prices come from the server. A plan starts only after Paystack or Stripe confirms the amount.
- Webhooks need a valid signature and are handled once. Card details never reach Emmaus, and only
  a few fields of each notice are kept.

## Errors and logs

- People see a plain message. Details go to the error log for staff.
- Do not log tokens, keys, passwords, room passes, or what people wrote.

## When you change something

1. A new church route takes an `Org...` role, and its queries filter by `org_id`.
2. A new table turns on row-level security and grants nothing to `anon` or `authenticated`.
3. A new public route goes on the list in `tests/test_security.py`, on purpose, with a reason.
4. Add a test where a member, another church and a signed-out person are refused.
5. Escape anything a person typed before putting it in HTML, an email or a spreadsheet.
6. Run the checks: `pnpm lint`, `pnpm test`, `pnpm test:web`, `pnpm typecheck`, `pnpm build`.

## Reporting a problem

Tell the Emmaus owner privately, through the contact page or Help and support. Do not open a
public issue. Say what you did, what you saw and when. Do not look at other people's data to
prove it.
