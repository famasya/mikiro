# SPEC 07 | Architecture, security and delivery
Version: 0.3 • Status: Proposed • Solo-founder architecture

## Architecture decision
See ADRs below. Cloudflare Workers Paid, TanStack Start, Hono, SQLite-backed Durable Objects, D1, Queues, Workflows and private R2. Vectorize is gated by dedup quality/volume. AI Gateway BYOK for offline inference. One codebase, one production deployment with global ingress, one logical ID matchmaking pool. No Redis, PostgreSQL, containers or dedicated servers in MVP.

```text
Mobile PWA -> Workers (TanStack Start + Hono /api)
                 |-> MatchmakerDO (ticket authority)
                 |-> GameRoomDO (WebSocket + SQLite)
                 |-> D1 (catalog, users, results, aggregates)
GameRoomDO -> durable outbox -> Queue -> D1 result ledger
Admin/Cron -> Workflows -> AI Gateway -> D1 drafts/review
                       |-> R2 evidence; optional Vectorize
```
Repo: apps/web, apps/edge (Hono routes and DO exports), packages/game-core, packages/contracts, packages/question-engine, packages/i18n, db/migrations, docs. Use one Worker entrypoint dispatching API and TanStack Start handler; validate pinned adapter versions in M0. Separate factory Worker only if isolation/budget requires it. Use Cloudflare CLI `cf` for greenfield, or existing Wrangler if repository already uses it; do not mix config systems. Bindings: DB, MATCHMAKER, GAME_ROOM, RESULTS_QUEUE, FACTORY_WORKFLOW, EVIDENCE_BUCKET, optional QUESTION_INDEX; secrets via platform secret bindings. Separate staging resources and secrets.

## Core persistence
D1 owns players, sessions, catalog, final matches, result inbox and aggregates. Matchmaker SQLite owns queue_tickets and reservations; room SQLite owns live matches, participants, questions, answers and outbox. Names below are logical schemas, not all D1 tables. Copy only bounded final summaries and required audit references to D1. Cross-store foreign keys are application invariants; enforce local foreign keys and verify pinned IDs at initialization.
players(id, kind, display_name, created_at); guest_sessions(id, player_id, token_hash, expires_at); rooms(id, invite_id, host_player_id, expires_at); queue_tickets(id, player_id, status, joined_at, match_id); matches(id, mode, status, created_at, deadline, started_at, ended_at, seq, result_json); match_participants(match_id, seat, player_id nullable, opponent_type, synthetic_profile_id nullable); match_questions(match_id, sequence, semantic_revision_id, option_order, opens_at, deadline_at); match_question_variants(match_id, sequence, seat, version_id); answers(match_id, version_id, seat, option_id, accepted_at, elapsed_ms, correctness, points); invite_links(id, owner_player_id, kind, expires_at, group_id); event_outbox(event_id, type, payload, processed_at). Question schema in spec 04.
Constraints: unique active ticket per human (or single active reservation), unique seat, unique question sequence per match, unique answer per match-question-seat; match outcome transactional and idempotent. Use migrations and backups; no production question edits in-place.

## Security and privacy
- Guest session opaque secure cookie over TLS, session rotation at claim; CSRF protection for state-changing HTTP, validate WebSocket origin/auth and membership.
- Enforce authorization on every room/match/report/admin action. Rate-limit by account and bounded network signals, prevent invite enumeration with random opaque IDs, expire links and scrub logs.
- Server owns answer selection/scoring/clock; no future questions or keys in client payload, CDN cache, public bundles or analytics.
- Detect suspicious repeated pairings, impossible times and replay abuse; flag for review rather than auto-ban solely on latency. Competitive fairness before ratings.
- Store minimal profile data, no contact upload; account deletion and ghost consent withdrawal; retention proposal: raw match/answer records 90 days, aggregation thereafter if privacy policy permits, active account history configurable. Review applicable regulations and child privacy before launch. No legal compliance assertion.
- Secret manager/env injection, no API keys in clients or repo. Model budget and source domain allowlist; sanitize untrusted source content; curate unsafe output.

## Delivery milestones (sequence, estimates not commitments)
| Milestone | Deliverable | Exit condition |
|---|---|---|
| M0, ~3 days | Validate game rules with 10-20 testers; seed original 100 questions | Fun signal, understandable feedback and clear fallback |
| M1, ~1 week | Guest, bot duplex game, server scoring/results | Deterministic scoring tests; completion on mobile |
| M2, ~1 week | Human queue, WebSocket, private rooms, share attribution | Two-device matches, races and resume verified |
| M3, ~1-2 weeks (parallelizable with M2) | Question Factory, admin QA, 2k reviewed questions | Audit and privacy checks, source approvals; adjust capacity to reviewer hours |
| M4, public beta 30 days | Events, organic growth, measurement | Report KR cohorts; scale only after liquidity and retention signal |

