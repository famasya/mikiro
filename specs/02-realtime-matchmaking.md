# SPEC 02 | Realtime protocol and matchmaking
Version: 0.3 • Status: Proposed • Related: F02, F03, F06

## Goals
Fast pairing without a populated game, deterministic fair scoring, no double pairing, reconnect and consistent outcomes. Offer a playable match within p95 8 seconds, not a guarantee of human pairing.

## Architecture and ownership
Authoritative coordinator owns game state, answer acceptance and timers. Clients render state only. D1 persists completed results; MatchmakerDO owns atomic claims in its SQLite storage. One logical placement policy initially, with measured Indonesian mobile latency; physical placement is not guaranteed. Do not run one independent global queue per process.

## Matchmaking contract
1. Join mixed queue authenticated by signed guest/session, idempotency key. Reject active match or existing ticket repetition with existing state.
2. Match two eligible humans atomically: FIFO, no category or rank fragmentation during alpha; avoid repeated pair abuse where alternatives exist. Pairing locks both tickets in one transaction/actor.
3. Send human offer, both ready within 3s. On decline/timeout release unpaired player preserving original wait; cap time and make fallback available.
4. At 8s from first join if no viable human match, offer labeled AI opponent (or replay P1 if consented). User can choose continue waiting, practice or cancel. Never count pending software as human.
5. Invite rooms bypass public queue; both ready to start. Expire idle rooms after 10 minutes (initial config).
6. Cancel and pairing race resolved by atomic queue transition; ticket cancel after matched becomes explicit leave/forfeit, not silent requeue.

## States
Ticket: WAITING -> RESERVED -> MATCHED; WAITING/RESERVED -> CANCELLED/EXPIRED; RESERVED -> WAITING on failed ready.
Match: CREATED -> READY -> RUNNING -> COMPLETED | ABANDONED | VOID.
Question: SCHEDULED -> OPEN -> LOCKED -> REVEALED.
Server stores question index, server timestamps, versioned options, answer records, sequence, scores, deadline and connection state.

## Suggested interfaces (illustrative)
HTTP: POST /guest, POST /queue/join, DELETE /queue/:ticketId, POST /rooms, POST /rooms/:id/join, GET /matches/:id, GET /matches/:id/result.
WebSocket messages include a protocol version, msgId, matchId where relevant, seq, serverTimeMs.
Client -> ready, answer {questionId, questionVersion, optionId, clientMsgId}, resume {lastSeq}, rematch_request, leave, ping.
Server -> queue_state, match_offer {opponentType}, match_start, question_open {questionId, version, optionIds, prompt, opensAt, deadlineAt}, answer_ack, question_reveal {correctOptionId, explanation, scores}, snapshot, match_end, error, pong.
Before reveal, correct option and opponent choice must stay server-side. Server validates membership and current question. Never trust client time or supplied score. Reject malformed messages with typed errors; avoid leaking internal state.

## Durability and fairness
- Timer from authoritative server clock; monotonic elapsed measurement within process. Persist deadline and recover remaining state after coordinator restart. Never reopen elapsed answers.
- One accepted answer per (match, question, player), enforce unique key. Duplicate returns original ack. Idempotent finalization across retries.
- Persist versioned question set and participant identities, accepted answers, score components and final result. On restart resume if consistent; if integrity uncertain void match.
- Sequence snapshots recover dropped/duplicate/out-of-order frames. Resume tokens scoped to membership and expiration; lastSeq never trusted for permissions.
- Use WebSocket Hibernation auto-response for lightweight liveness where supported; avoid periodic application wakeups. Reconnect with jittered exponential backoff capped at 5s. Snapshot on resume. Disconnected human remains human in metrics.
- Latency: pre-send only non-answer metadata if useful; observe bias by RTT. No client-supplied grace. Consider speed-bonus adjustment if measurements show unfairness. Start with fixed deadlines.

## Capacity and SLO assumptions
Example: 1,000 DAU × 15 minutes/day ÷ 1,440 × 3 peak multiplier ≈ 31 peak concurrent players, before queue fragmentation or sampling effects. This does not guarantee low human wait. Estimate observed queue arrival rate, human pair rate and p95 wait per 15-minute window. Initial load-test target 200 parallel connections, 100 concurrent matches incl. reconnect storm, server processing p95 <=150ms (excluding network), no double assignments, answer loss or duplicate scores.

## Verification matrix
- Simultaneous join x100, cancel/claim race, retry after lost offer, duplicate readiness, stale tickets.
- Packet loss, disconnect, replayed/out-of-order answers, expired JWT, cross-match guessed IDs.
- Restart before/after answer commit and match finalization; verify unique durable outcome.
- Bot fallback label visible before accept; both humans always have priority when available.
- No humans online: user can still complete practice from queue and report is labeled type=bot.

