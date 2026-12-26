# SPEC 01 | Gameplay & UX
Version: 0.3 • Status: Proposed • Related: F01, F02, F06, F07, F09

## Product rules
- Live 1v1 matches, 10 multiple-choice questions, 4 options, shared sequence and option order, 8 seconds per question, 2-second reveal. Approximate duration 100 seconds plus lobby/result.
- Each correct answer earns 100 points plus a speed bonus from 0 to 50. Wrong/timeout = 0. Server-received time is authoritative: bonus = floor(50 × max(0, 1 − elapsed_ms/8000)). Total 0–1500.
- Same match delivery schedule for both. No answer reveal until both have answered or deadline expires; use the fixed 2-second reveal window and next-question schedule. The first accepted answer locks the choice immediately; the speed bonus uses its server receipt time.
- Higher score wins; if tied, draw. No random tie-break. Match outcome is separate from human competitive rating.
- General mixed-category queue only for initial launch. Suggested per-match mix 4 easy / 4 medium / 2 hard; gracefully relax mix if eligible pool is low. Prefer unfamiliar questions for both players and immutable snapshots.
- Private rooms allow invite links and ready status. Public queue offers computer opponents only with clear disclosure and consent. Practice can start immediately.

## Screens and interaction
| Screen | Required information/actions |
|---|---|
| Landing/sample | Original trivia sample, Play now, challenge link |
| Lobby | Display name, play, invite friend, short rules, accessible settings |
| Queue | Actual search state, cancel, clear bot fallback option |
| Match | Both identities/labels, progress, timer, question + options; no premature correct answer |
| Reveal | Correct option, both answer correctness, points, short explanation |
| Result | Winner/draw, score, breakdown, report question, rematch, share, play again |
| Private lobby | Expiring link, host/guest ready, reconnect/leave |
| History (P1) | Real matches separated from bot/replay, optional account |

Use responsive cards and original visual style, legible localized text (id-ID at launch), keyboard navigation, reduced-motion support, non-color correctness signals, tap targets >=44px. No artificial urgency outside match timers.

## Edge cases
- Tab backgrounded/reconnect: fetch snapshot, show remaining server time; never pause shared match.
- Disconnect: continue on server; missed answers count zero. If no connection until end, mark abandoned; no fabricated responses.
- If both abandon, void match; server outage or fairness-invalid question can void score and rating. Show reason.
- A rematch requires both humans to accept within 30s; otherwise return to queue. Bot rematch starts via explicit practice action.
- Expired invite: show restart/create room or score challenge, not a silent error.
- If an item is reported during match, finish without exposing report data; serious validated errors quarantine future selection and review affected rated games.

## Acceptance tests
1. Guest can open link and play without signup.
2. Both clients receive identical question/version/order, answer cutoff, and final score.
3. Correct option is absent from client payload before reveal.
4. Timeouts and duplicate/late submissions cannot award score.
5. Loss, win, draw, invalid match and disconnect each have sensible UI.
6. Share payload does not falsely claim human competition; report action references question version.
7. One-tap rematch and friend invitations work on mobile.

## v0.2 localization and fair play
Use translation keys for UI and error codes; Intl formatting for numbers/dates; UTC server deadlines with localized display. Alpha supports id-ID only. Match start pins semantic item revision and approved variant version per seat. Option IDs identify meaning, not translated text or array position; use deterministic option order. Both seats receive equivalent prompt, distractors, explanation and timing. Reject cross-language pairing if no approved shared pool; never silently translate or switch language mid-match. P1 invite pilot tests equivalent variants with native reviewers and timed playtests. If reading burden differs materially, revise or exclude item rather than granting hidden timing advantages.
Acceptance: locale switch outside match preserves history; unsupported locale resolves to supported UI with explicit notice; match locale immutable; identical semantic answers score identically; long strings and Unicode render without clipping.

## v0.3 runtime contract
Game core is a deterministic TypeScript reducer taking explicit server timestamps, seed, rules version and commands; it must not import Cloudflare bindings, fetch, timers or ambient randomness. GameRoomDO owns persistence and WebSocket transport. Render countdown locally from server deadline; no per-second server broadcasts. Answer acknowledgement only after durable commit; reconnect restores the pinned variant and score. No answer keys in static assets or pre-reveal messages. If state cannot be recovered, void without rating changes; disclose result persistence pending rather than inventing a score.