Critical path: content production/review and real-device playability, not feature count. Start question prototype and community interviews during initial engineering. 2k reviewed questions may require longer depending on reviewer time, so review hours are explicit gate, not arbitrary deadline.

## Test strategy and operational gates
- Unit: scoring, deadlines, tie, option shuffle, bot probability, item dedup.
- Integration: transactional queue pair/cancel, answer uniqueness, invalid IDs, auth, session claim, source validation, job retry, outbox.
- E2E: two real mobile clients with intermittent network, guest-first flow, room link expiry, bot provenance, question reports, rematch, wrong-answer explanation.
- Load: initial 200 connections, 100 matches, bursts/reconnect and queue races. Collect p95 server processing and end-to-end wait; ensure no double scoring or stale answers.
- Observability: structured logs with request/match IDs, traces for match steps, metrics for latency, queue depth, reconnect, completion, content spend and backlog; alert on repeated voids, unprocessed outbox and quota.
- Backup/restore test before beta, recover coordinator state or safely void. Separate staging and prod; migrate backwards-compatibly, feature flag bot/ghost/new rules, rollback app without modifying historical scores.
- Release control: no open P0 defects, privacy/rights approvals, test pass documented, enough approved questions. Use feature flags/config for timing and bot weights; freeze rules per match.

## Open founder decisions
1. Final name, brand and original visual style.
2. Confirm match length and speed bonus with playtest; speed scoring risks disadvantaging slow networks or accessibility needs.
3. Placement policy and auth method based on latency and cost.
4. Whether to include prizes, daily quiz, events, ghost replay, or competitive rating in first public beta beyond P0.
5. Content licensing and reviewer capacity; confirm model providers and spend cap.
6. Long-term monetization only after retention; no payment scope in MVP.

## v0.2 localization architecture and delivery
Keep modular monolith, one logical placement policy, one D1 database, one authoritative public queue. Add shared locale/market configuration and translation key package; id-ID is sole shipped locale in alpha. BCP 47 locale tags, ISO 3166 market codes, IANA timezone names, UTC timestamps. Deployment region is infrastructure config. Resolve supported locale explicitly at session start; UI fallback to id-ID with notice, content requires approved eligible variant. Use Intl for formatting; avoid concatenated translated strings. Store player preferences independently of session/match snapshot; no locale change mid-match.

Schema additions: player_preferences(player_id, locale, market, timezone, allow_cross_market); queue_tickets add locale, market, supported_locales, allow_cross_market; matches add resolved_market_policy, coordinator_region; match_participants add pinned_locale; match_question_variants references immutable question_version; answers reference semantic option ID and seat variant version, with unique (match_id, sequence, seat). Foreign keys ensure revision/variant consistency; see spec 04. Migration from v0.1 if implemented: backfill id-ID/ID only for known launch records, preserve unknown legacy analytics, map existing question versions to semantic revisions and stable option IDs, verify counts and historical scores before switching reads. No migration necessary for greenfield. Additive protocol changes and feature flags for pilots.

Delivery: M1 adds translation keys and semantic schema; M2 pins per-seat variants and queue preference fields; M3 adds market-aware factory metadata and analytics. No extra service, translation UI, English bank, cross-region routing or public cross-language queue in MVP. P1 adds reviewed second locale and private cross-language pilot after PRD gates. Multi-region requires measured RTT/capacity benefit and explicit architecture decision; never replicate live match authority across regions.

Tests: locale fallback, Unicode and long strings, UTC/timezone boundaries, option mapping, variant revision integrity, migration replay, queue compatibility, cross-language fairness and rollback. Existing load and security gates remain. Open decisions: brand, placement, next market, translation provider, expansion budget; validate before committing.

## v0.3 ADR register
| ADR | Decision | Alternatives / reason | Revisit trigger |
|---|---|---|---|
| 001 | Workers + Hono + TanStack Start | Node VPS simpler locally; managed edge reduces operations. Go adds language boundary. | Adapter incompatibility or measured runtime constraint |
| 002 | SQLite DO per match, single matchmaker | Redis locks and standalone sockets require recovery coordination; DO isolates match authority. | Sustained queue overload, not DAU alone |
| 003 | D1 + room SQLite | Neon/Hyperdrive offers richer SQL; external DB unnecessary for initial catalog. DO-only impairs global queries. | D1 storage >7 GB or persistent write saturation after tuning |
| 004 | Queue + durable outbox | Direct D1 write couples gameplay to DB availability; queue decouples but requires dedup. | Recovery SLO cannot be met |
| 005 | Workflows for bounded factory batches | Custom cron/queue state machine has more retry code; no always-on agent. | Workflow cost or limits materially constrain batches |
| 006 | Exact dedup first, Vectorize optional | pgvector needs external DB; vector similarity is not correctness proof. | Measured duplicate rate or curator workload |
| 007 | AI Gateway BYOK | Direct provider calls lack centralized controls; unified billing adds fee. | Provider support or measured economics |
| 008 | Pure TS engine, single ID market | Multi-region/multi-language launch fragments liquidity. | PRD expansion gates and measured RTT |

