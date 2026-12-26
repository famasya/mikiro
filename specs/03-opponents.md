# SPEC 03 | Synthetic opponents & liquidity
Version: 0.3 • Status: Proposed • Related: F03, F04, F10, F11

## Why
Bots solve availability, not demand. Avoid dependency on fake activity, enforce explicit opponent provenance, and measure if users willingly return.

## Alternatives
| Approach | Pros | Risk | Decision |
|---|---|---|---|
| Rule-based probabilistic bot | Cheap, deterministic, tuneable | Can feel repetitive | P0 |
| LLM plays live | Rich behavior | Latency/cost, unnecessary uncertainty | Reject |
| Historical human replay | Authentic response distributions | Consent, exact question alignment, sparse data | P1 |
| Scheduled human hosts/ambassadors | Genuine opponents | Coordination overhead | Launch ops |
| Fully fake human identities | Superficial activity | Misleading and breaks trust | Reject |

## Bot algorithm
Configuration includes archetype ID, human-readable label such as "Bot: Generalis", category skill vector, response-time distribution and occasional timeout probability. Bot is not a real person's profile. Generate on match seed (server-only random seed), record resolved answers for audit/restart.
For each item with prior difficulty b, discrimination a (>=0), bot skill theta(category):
p_correct = clamp(0.25 + 0.75 × sigmoid(a × (theta − b)), 0.25, 0.98).
This is illustrative 3-parameter IRT-like behavior with a guessing floor, not calibrated IRT. Draw timeout separately. If correct, choose correct option; otherwise choose plausible distractor, optionally weighted by observed human wrong-choice frequency.
Sample positive response time from capped distribution conditioned on difficulty and archetype; allow timeout. Schedule against real server deadlines, use same score computation. Never adapt mid-match to intentionally manipulate wins or purchases.

Example priors: novice theta=-1, regular theta=0, expert theta=+1; category modifiers ±0.5. Tune from human performance and satisfaction rather than force predetermined outcomes.
User can select practice difficulty; public fallback uses a broad initial prior. Include variety in bot names, visual styles and skill profile, not fabricated biographies, avatars of real people or social graph.

## Replay (ghost) implementation P1
Record a consenting player's completed match on immutable question versions and option IDs with response elapsed times. Store replay ID, category mix, eligible version, pseudonymous participant, score and consent state. Prefer anonymized identity (e.g., "Rekaman pemain • level reguler").
When pairing with a replay, select the exact sequence/options from an eligible recorded match. Exclude retired items, player repeats, revoked consent, stale/invalid scores and the current user's own run. Do not reconstruct answers on a different set. Replay answers at recorded relative times, with visible label before selection. Not a live human. Delete or de-identify as appropriate on consent withdrawal and stop future use.
Cold start: use bots before replay pool exists; don't fabricate recorded matches. Avoid replay use in rated human competition.

## Ratings and social integrity
- Human vs human competitive ratings only, when F11 launches. Provisional ratings, separate practice score; no bot or replay accounts in human rankings.
- Never fake active user/online counts, activity feeds, win rates, leaderboard memberships, or claim asynchronous users are online.
- Community human-match incentives only when both participants are verified as genuine distinct accounts; avoid incentivizing collusion.
- Match record stores opponent_type = human | bot | replay for each seat; analytics excludes synthetic opponent actions from acquisition/retention.

## Transition strategy
Prefer human instantly; when sparse keep one queue, offer bot after 8s, promote event windows. Later optionally offer consented replay before bot. Do not mechanically target arbitrary bot percentages: expand matchmaking only when humans reliably pair.
Observe human offer rate, acceptance, completion, median/p95 wait, bot acceptance, bot repeat rate and replay availability. Track player complaints.

## Acceptance
1. Bot marked before, during and after match, including shared scorecard.
2. With fixed seed and exact question versions, bot actions reproduce on replay.
3. Across large simulations, observed accuracy follows expected skill/difficulty and responses remain in valid window.
4. Bot cannot leak unseen answer/reveal, affect competitive ranking, count toward humans or override a human already reserved.
5. Replay respects consent, question identity/version, exact elapsed answer data and retirement policy.

## v0.2 market-specific synthetic skill
Bot profiles carry category skill priors and optional market offsets; select difficulty estimates for the match market and served variant, falling back to global/category prior when sparse. Sample response time using localized reading burden. Never infer skill from nationality, and do not present bot personas as real local people. Alpha uses ID priors only. Synthetic outcomes are excluded from human difficulty and retention calibration.
Ghost replay remains P1: require consent, same semantic item revisions, equivalent approved variants and compatible deadlines. Replay original semantic option IDs and timing; if variant timing equivalence is not verified, restrict replay to original locale/version. Quarantined items invalidate new replay offers. Test identical scoring across locale variants, sparse prior fallback, disclosure and opt-out.

## v0.3 synthetic runtime
Pure TypeScript seeded PRNG and market-calibrated policy generate planned response time and option; persist seed and policy version in room SQLite. Schedule next synthetic action using the room alarm, not a sleeping Worker or LLM call. Replay remains P1; consented versioned replay objects in private R2, metadata and revocation in D1. Verify eligibility and consent before room initialization; do not fetch replay on every answer. Bot and replay outcomes never enter human difficulty calibration or human-only ratings.
