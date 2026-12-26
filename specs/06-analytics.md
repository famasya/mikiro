# SPEC 06 | Measurement and instrumentation
Version: 0.3 • Status: Proposed • Related F08

## Definitions
User is a distinct human guest or account, merged when legitimately claimed; no bots/replays/test traffic. Never count pageviews as users. Guest dedup is approximate across devices until login. Activation = first completed valid game (human vs human, bot or replay). Keep activated_human_match segment separately.
DAU / WAU: distinct humans completing >=1 valid match in calendar day/week, Asia/Jakarta; D1/D7 retention = fraction of eligible activation-day cohort who complete >=1 match on exactly day +1/+7 in same timezone. Avoid incomplete cohorts. North star WAU; show first time vs returning and opponent mix.

## Event catalog
Common fields: event_id, schema_version, event_time_utc, server_received_at, anonymous_player_id, account_id nullable, session_id, match_id nullable, source/medium/campaign/invite_id nullable, platform, app_version, is_test. Server emits authoritative lifecycle events. Client discovery/share actions have separate provenance.

| Event | Emitter | Key fields |
|---|---|---|
| landing_view | Client | landing_id, referrer channel (sanitized) |
| sample_answered | Client | question_version_id, answer correctness |
| guest_created/account_claimed | Server | stable actor/merge ID |
| queue_joined | Server | ticket_id, requested mode |
| queue_offer | Server | type human/bot/replay, wait_ms |
| queue_left | Server | reason, wait_ms |
| match_started | Server | participant types, mode, question_set_id |
| answer_accepted | Server | player_type, question_version, correctness, elapsed_ms |
| question_timeout | Server | player_type, question_version |
| match_ended | Server | status, score(s), outcome, opponent types, duration |
| rematch_requested | Server | previous_match_id |
| share_initiated | Client | type, placement, invite_id |
| invite_opened | Server | invite_id, source player pseudonym |
| referral_activated | Server | invite_id, referrer_id, referred_id |
| report_submitted/reviewed | Server | version_id, reason, decision |
| event_joined | Server | event_id, group_id, timeslot |

Use idempotency event IDs, unique event per state transition, server event log for correctness, no raw answers or sensitive identifiers in marketing trackers; answer telemetry restricted to gameplay/statistics purpose. No fake share success: OS share initiation != message delivered. Respect privacy preferences; document retention and deletion, restrict exports. Avoid fingerprinting or collecting contact lists.

## Metric calculations
| Metric | Formula |
|---|---|
| Landing activation | distinct first-time visitors who activate in 24h / eligible first-time visitors |
| First match completion | activated from first started match / humans starting first match; record retry activation separately |
| Queue time | offer timestamp − join timestamp (report p50/p95 by actual opponent type); no-offer rate separately |
| Human pairing rate | completed valid public human-human matches / all completed valid public matches; count matches once |
| Bot acceptance | accepted labeled bot offers / bot offers |
| Share rate | activated humans with >=1 share initiation within seven days / eligible activated cohort |
| Viral coefficient | distinct attributed newly activated humans / distinct eligible activated referrers in 7-day cohort |
| CPA | attributable spend / distinct new activated humans |
| Retained CPA | attributable spend / distinct new activated humans who are D7 retained |
| Question report rate | reports per 1,000 human impressions, separately confirmed errors |
| Uptime/fairness | invalid match rate, reconnect success, double-score count |

Attribution: first valid invite opened within 7 days before first activation (configurable; exclude self and same-account claims), count each referred player once. Maintain referral attribution independently of marketing UTMs, document precedence and report unknown. Merely clicking an invite is not acquisition.

## Dashboard
1 Acquisition funnel by community/campaign; cost and activated users.
2 Retention cohorts segmented by first match type and channel (observational, not causal).
3 Liquidity heatmap per 15-minute WIB interval, real concurrent humans, queue abandonment and match type.
4 Question factory throughput, pass rate, reviewer time, expiry, content flags.
5 Reliability and fairness: latency, answer rejection breakdown, disconnect/reconnect rate, void and duplicate outcomes.

Daily during launch: inspect failures and reports. Weekly: founder reads experiment outcome with cohort counts. Track implementation/metric consistency tests.

## Acceptance
- Synthetic seats excluded from DAU and referrals, matches deduped, cancellations/no-offer visible.
- Cohort queries correctly handle day boundaries, missing denominator, dedup/merges, bots/test traffic and incomplete windows.
- Invite attribution cannot be doubled by retry, self-referral or account merge.
- Events reconciled with match/answer DB records in test fixtures.

## v0.2 dimensions and expansion dashboard
Add schema_version, ui_locale, selected_market, deployment_region, event_time_utc to event envelope; match events add match_id, mode, resolved market policy, opponent type, seat locale, semantic item revision and variant version where applicable. Record queue preference and resolved pairing dimensions separately. Market is user-selected/configured, not inferred nationality. Do not collect precise location or raw IP for marketing. Use unknown for missing legacy dimensions; do not retroactively guess. Keep event IDs and dedup rules unchanged.

Dashboard: activation, D1/D7, referral, completion, p50/p95 playable offer and human wait, no-offer/abandonment, human-match share, RTT, disconnects, question accuracy/timeouts and reports by market/locale/variant; use actual denominators and suppress tiny public cohorts. Show WIB heatmap for ID and local timezone for pilots; cohort day boundaries fixed at activation market timezone, UTC source timestamps retained. Separate cross-market matches and synthetic opponents. Expansion gate dashboard implements PRD section 9 with mature cohorts, counts, uncertainty and explicit pass/fail/insufficient-data. Track semantic inventory vs variant inventory separately. Test legacy events, duplicate events, timezone boundaries and locale changes; no double-counting cross-market matches in global totals.

## v0.3 event delivery
Authoritative match events originate from room state, not client claims. Queue at-least-once delivery uses stable event IDs; D1 unique inbox and conditional aggregate updates in one atomic batch. For result-derived stats, use a unique result ledger and database triggers or equivalent guarded SQL so duplicate delivery cannot increment twice. Ack only after commit. Export older raw events to private R2 with manifest/checksum and deletion policy; D1 retains bounded aggregates. Optional Workers Analytics Engine for operational high-cardinality metrics, not source of truth for exact retention or ratings. Monitor Worker CPU, DO billed duration/requests, SQLite rows, D1 scanned/written rows, queue oldest age/DLQ, factory spend and p95 RTT by market. No raw tokens or answer keys in logs. Reconcile completed rooms vs D1 result ledger daily; alert on mismatch or outbox age >5 minutes (proposed).
