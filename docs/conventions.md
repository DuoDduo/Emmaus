# Conventions

Short rules that keep the code easy to read and easy to reuse.

## Code style

- **TypeScript strict mode** in the web app. No `any` unless a library forces it.
- **Python with type hints** in the API, checked by Ruff.
- **Lines stay under 100 characters** (`.editorconfig`, Prettier and Ruff are set to 100).
- **Small files.** One component, service or route group per file. If a file
  passes about 150 lines, it is probably doing two jobs.
- **Comments say why, not what.** Every exported function and component has a
  one-line doc comment explaining its purpose.
- **Format before committing:** `pnpm format`.

## Naming

| Thing | Style | Example |
| --- | --- | --- |
| Web files and folders | kebab-case | `session-card.tsx`, `api-client.ts` |
| Python modules | snake_case | `quiz_scoring.py` |
| React components | PascalCase | `SessionCard` |
| Hooks | `use` + camelCase | `useSessions` |
| API route modules | `api/routes/<area>.py` | `api/routes/sessions.py` |
| API service modules | `services/<area>.py` | `services/recordings.py` |
| Pydantic models | PascalCase | `SessionCreate` |
| Database | snake_case, plural tables | `quiz_answers.answered_at` |
| JSON fields | camelCase | `startsAt` |
| Constants | UPPER_SNAKE_CASE | `ROOM_TOKEN_TTL_SECONDS` |

## Where code goes

```mermaid
flowchart TD
    q{What are you writing?}
    q -->|A request or response shape| both[apps/api/app/schemas + packages/shared]
    q -->|An HTTP endpoint| route[apps/api/app/api/routes]
    q -->|A business rule| service[apps/api/app/services]
    q -->|A client for an outside service| clients[apps/api/app/clients]
    q -->|A generic UI piece| ui[apps/web/src/components/ui]
    q -->|A screen or data hook for one feature| feature[apps/web/src/features/name]
    q -->|A page URL| page[apps/web/src/app]
    q -->|A table or column| migration[supabase/migrations: new file]
```

### Backend

- **Routes are thin.** FastAPI validates the body with a Pydantic model; the
  route calls one service function and returns its result. No database calls in routes.
- **Dependencies** in `api/deps.py` give routes the database, the signed-in member
  (`CurrentUser`) and role checks (`Leader`).
- **Services hold the rules** and talk to the database. They raise `AppError`
  with a message a person can understand.
- **Lists that can grow** (members, attendance, answers) are read with `all_rows` from
  `core/rows.py`. Supabase answers with at most 1,000 rows and does not say it left any out.
  Long lists of ids go through `chunks`, and notices to many people through `notify_many`.
- **Pure logic is separate** so it can be tested without a database
  (see `services/quiz_scoring.py` and `tests/test_quiz_scoring.py`).

### Frontend

- **Pages** (`app/`) only arrange features inside `PageShell`.
- **Features** (`features/<name>/`) own their screens (`components/`) and their
  data hooks (`api.ts`). A feature may use another feature's components, but
  never reaches into its internals.
- **`components/ui`** has no knowledge of Emmaus data. It uses only theme roles,
  so it works in light and dark mode automatically.
- **Data** always goes through `lib/api-client.ts`, never `fetch` directly.

## Adding a feature: checklist

1. Add the request and response models to `apps/api/app/schemas` and the
   matching Zod schemas to `packages/shared`.
2. If data is stored: add a migration in `supabase/migrations` (new file, timestamped).
3. Backend: a service in `services/`, then a router in `api/routes/`, listed in
   `api/routes/__init__.py`. Add a test in `tests/`.
4. Frontend: `features/<name>/api.ts` for hooks, `components/` for screens.
5. Add a page in `app/` if it needs its own URL.
6. Update `docs/api.md` (and `docs/database.md` if tables changed), and add the pull
   request to the table in `docs/progress.md`.
7. Run `pnpm typecheck`, `pnpm lint` and `pnpm test`. The same checks run on every pull
   request.
8. If there is a migration, run it in the Supabase SQL Editor before merging.

## Commits

- Present tense, short subject: `Add reminder sender job`.
- One logical change per commit.