## Failure recovery and idempotency
Room state and outbox are committed atomically in SQLite. Queue send is not atomic with SQLite: resend stable result ID until consumer receipt. Consumer D1 transaction inserts immutable result with unique match ID and payload hash, then applies dependent stats exactly once using insert-trigger or guarded transaction; conflicting hash quarantined. Ack queue only after commit; DLQ alerts and manual replay preserve original ID. Never rely on Queue retention as sole backup. Room retains pending result indefinitely until confirmed, with capped retry interval and operator alert. Use receipt lookup to clean confirmed rooms after 7 days (proposed). Matchmaker uses reservation generation and deterministic room ID; reconcile uncertain initialization before releasing tickets. On DO restart restore snapshot and deadlines; if fairness cannot be maintained void, not replay answers. D1 outage: existing rooms with snapshots finish, new starts fail closed if catalog/session unavailable; show result pending. R2 archive failure does not block match, retry separately. Factory failure pauses publication, not gameplay. Backup D1 using Time Travel and periodic verified exports; restore into isolated staging, reconcile result ledger before reopening writes. Recovery objectives proposed: no lost acknowledged answers for recoverable object failures, result visibility p95 <60s normally, operator response to backlog within 1 hour, disaster RPO 24h/RTO 4h subject to restore drill. No claim of cross-region disaster immunity.

## Resource limits and application guardrails
Snapshot 2026-12-26, Paid plan unless stated; verify account limits before launch.
| Resource | Published limit / constraint | App guardrail |
|---|---|---|
| Workers CPU | default 30s, configurable to 5 min | API p95 CPU <10ms; bounded requests |
| DO | soft ~1,000 requests/s per object; 10 GB SQLite/object; default 30s CPU | 2 seats/room; 8 KiB frames; queue shard review at sustained 200 req/s or latency breach |
| D1 | 10 GB/database; 100 bound params; 2 MB row; 30s query; 30-day Time Travel | alert 7 GB; indexed queries; <=100 params; archive old events |
| Queues | 128 KB message; 100 messages/batch; 5,000 msg/s/queue; retention up to 14 days | <=16 KiB message, batch 20, DLQ, 14-day retention; retry budget |
| Workflows | CPU configurable to 5 min | 25 candidates/batch, 2 concurrent batches; compact outputs; verify current step/state limits before M3 |
| R2 / Vectorize | service-specific quotas and model dimension constraints | private R2, lifecycle rules; one optional index; verify current quotas before enabling |
No hard throughput guarantee from published limits. DO placement hints are best-effort; measure actual RTT. Avoid per-second ticks, per-answer D1 writes, full scans and unbounded logs.

## Cost model (USD/month, 30 days)
Official rates retrieved 2026-12-26; estimates not quotes. Paid base $5/account. Included monthly units and overages:
| Meter | Included | Overage |
|---|---:|---:|
| Worker + Workflow requests | 10M | $0.30/M |
| Worker + Workflow CPU | 30M ms | $0.02/M ms |
| DO requests | 1M | $0.15/M |
| DO active duration | 400k GB-s | $12.50/M GB-s |
| DO SQLite reads / writes | 25B / 50M | $0.001/M / $1/M |
| DO storage | 5 GB-month | $0.20/GB-month |
| D1 reads / writes | 25B / 50M | $0.001/M / $1/M |
| D1 storage | 5 GB-month | $0.75/GB-month |
| Queue operations | 1M | $0.40/M |
| Workflow steps / storage | 500k / 1 GB-month | $0.80/100k / $0.20/GB-month |
| R2 Standard storage | 10 GB-month | $0.015/GB-month existing rate; $0.0185 for new subscriptions Jan 1 2027, existing Mar 15 2027 |
| R2 class A / B | 1M / 10M | $4.50/M / $0.36/M |
| Vectorize queried / stored dimensions | 50M / 10M | $0.01/M / $0.05/100M |
AI Gateway core free; provider inference, Workers Logs, guardrails and exports may cost extra; Unified Billing credit purchases add 5%. Use BYOK. R2 standard egress free. DO incoming WS messages billed 20:1 for request meter, outgoing free; initial connection, RPC and alarms count. DO duration uses 0.128 GB times active/non-hibernatable seconds, not CPU seconds. Queue normal delivery uses 3 operations per <=64 KB message including metadata; retries add operations. Vectorize queried dimensions use (queries + stored vectors) × dimensions per docs. Allowances shared with other workloads on account; model assumes dedicated unused allowance. Round DO/R2 overages up to billing units; other meters modeled proportionally for planning.

