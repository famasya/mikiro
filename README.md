# Mikiro

Mikiro is an original Indonesian real-time trivia game. Two players answer the same 10 multiple-choice questions at the same time. If no human opponent is found after 8 seconds, a player can choose a labeled computer opponent.

Mikiro is inspired by the quiz-duel genre and is not a replica of Duel Otak. All content and UI are original or properly licensed.

Status: pre-beta. Runs locally. Production deployment is not set up, and no cloud resources have been provisioned.

## Features

- Guest play: no sign-up needed for the first match. Accounts (email or Google) are optional.
- Live 1v1 matches with an authoritative server. Each question has 8 seconds to answer. Correct answers score 100 to 150 points, based on answer speed.
- Matchmaking: a public queue that offers a computer opponent after 8 seconds, and private rooms with invite links.
- Practice and daily quiz modes.
- Match history, question reports, and quarantine for reported questions.
- Admin dashboard at `/admin`: Question Factory for multilingual generation, validation, review and publication, plus stats, question accuracy, import, translation, and reports.

## Tech stack

- Frontend: React 19, TanStack Start and Router, Tailwind CSS, Vite.
- Backend: Cloudflare Workers with Hono. Durable Objects with SQLite for matchmaking (`MatchmakerDO`) and match state (`GameRoomDO`).
- Data: D1 (via Drizzle ORM), Separate Queues for result processing and Question Factory jobs, R2 for evidence storage.
- Auth: Better Auth, with guest sessions and optional Google OAuth.
- Question translation: OpenRouter through the AI SDK.

## Getting started

Requirements: Node 24 and pnpm.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open http://localhost:5173. The first run creates `.dev.vars` with local secrets. Set `ADMIN_EMAILS` in `.dev.vars` to access the admin dashboard. To play as two people, use two separate browser profiles. Tabs in the same profile share one account.

For full setup details (Google OAuth, admin access, translation keys, local database), see [docs/local.md](docs/local.md). The guide is in Indonesian.

## Scripts

| Command | Purpose |
|---|---|
| `pnpm dev` | Initialize local secrets and start the dev server |
| `pnpm build` | Build the Worker bundle and Cloudflare types |
| `pnpm check` | Type-check with `tsc --noEmit` |
| `pnpm test` | Run unit tests (`node --test`) |
| `pnpm test:e2e` | Run end-to-end scripts against a running local server. Requires Chrome. |
| `pnpm db:generate` | Generate Drizzle migrations after schema changes |

Run `pnpm exec drizzle-kit check` to validate migrations.

## Project layout

```text
src/        UI routes and components (TanStack Start)
edge/       Worker entry (Hono routes), Durable Objects, admin and auth handlers
packages/   Question catalog and generation, game rules, growth helpers
db/         Drizzle schema and SQL migrations
tests/      Unit tests (*.test.mjs) and e2e scripts
scripts/    Local setup helpers
```

Cloudflare bindings are defined in `cloudflare.config.ts`. Each environment needs its own D1 database, queue, DLQ, R2 bucket, and secrets. Deployment is not automated.

## Documentation

- [PRD](PRD-trivia-game.md): product goals, scope, and launch gates.
- [Local setup](docs/local.md): running, accounts, and limits before beta (Indonesian).
- [State invariants](INVARIANTS.md): rules for matchmaking, room state, and identity that the code must keep.
- [Specs](specs/): gameplay, realtime matchmaking, opponents, question factory, growth, analytics, and architecture. These are proposals. Where a spec conflicts with the PRD, the PRD wins.

## Limits before beta

Not yet built or verified: email verification and account recovery, self-service account deletion, automated source retrieval and independent source audits for questions, competitive ratings, match replays, community events, and notifications. Load tests, failure-recovery tests, data retention review, and testing on real devices are also still pending.

Question content has not had a fact audit, license review, or language equivalence check for publication.
