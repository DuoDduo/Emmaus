# Emmaus

**Walk the Word together.**

Emmaus is an online home for churches. Each church gets its own space where members
meet for Bible study, prayer and services on video or voice, read the Bible together,
play live quizzes, and catch up on recordings. Emmaus staff look after every church
from one staff console.

It is built for Nigerian churches first: prices are in naira, payments go through
Paystack (Stripe for churches abroad), and rooms are tuned for mobile data.

---

## Contents

- [What it does](#what-it-does)
- [How it fits together](#how-it-fits-together)
- [Project structure](#project-structure)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Everyday commands](#everyday-commands)
- [Environment variables](#environment-variables)
- [Hosting and automatic checks](#hosting-and-automatic-checks)
- [Documentation](#documentation)
- [Where it is going](#where-it-is-going)

---

## What it does

**For members**

- Find a church by name and ask to join, or join from an invitation link.
- Join **video**, **voice** or **live** sessions from a browser, with chat, raised hands,
  reactions and meeting-style microphone controls.
- Follow the **shared Bible** as the leader turns the pages, in the translation of their
  choice, and keep private notes and bookmarks.
- Play **live quizzes** with a leaderboard, and ask questions in a study's question box.
- Watch and download **recordings** and media from the church library.
- Get **reminders**, announcements and notifications in the app and by email.
- Ask Emmaus for help from **Help and support** and follow the replies.

**For church leaders**

- Plan one-off or weekly sessions, events with registration, and share links so
  **guests can join without an account**.
- Run the room: waiting room, mute and remove, screen sharing, recording, ending the
  session.
- Write quizzes or start from ready-made ones, run them live, and download the **quiz
  report** as CSV or PDF.
- See **attendance** by person, including guests and real time in the room, and
  download it as CSV.
- Manage members, roles, invitations, join requests, groups, campuses, announcements,
  branding, church messages, billing and the audit log.

**For Emmaus staff** (the staff console at `/platform`)

- An overview of churches, people, support requests, errors and background jobs.
- A **support inbox** with assignment, teams, priorities and internal notes.
- An **error log** that groups errors from the API and browsers and emails an alert
  when a new one appears.
- Church applications, churches and people, with suspension and account deletion.
- **Staff roles** (viewer, agent, admin, owner) and **teams**, **email invitations**
  for new staff, and **two-step sign-in** required for every member of staff.

---

## How it fits together

The **web app** (frontend) and the **API** (backend) are separate programs.
The browser never talks to the database or to LiveKit with secret keys;
anything that needs trust goes through the API.

```mermaid
flowchart LR
    member([Member's browser])

    subgraph apps [Our code]
        web[apps/web<br/>Next.js frontend]
        api[apps/api<br/>FastAPI backend]
        shared[[packages/shared<br/>schemas and types]]
    end

    subgraph services [Hosted services]
        supa[(Supabase<br/>Postgres + Auth)]
        lk[LiveKit<br/>video, voice, recording]
        r2[(Cloudflare R2<br/>recordings and media)]
        brevo[Brevo<br/>email]
        bible[API.Bible<br/>scripture text]
        pay[Paystack / Stripe<br/>payments]
    end

    member --> web
    web -- "REST + sign-in token" --> api
    web -- "sign in, two-step codes" --> supa
    web -- "audio, video, data messages" --> lk
    api --> supa
    api -- "room tokens, recording, host controls" --> lk
    lk -- "webhooks" --> api
    lk -- "recording upload" --> r2
    api -- "signed links" --> r2
    api --> brevo
    api --> bible
    api <--> pay
    web -.uses.-> shared
```

Every church route lives under `/orgs/{slug}/` in the API and `/c/{slug}` on the
website. One dependency (`OrgContext`) checks membership and role on every church
request. Browsers have no direct access to the database tables, and Postgres row-level
security is a second lock. More diagrams (joining a
room, recording, quizzes, the database) are in [`docs/`](docs).

---

## Project structure

```text
emmaus/
├── apps/
│   ├── api/                      Backend (Python + FastAPI, uv)
│   │   ├── app/
│   │   │   ├── core/             Settings, constants, errors, permissions
│   │   │   ├── clients/          LiveKit, R2, email, Bible and payment providers
│   │   │   ├── schemas/          Pydantic request and response models
│   │   │   ├── api/              deps.py (sign-in, church and staff roles), routes/ (thin)
│   │   │   ├── services/         Business rules, one module per area
│   │   │   └── main.py           Builds the FastAPI app
│   │   └── tests/                pytest, with an in-memory fake database
│   │
│   └── web/                      Frontend (Next.js)
│       └── src/
│           ├── app/              Pages: public site, /c/{slug} church app, /platform, /guest
│           ├── components/       Design system (ui), brand, layout
│           ├── features/         One folder per feature:
│           │                     auth, church, members, invitations, sessions, room,
│           │                     guests, bible, quiz, questions, recordings, structure,
│           │                     notifications, billing, support, console, platform,
│           │                     marketing
│           ├── lib/              API client, Supabase client, formatting, error reporter
│           └── styles/           Brand theme and fonts
│
├── packages/
│   └── shared/                   Types and Zod schemas shared with the web app
│
├── supabase/
│   ├── migrations/               Database schema and security rules (SQL), in order
│   └── seed.sql                  Sample data for local development
│
├── .github/workflows/            Checks, background jobs, GitHub Pages
└── docs/                         Setup, architecture, database, API, plans
```

### Who may import what

Each layer only reaches *down*. This keeps every folder focused on one job.

```mermaid
flowchart TB
    subgraph web [apps/web]
        pages[app/ pages] --> features[features/*]
        features --> ui[components/ui, brand, layout]
        features --> wlib[lib/ api-client]
    end

    subgraph api [apps/api]
        routes[api/routes/] --> deps[api/deps.py]
        routes --> services[services/]
        routes --> schemas[schemas/]
        services --> clients[clients/]
        services --> schemas
    end

    wlib -- HTTP JSON --> routes
    features --> shared[[packages/shared]]
```

- **Pages** only arrange features. **Features** hold screens and data hooks.
  **`components/ui`** knows nothing about churches or sessions, so it can be reused anywhere.
- **Routes** read the request and call a service. **Services** hold the rules
  (who can join, how quizzes are scored). **`clients/`** wraps outside services, each
  behind an interface with a fake for tests.
- **`schemas/`** (Pydantic) and `packages/shared` describe the same JSON; change both
  together.

---

## Tech stack

| Area | Choice | Why |
| --- | --- | --- |
| Languages | TypeScript (strict) for the web, Python for the API | Mistakes caught early on both sides |
| Frontend | Next.js 15, React 19, Tailwind CSS 4 | Fast pages, simple routing, the brand theme in one file |
| Data fetching | TanStack Query | Caching, loading and error states without extra code |
| Backend | Python, FastAPI, Pydantic, uv | Typed and fast, with API docs at /docs |
| Database and sign-in | Supabase (Postgres, Auth) | Managed Postgres, password and email-link sign-in, two-step sign-in, row-level security |
| Video, voice, recording | LiveKit | Built for large rooms; records with Egress; can be self-hosted |
| Files | Cloudflare R2 | Cheap storage with no download fees |
| Email | Brevo | Transactional email from an outbox table, with retries |
| Scripture | API.Bible | Licensed translations, cached for 24 hours |
| Payments | Paystack and Stripe | Naira and card payments behind one billing layer |
| Hosting | Vercel | Website at `/`, API at `/api`, from the main branch |
| Tests and checks | pytest, Ruff, Prettier, TypeScript | Run on every pull request |

---

## Getting started

> **First time?** Follow [docs/setup.md](docs/setup.md). It lists the sign-up links
> (Supabase, LiveKit, Cloudflare), uses their hosted free plans so Docker is not
> needed, and shows how to make yourself the first staff owner. For a live deployment,
> follow [docs/go-live.md](docs/go-live.md). The steps below are for a fully local
> database instead.

**You need:** Node.js 20+, pnpm 9, Python 3.12+ with uv, and Docker (for the local
database). `pnpm setup` runs `pnpm install` and `uv sync`.

1. **Install**

   ```powershell
   corepack enable
   pnpm setup
   ```

2. **Start the local database** (first run downloads Docker images)

   ```powershell
   pnpm db:start
   ```

   It prints a local `API URL`, `anon key` and `service_role key`. Keep them for step 3.

3. **Add your settings**

   ```powershell
   Copy-Item apps/api/.env.example apps/api/.env
   Copy-Item apps/web/.env.example apps/web/.env.local
   ```

   Fill in the Supabase values from step 2, and the LiveKit keys from its dashboard.
   Everything else is optional locally: without it, emails go to the log and the
   Bible shows references only.

4. **Run both apps**

   ```powershell
   pnpm dev
   ```

   - Web app: <http://localhost:3000>
   - API: <http://localhost:4000/health> (docs at /docs)
   - Sign-in emails (local): <http://localhost:54324>

The seed data creates a church, Grace Chapel (`/c/grace`), owned by
`leader@emmaus.test`, with upcoming sessions.

---

## Everyday commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Runs the web app and the API together |
| `pnpm dev:web` / `pnpm dev:api` | Runs one of them |
| `pnpm typecheck` | Checks TypeScript types (web and shared) |
| `pnpm lint` | Lints the Python API (Ruff) |
| `pnpm test` | Runs the API tests (pytest) |
| `pnpm test:web` | Runs the website's tests |
| `pnpm build` | Builds the web app for production |
| `pnpm format` | Formats every file (Prettier and Ruff) |
| `pnpm db:reset` | Rebuilds the local database from migrations and seed data |

---

## Environment variables

| App | File | Required | Optional |
| --- | --- | --- | --- |
| API | `apps/api/.env` | `WEB_ORIGIN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | `R2_*` (recordings and uploads), `API_PREFIX` (`/api` on Vercel), `CRON_SECRET` (background jobs), `BREVO_API_KEY`, `EMAIL_FROM_*`, `API_BIBLE_KEY`, `API_BIBLE_BIBLE_ID`, `PAYSTACK_SECRET_KEY`, `STRIPE_*` |
| Web | `apps/web/.env.local` | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_CONTACT_EMAIL` |

Each `.env.example` explains its values. Secrets live only in the API. Anything
starting with `NEXT_PUBLIC_` is visible in the browser. The API refuses to start if a
required setting is missing, and says which one.

---

## Hosting and automatic checks

- **Vercel** builds and deploys the main branch: the website at `/` and the API at
  `/api` (see `vercel.json`). Each pull request gets a preview.
- **Database changes** are SQL files in `supabase/migrations/`, run in order in the
  Supabase SQL Editor before the code that needs them is merged.
- **Checks** (`.github/workflows/ci.yml`) run on every pull request: Ruff, the API
  tests, Prettier, the website's tests, TypeScript and a production build.
- **Background jobs** (reminders, emails, media clean-up) run through `/api/jobs/tick`:
  every 5 minutes from a timer in Supabase, with Vercel Cron and
  `.github/workflows/jobs.yml` as spares.
- **GitHub Pages** (`.github/workflows/pages.yml`) publishes a static copy of the
  public pages.

---

## Documentation

| Document | What is in it |
| --- | --- |
| [docs/setup.md](docs/setup.md) | Accounts to create, settings, the first staff owner |
| [docs/go-live.md](docs/go-live.md) | Going live step by step, with a check after each step |
| [docs/architecture.md](docs/architecture.md) | How the parts talk: sign-in, rooms, recording, quizzes, jobs, support |
| [docs/database.md](docs/database.md) | Every table, the ER diagram and the security rules |
| [docs/api.md](docs/api.md) | Every endpoint, who can call it, and the room messages |
| [docs/product-spec.md](docs/product-spec.md) | Who uses Emmaus, every screen, and the permission matrix |
| [docs/scaling-plan.md](docs/scaling-plan.md) | Growing from 5,000 to 1 million users: stages, costs, prices, team, risks |
| [docs/release-readiness.md](docs/release-readiness.md) | What was tested before release, what is unfinished, and what the owner must do |
| [docs/progress.md](docs/progress.md) | What has been built and merged, and what is next |
| [docs/roadmap.md](docs/roadmap.md) | The build phases and their status |
| [docs/brand.md](docs/brand.md) | Colours, type, logo use and the contrast checks |
| [docs/conventions.md](docs/conventions.md) | Naming, file layout and how to add a feature |
| [docs/mobile.md](docs/mobile.md) | The phone app: running it, making an Android file, notifications, stores |
| [docs/SECURITY.md](docs/SECURITY.md) | How data is protected, and the rules to keep |
| [docs/SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md) | The December 2026 security audit: findings, fixes and what remains |
| [docs/audit.md](docs/audit.md) | The original audit, from before Emmaus became a multi-church platform |

---

## Where it is going

Emmaus is live. The next stage is getting ready for 5,000 users: our own LiveKit
servers, database backups, audio recordings by default, the Bible text stored in the
database, live-hour counting and paid plans. The full plan, from 5,000 to 1 million
users, is in [docs/scaling-plan.md](docs/scaling-plan.md), and what is built so far is
in [docs/progress.md](docs/progress.md).