## v0.2 market-aware matchmaking
Alpha: one public mixed queue, one logical placement policy, ID market and id-ID locale. Persist ticket preferences `{locale, market, supportedLocales, allowCrossMarket}` and measured connection RTT; defaults id-ID, ID, [id-ID], false. Region is server routing metadata, not a proxy for language. No separate queues by city, category, rank or language at launch. Existing atomic claim and 8s fallback remain authoritative.

Future eligibility: active sessions, compatible mode, consent for cross-market, approved common semantic item pool with enough fresh items for a full match, acceptable measured latency. Prefer same market and locale, then opt-in compatible cross-market candidates; never widen by silently changing language. Private invite pilot may bypass market preference with both players' consent, but not content or fairness checks. Compute eligible pool before atomic reservation; revalidate on claim. If no eligible match, offer labeled bot or continue waiting. Keep original wait timestamp.

Protocol extension: queue join carries preferences; match_offer returns resolved market policy, seat locale and opponent type; question_open carries semanticItemId, itemRevision, variantVersionId, stable option IDs, localized prompt, server deadline. Answer validates against seat's pinned variant and semantic option ID. Reveal uses same variant. No answer key before reveal. Resume restores exact pinned locale/version. Version protocol additively; legacy clients remain id-ID only.

Do not split queues until measured arrival rates, p95 human wait, abandonment and pair rates justify it. Test RTT by market and mobile network; pilot cross-region only after fairness review, use one authoritative coordinator per match. Acceptance: incompatible tickets never pair, cross-market opt-out honored, locale changes cannot mutate active tickets, race/reconnect and fallback tests pass, no silent language fallback.

## v0.3 Durable Object implementation
- MatchmakerDO named `public:id` owns tickets, reservations, expiry and a unique active player constraint. Serialize claims in synchronous SQLite transactions; never await network I/O inside a claim. Persist deterministic match ID and reservation generation before calling GameRoomDO. Retry initialization with same ID and payload hash; conflicting payload is an integrity error. Keep reservation until room acknowledges or expiry reconciliation proves it never started. Cancel uses compare-and-set generation; late ready cannot resurrect an expired ticket. An alarm schedules earliest expiry, not a polling loop.
- GameRoomDO named by match ID owns seats, immutable question snapshots, rules version, answers, sequence, deadline and result outbox. Fetch approved D1 question snapshots before opening the match; no D1 dependency on each answer. Use `ctx.acceptWebSocket`, serialized attachments for authenticated seat/session metadata, and `webSocketMessage`/`webSocketClose` handlers. Rehydrate state from SQLite after eviction; never rely on constructor memory or setInterval. Validate origin, short-lived scoped admission token and membership; cap frame at 8 KiB.
- One alarm per object: persist earliest due event (ready timeout, reveal, bot response, outbox retry). On wake process due events in deterministic order and schedule next. Alarm delivery may be late or repeated; validate answer against persisted deadline regardless of alarm arrival. If downtime skips a fair round, void under explicit policy rather than silently extending it. Bot and human answer paths use the same reducer.
- Atomic answer transaction: unique `(question_seq, seat)` and client message ID, append state/sequence, commit before ack. Replayed ID with different payload rejected. Resume sends authoritative snapshot, no reliance on replay buffer. Persist terminal result and outbox together; Queue send may duplicate; retain until D1 consumer receipt is verified. Alarm retries with bounded backoff; alert on stale pending outbox. Never delete an unconfirmed result. After receipt and retention window, remove room data.
- Queue fallback remains opt-in and labeled at 8 seconds. Human offer and bot acceptance compete on same ticket generation; no double assignment. Private room starts through same admission authority so one player cannot enter simultaneous public/private matches. No per-city/rank sharding until measured bottleneck.
- Tests: forced eviction between every transition, alarm duplication/lateness, send-success/ack-loss, cancellation during room initialization, two simultaneous answers, network disconnect during reveal, reconnect to different Worker ingress, stale tokens and 8 KiB frame limit. Verify invariants against durable storage, not logs alone.


## Local verification (2026-12-26)
- `pnpm test:realtime`: 100 completed human rooms, 200 simultaneous player seats (202 open client sockets at peak including replacement handshakes), 2,000 acknowledged answers; duplicate/conflicting submissions, heartbeat, half-open socket replacement without explicit takeover, cancel/ready race, mirrored scores and one matching D1 history row per participant verified.
- Wave-based local measurement: p95 time to human offer 562 ms, p95 answer acknowledgement round-trip 45 ms. The latter includes localhost transport and is not isolated server processing time.
- Actor tests exercise stale reservation cancellation, fallback/claim races, initialization acknowledgement loss, D1/Queue outages, duplicate delivery attempts and conflicting result receipts using injected failures and a reconstructed actor.
- Staging verification of actual eviction, hibernation billing, mobile RTT, sustained soak and the larger burst target remains open.
