# SPEC 05 | Initial traction and launch experiments
Version: 0.3 • Status: Proposed • Product, GTM and operations

## Strategy
Cold start has two independent problems: user acquisition and concurrent human liquidity. Bots cover empty periods; they do not generate demand. Aim first for clustered audiences who know one another, not installs scattered across the country. Market the game as social competition, not education or AI.

## Funnel
Discover a question (short video, WhatsApp, search) -> tap link -> sample -> guest live duel -> result -> share challenge or invite -> new activated player -> return/rematch. Each share contains verified opponent type and score, and one clear invitation. Private rooms convert existing relationships into simultaneous human matches. Asynchronous score challenges bridge time gaps rather than falsely claiming live play.

## Channels and test plan
| Experiment | Execution | Success hypothesis | Time/budget cap |
|---|---|---|---|
| E1 Community seeding | Recruit 10 adult alumni/tech/friends groups, use opt-in admin permission, group-specific QR/link and leaderboard | >=30% of genuinely reached members activate (measure denominator); >=20% share | 1 week, organic |
| E2 Playable trivia | Publish 10 mobile-first quiz clips/posts in Indonesian with direct links/UTMs; answer reveal + invitation | >=10% landing-to-first-match activation, compare topics | 2 weeks, organic |
| E3 Scheduled live events | Host 2 weekly evening windows, send opt-in reminders; real ambassadors online | >=50% human-human public matches in window; p95 waits <=8s to offer | 2 weeks, optional Rp500k prizes total per event, until measured |
| E4 Friend referral | One-tap private-room invite vs result score challenge, randomized CTA if sufficient traffic | New activated referral/player >=0.5 within 7 days | 2 weeks, no cash referral |
| E5 Limited promotion | Local Instagram/community account promote best content only after E1-4 | Measure cost per activated human and retained human vs organic | Rp200k initial cap |

Thresholds are assumptions; compare channel cohorts, not impressions only. Use small cohorts as qualitative learning, avoid claiming statistical significance without sample size/power. No scraping/spamming contacts. Ambassadors identify themselves and are not paid to fake activity. Cash prizes optional, free-to-enter, no wagering, transparent eligibility and local legal review before activation. Avoid minors in initial competitions.

## 30-day playbook (public beta, after alpha)
Days 1–7: 30-50 engaged alpha users migrate by invitation. Interview 10 players and 5 organizers. Publish 10 sample questions and test CTA. Invite 5-10 community leads; provide poster/link, setup guide, schedule.
Days 8–14: launch group rooms/private leaderboard and one fixed live matchmaking window, e.g., Saturday 20:00 WIB. Founder and consenting ambassadors seed real duels. Review bot vs human outcomes and queue abandonment.
Days 15–21: repeat most promising community and content channels, run second tournament; allow opt-in reminders. Test "rematch" and sharing, not just acquisition incentives.
Days 22–30: remove prizes in one comparable event; measure repeat play and referral. Expand windows only if human pair rate is stable. Report weekly funnel, retention and cost. Retire channels that bring clicks but not activated/returning players.

## Illustrative acquisition math
20 groups × 50 reachable members × 30% activation = 300 activated players (before dedup). If each player invites 3 distinct people and 25% activate, K=0.75.
Across four referral generations after seeds: 300×(1+0.75+0.75²+0.75³+0.75⁴)=~915 total, upper-bound-like scenario assuming no overlap, constant rate, attribution within horizon. Real conversion and overlap reduce growth. At Rp700k promotion+prizes and 300 unique activated players, illustrative CPA ~Rp2,333; measure retained CPA too.
An alternative: 300 simultaneous event attendees create more potential match liquidity than equal DAU spread across a day. Event attendance and good queue coordination must still be tested.

## Retention loops
- Result explanation: learn something surprising, choose rematch.
- Daily quiz: shared challenge and streak; no punishing streak pressure.
- Community weekly leaderboard: only genuine eligible human participation; rank average of best N verified distinct participants or use equal team size; publish tie-break and minimum N; private opt-in.
- Timely themed quizzes (Indonesian culture, science, sports); publish evergreen SEO pages with original questions.
- Optional notifications only after user opts in. Respect time zone and quiet periods.

## Decision rules
- Low landing->play: fix positioning, loading, onboarding before advertising.
- High queue exits: improve offer and events; do not hide bot identities.
- High first-match completion, low D7: improve fun, novelty, rematch and question quality, not more ad spend.
- High retention, low referrals: test share artifacts and private lobby friction.
- Healthy referral and human matching, quality stable: expand communities and time windows.
- If acquisition works only with rewards, pause paid promotions and validate non-incentivized cohorts.

## Launch assets (original)
Sample copy: "Katanya pintar? Adu pengetahuan dalam 2 menit. Tantang temanmu."
Result card: score, win/draw/loss, opponent-type label (human/bot/replay), invite URL and distinct brand.
Organizer kit: opt-in event invitation, unique group link, event hours, rules, QR, final standings and report form.

## v0.2 Indonesia-first distribution
Use Bahasa Indonesia creative, WhatsApp links, alumni/workplace communities and WIB event windows; test nostalgia without implying affiliation with Duel Otak. Universal facts plus local cultural hooks support playable content. No global paid acquisition or parallel launch. Track landing-to-activation, cost per activated human, D7 and human-match rate by campaign and market. Use opt-in market interest/waitlist, not fake online counts. Reuse universal content for one adjacent-market pilot only after PRD section 9 gates; recruit two local community partners, native reviewer, test 500 eligible items, local schedule and support. Separate pilot budget/cohorts, cap spend, stop if retention or fairness deteriorates. Malaysia is a hypothesis; compare organic interest, partner access, language adaptation and liquidity before choosing. Do not launch additional queues just because a translation is ready.

## v0.3 delivery and acquisition
Serve public trivia landing pages and share previews from Workers/static assets; cache only public content, never live question keys or session responses. Invite links resolve through Hono with opaque IDs. Use one ID queue during community events; no per-community public queue, private rooms only. Test event bursts before campaigns. Turnstile/rate limiting on suspicious guest creation and reports, not mandatory friction before every duel. Pause acquisition if match SLO or recovery gates fail; do not use fake online counters. Track actual infrastructure spend per activated and retained human, separately from prizes and inference.