Assumptions: 3 player match starts/day per DAU; conservative one room per start (bot-heavy upper bound, human pairs reduce count). 5 dynamic Worker requests/start, 5ms CPU/request, 18 billable DO requests/room (including alarms, RPC, connections and weighted WS), 100 DO rows written and 200 read/room, 12 D1 writes and 100 reads/room including indexes, one result message/room, 10 active DO seconds/room with hibernation vs 120 seconds without. Matchmaker overhead 2,000 active seconds/day; room retention 7 days after receipt. Factory allowance scenario: 12,500 candidates, 500 workflows, 10 steps/workflow, 2M CPU ms and 1 GB-month state; 10k vectors × 768 dimensions, 12,500 queries. R2 5 GB-month and 100k A/B operations; DO storage 1/3/8 GB-month and D1 0.5/2/8 GB-month respectively for three scenarios. These storage and activity values are hypotheses, not measured; 8 GB D1 triggers review.

| DAU | Rooms/month | DO active GB-s | Estimated infrastructure | Without hibernation |
|---:|---:|---:|---:|---:|
| 100 | 9,000 | 19,200 | $5.00 | $5.00 |
| 1,000 | 90,000 | 122,880 | $5.15 | $17.65 |
| 10,000 | 900,000 | 1,159,680 | $63.43 | $225.93 |

Factory inference separate: 12,500 candidates × assumed $0.003 = $37.50 generation/judge; embedding, retrieval, retries and human review extra. Not a verified model quote. Factory platform meters above fit included allowances. Excludes taxes, domains, observability overages, optional security plans, marketing and other account workloads. Queue consumer CPU/requests and extra matchmaker requests must be measured; scenario uses simplified aggregate allowance and is not a bill forecast. Set $25 early-beta alert, $50 investigation threshold, separate daily factory budget; avoid account-wide hard stop that interrupts active games. Recalculate after first 1,000 matches using dashboard metrics, especially DO duration and row writes.

### Official references (checked 2026-12-26)
- https://developers.cloudflare.com/workers/platform/pricing/
- https://developers.cloudflare.com/durable-objects/platform/pricing/
- https://developers.cloudflare.com/durable-objects/platform/limits/
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.cloudflare.com/queues/platform/limits/
- https://developers.cloudflare.com/workflows/reference/pricing/
- https://developers.cloudflare.com/r2/pricing/
- https://developers.cloudflare.com/vectorize/platform/pricing/
- https://developers.cloudflare.com/ai-gateway/reference/pricing/
- Implementation references (recheck at build): https://developers.cloudflare.com/durable-objects/best-practices/websockets/ and https://developers.cloudflare.com/workflows/reference/limits/

## Load and resilience test plan
Use pure TS unit/property tests and Workers runtime integration tests; staging with real bindings is mandatory for hibernation and billing. Build k6 WebSocket/HTTP scenarios with authenticated test guests and synthetic test-only catalog. Run from Indonesian mobile networks and external region for RTT comparison. Do not load test production without approval.
| Stage | Workload | Gate |
|---|---|---|
| Smoke | 2 real devices, 20 games | no answer loss, reconnect, correct labels |
| Alpha | 200 sockets / 100 rooms, 15 min | p95 processing <=150ms, no duplicate assignment/result |
| Burst | 500 joins in 10s, 500 sockets | p95 playable offer <=8s under normal capacity; report human wait separately |
| Soak | 1,000 sockets / 500 rooms, 60 min | error <1%, no growing backlog, stable CPU/storage |
| Chaos | 10% reconnects, duplicate frames, late alarms, D1/Queue fault injection | no double scoring; durable pending result eventually reconciles |
| Cost A/B | same 1,000 games with hibernation vs ordinary sockets in staging | measure GB-s/room, requests, rows; compare model and revise |
Record client RTT, server processing, alarm lateness, p95/p99 wait, match completion, result lag, queue depth, DO active duration and billed meters. Use deterministic expected scores and compare D1 ledger to room terminal records. Fail release on any integrity violation, even if latency passes. Test actual eviction/hibernation and deployment rollback with pinned protocol versions; local emulator alone is insufficient. No results claimed yet.
