# Emmaus

**Walk the Word together.**

Emmaus is our church's own place to meet online. Members join from a web browser to:

- study the Bible together on **video or voice calls**, with a **shared Bible** that
  follows the leader
- watch the **Sunday livestream**
- see the **schedule** and get **reminders**
- **record** meetings and watch them later in the **library**
- take part in **live quizzes** with a results board

Sessions are built for 50 or more people.

---

## Contents

- [How it fits together](#how-it-fits-together)
- [Project structure](#project-structure)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Everyday commands](#everyday-commands)
- [Environment variables](#environment-variables)
- [Documentation](#documentation)
- [What is built, and what is next](#what-is-built-and-what-is-next)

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
        r2[(Cloudflare R2<br/>recording files)]
    end

    member --> web
    web -- "REST + sign-in token" --> api
    web -- "sign in" --> supa
    web -- "audio, video, data messages" --> lk
    api --> supa
    api -- "room tokens, start/stop recording" --> lk
    lk -- "webhooks" --> api
    lk -- "MP4 upload" --> r2
    api -- "signed playback links" --> r2
    web -.uses.-> shared
    api -.uses.-> shared
```

More diagrams (joining a room, recording, quizzes, the database) are in [`docs/`](docs).

---

## Project structure

```text
emmaus/
├── apps/
│   ├── api/                      Backend (Python + FastAPI, uv)
│   │   ├── app/
│   │   │   ├── core/             Settings, constants, errors
│   │   │   ├── clients/          Supabase, LiveKit and R2 clients
│   │   │   ├── schemas/          Pydantic request and response models
│   │   │   ├── api/              deps.py (sign-in, roles), routes/ (thin)
│   │   │   ├── services/         Business rules, one module per area
│   │   │   └── main.py           Builds the FastAPI app
│   │   └── tests/                pytest
│   │
│   └── web/                      Frontend (Next.js)
│       └── src/
│           ├── app/              Pages and layouts (routing only)
│           ├── components/
│           │   ├── ui/           Design system: Button, Card, Badge, Input...
│           │   ├── brand/        The Emmaus logo
│           │   └── layout/       Header, page frame, theme switch
│           ├── features/         One folder per feature
│           │   ├── auth/         Sign-in
│           │   ├── sessions/     Schedule and reminders
│           │   ├── room/         Live room and shared Bible
│           │   ├── quiz/         Live quiz and results
│           │   └── recordings/   Library and playback
│           ├── lib/              API client, Supabase client, formatting
│           └── styles/           Brand theme and fonts
│
├── packages/
│   └── shared/                   Zod schemas, types and constants for the web app
│
├── supabase/
│   ├── migrations/               Database schema and security rules (SQL)
│   └── seed.sql                  Sample data for local development
│
└── docs/                         Architecture, database, API, brand, conventions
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
  (who can join, how quizzes are scored). **`clients/`** wraps outside services.
- **`schemas/`** (Pydantic) and `packages/shared` (Zod) describe the same JSON;
  change both together.

---

## Tech stack

| Area | Choice | Why |
| --- | --- | --- |
| Languages | TypeScript (strict) for the web, Python for the API | Mistakes caught early on both sides |
| Frontend | Next.js 15, React 19, Tailwind CSS 4 | Fast pages, simple routing, the brand theme in one file |
| Data fetching | TanStack Query | Caching, loading and error states without extra code |
| Backend | Python, FastAPI, Pydantic, uv | Typed and fast, with API docs at /docs |
| Validation | Pydantic (API), Zod (web) | Requests checked on the server; forms and room messages in the browser |
| Database and sign-in | Supabase (Postgres, Auth) | Managed Postgres, magic-link sign-in, row-level security |
| Video, voice, recording | LiveKit (Cloud first, self-host later) | Built for large rooms; records with Egress |
| Recording storage | Cloudflare R2 | Cheap storage with no download fees |
| Tests | pytest, Ruff | Tests and linting for the API |

---

## Getting started

> **First time?** Follow [docs/setup.md](docs/setup.md). It lists the sign-up links
> (Supabase, LiveKit, Cloudflare), uses their hosted free plans so Docker is not
> needed, and shows how to make yourself admin. The steps below are for a fully
> local database instead.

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

   Fill in the Supabase values from step 2, and the LiveKit and R2 keys from their dashboards.

4. **Run both apps**

   ```powershell
   pnpm dev
   ```

   - Web app: <http://localhost:3000>
   - API: <http://localhost:4000/health> (docs at /docs)
   - Sign-in emails (local): <http://localhost:54324>

The seed data creates a leader account, `leader@emmaus.test`, and three upcoming sessions.

---

## Everyday commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Runs the web app and the API together |
| `pnpm dev:web` / `pnpm dev:api` | Runs one of them |
| `pnpm typecheck` | Checks TypeScript types (web and shared) |
| `pnpm lint` | Lints the Python API (Ruff) |
| `pnpm test` | Runs the API tests (pytest) |
| `pnpm build` | Builds the web app for production |
| `pnpm format` | Formats every file (Prettier and Ruff) |
| `pnpm db:reset` | Rebuilds the local database from migrations and seed data |

---

## Environment variables

| App | File | Variables |
| --- | --- | --- |
| API | `apps/api/.env` | `WEB_ORIGIN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` |
| Web | `apps/web/.env.local` | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` |

Secrets live only in the API. Anything starting with `NEXT_PUBLIC_` is visible in the browser.
The API refuses to start if a setting is missing, and says which one.

---

## Documentation

| Document | What is in it |
| --- | --- |
| [docs/setup.md](docs/setup.md) | Accounts to create, settings, first admin, going online |
| [docs/architecture.md](docs/architecture.md) | How the parts talk: joining, recording, quizzes, reminders |
| [docs/database.md](docs/database.md) | Every table, the ER diagram and the security rules |
| [docs/api.md](docs/api.md) | Every endpoint, who can call it, and the room messages |
| [docs/brand.md](docs/brand.md) | Colours, type, logo use and the contrast checks |
| [docs/conventions.md](docs/conventions.md) | Naming, file layout and how to add a feature |

---

## What is built, and what is next

**In place now**

- Separate frontend and backend, sharing one set of schemas
- Database schema with row-level security and seed data
- Join and sign-in by email link, profile, schedule, reminders, library with playback
- Live room for video, voice and livestream, with the shared Bible and member quiz panel
- Leader screens: plan, manage and cancel sessions, write quizzes, run them live,
  record from the room
- Admin members screen for giving the leader or admin role
- Recording start/stop and the LiveKit webhook that marks recordings ready
- Server-side quiz scoring, with tests
- The Emmaus brand theme in light and dark, with accessible contrast

**Next**

- Reminder sender (a scheduled job that emails due reminders)
- Passage text from API.Bible in the shared Bible panel
- Waiting room
- Recording chapters in the player
- Attendance reports for admins
