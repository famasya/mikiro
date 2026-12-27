# PRD: Real-time Social Trivia Game (Indonesia-first)

**Version:** 0.2 | **Status:** Proposed | **Owner:** Abid Famasya Abdillah | **Date:** 26 December 2026

## 1. Summary
Build an original, mobile-first Indonesian trivia game where two players compete in short, synchronous matches. Players can start even in an empty lobby using clearly identified computer opponents, while shareable quizzes, friend invitations and community competitions seed genuine multiplayer demand. An imported and reviewed OpenTDB bank provides initial content. Automated question generation may follow when content needs justify it.

## 2. Contacts
| Role | Owner | Responsibility |
|---|---|---|
| Founder / product / engineering | Abid | Validate assumptions, build, operate, prioritize |
| Content curator | Founder initially; reviewer TBD | Source and fact approval |
| Community ambassadors | TBD | Recruit and host initial cohorts |
| Test users | TBD | Playtest and provide feedback |

No external staffing or partnership is assumed.

## 3. Background
The discontinued Duel Otak provides a familiar genre reference. Nostalgia is a possible discovery hook, not evidence of demand or a license to copy the game. The product needs a distinct brand, UI, mechanics and original or licensed questions.

The key challenge is marketplace-like liquidity: more registered players does not automatically mean more simultaneous opponents. An empty lobby makes even an excellent game unusable. Bots solve availability, not acquisition. Acquisition must demonstrate real users willing to invite friends and return without incentives.

AI lowers the cost of producing candidate questions, but accuracy, unique answers, localization, rights and quality review remain essential.

## 4. Objective
**Objective:** Prove that short live trivia matches attract and retain Indonesian players while progressively replacing computer matches with real human matches.

| Key result | Proposed target | Measurement |
|---|---:|---|
| Unique activated human players | 1,000 within 30 days of public beta | At least one completed match; deduplicated players |
| First-match completion | >=80% | First completed / first started |
| Time to first playable match | p95 <=8 s | From queue join to offer; includes bot fallback |
| D1 / D7 retention | >=40% / >=20% | Human activation cohorts, fixed day definitions |
| Invite/share behavior | >=20% of activated players | At least one share action within seven days |
| Referral coefficient | >=0.5 initially | Attributed new activated humans per activated player, within 7 days |
| Human vs human matches | >=50% in promoted event windows | Completed public matches, excluding bots/replays/private |
| Verified question quality | >=98% on audited sample | One correct answer, evidence, ambiguity and localization checks |

Targets are hypotheses, not market benchmarks or guarantees. Test on at least 100 activated players before using early activation/retention percentages for decisions; report counts and uncertainty. North star: weekly human players completing at least one match, with human-match rate and repeat-player retention as guardrails.

## 5. Market segments
Beachhead: Indonesian adult smartphone users already in social groups (friends, alumni, university students, workplace communities) who enjoy casual competition and share links.

| Job | Why this segment | Acquisition surface |
|---|---|---|
| Prove my knowledge to friends | Social identity and existing relationships | Private rooms, group chats |
| Fill a five-minute break | Fast, accessible entertainment | Short quizzes, search, social content |
| Organize a fun group activity | Organizers already have reach | Community competition, events |

Start with adults and existing founder networks in Trenggalek/Surabaya, including alumni and tech communities. School/minor-focused distribution is deferred until age/privacy safeguards are reviewed. Indonesia-first distribution, id-ID launch language, mobile web, mixed network quality and low registration friction are core constraints.

## 6. Value propositions
- Start a fair duel in seconds, even when nobody else is online.
- Compete with friends live using a link, without installing an app.
- Discover surprising Indonesian and global facts through short explanations.
- Earn bragging rights and rematches, without artificial social proof.

Position as a social trivia game, not homework or an AI showcase. Hypothesis: group identity and immediate play are more compelling than generic app-install campaigns.

## 7. Solution
### 7.1 UX
Guest opens social quiz or landing page -> plays sample question -> taps Play -> human matchmaking -> clearly labeled computer option if queue is empty -> live match -> result and explanation -> rematch or share challenge -> optional account to retain history.

Friend flow: open invite link -> choose display name -> join private lobby -> ready -> live match. If host is unavailable, offer an asynchronous score challenge or invite notification; never imply they are online.

### 7.2 Key features
| ID | Priority | Feature | Acceptance (summary) |
|---|---|---|---|
| F01 | P0 | Guest onboarding | No account required for first match; stable guest identity |
| F02 | P0 | Live 1v1 | Same semantic items, approved equivalent variants and timing; server scores both; reconnect supported |
| F03 | P0 | Matchmaking | Humans first; explicit fallback to bot within 8 seconds |
| F04 | P0 | Bot opponents | Human-like skill variation; always labeled, never fake human/online counts |
| F05 | P0 | Question bank | 2,000 vetted questions for alpha; report flow and source-backed explanation |
| F06 | P0 | Invite & share | Deep links to private lobby or same challenge, attribution without mandatory login |
| F07 | P0 | Results & rematch | Final score, correct answers, explanations; rematch consent |
| F08 | P0 | Measurement & admin | Cohorts, queue metrics, match type, content quality, quarantine |
| F09 | P1 | Daily trivia and community events | Scheduled play windows, opt-in notifications, fair leaderboards |
| F10 | P1 | Ghost replay | Explicitly labeled historical opponent, same immutable question set |
| F11 | P1 | Rating and optional account | Human-only provisional ratings; claim guest data safely |
| F12 | P2 | Native apps, detailed categories, cosmetics, payments | Only after product-market signal |

Non-goals: cash stakes, fake user activity, public chat, cloned UI/assets, full skill-based matchmaking at low liquidity, automated publishing of unreviewed questions. No ads before core retention is understood.

### 7.3 Technology
Recommended: TanStack Start mobile-first PWA on Workers, Hono API, authoritative SQLite-backed Durable Objects with WebSocket Hibernation, D1 application records, Queues and Workflows for background processing. Candidate architectures and decision triggers in [architecture](specs/07-architecture-delivery.md). No LLM inference in gameplay. Keep early operations simple and deployable by a solo founder.

### 7.4 Assumptions to validate
| Assumption | Test | Failure response |
|---|---|---|
| An opponent label is acceptable | Compare bot offers to practice and observe repeat play | Improve bot experience; use clear fallback choices, not deception |
| Trivia is share-worthy | Link-attributed activation from 10 communities | Rewrite content/CTA; focus on high-performing group types |
| Real matches add value | Cohort analysis comparing repeat play by first opponent type; account for selection bias | Improve rules, schedule/seed humans, reconsider live-first |
| 2,000 items provide enough variety | Repeat exposure, reports, category balance | Expand vetted pool, reduce exposed repeats |
| Mobile web is sufficient | Completion and disconnect rates by platform | Fix network UX, consider native only if material |

## 8. Release plan
| Gate | Scope | Exit criteria |
|---|---|---|
| Prototype (1 week) | Original gameplay, 100 manually reviewed questions, bot match | 10-20 testers can complete and understand a duel |
| Private alpha (2-3 additional weeks) | Realtime, invites, question pipeline, instrumentation | 2,000 active reviewed items; 30-50 testers; zero open P0 fairness/security bugs |
| Public beta (next 30 days) | Content seeding, scheduled community events, lightweight leaderboards | Assess KRs, report cohort sizes; human-match coverage during events |
| Iterate | Ghosts, ratings, daily loops, more content | Expand only after retention and liquidity evidence |

Time estimates assume solo development with limited scope; not commitments. Prioritize functional, shareable core over polished features. Stop paid promotion if users do not return after incentives. Expand 10,000-question bank only when quality process is stable.

See linked specs for contracts, acceptance criteria and launch experiments.

## 9. Internationalization and expansion strategy (v0.2)
Build globally, distribute locally. Indonesia is the beachhead, not the permanent product boundary. Launch id-ID content and UI, market ID, one logical gameplay placement policy and one mixed public queue. Keep locale (language), market (content relevance), region (infrastructure), and timezone (display/scheduling) independent. No geolocation requirement or nationality inference. User-selected locale/market defaults to id-ID/ID at launch.

P0: stable semantic question IDs and versioned localized variants, market eligibility, explicit locale negotiation, locale-neutral scoring, locale-aware analytics, translation keys, UTC storage. P1: English UI and reviewed universal variants, invite-only cross-language pilot. P2: additional market packs, public cross-market matchmaking, multi-region deployment only if latency/capacity warrants it. No automatic translation during a match.

Content allocation target: 70% universal / 30% Indonesia-relevant across 2,000 alpha items (1,400/600), and 10,000 later (7,000/3,000). Category and scope are independent; these are planning targets, not quality overrides. Do not count translations as new semantic questions.

### Expansion gates (proposed, not industry benchmarks)
| Gate | Evidence required | Decision |
|---|---|---|
| Indonesia stable | At least 1,000 activated humans; four weekly cohorts with >=100 activated each, D7 >=20%, first-match completion >=80%, p95 playable offer <=8s, >=50% human matches in promoted windows; audited question quality >=98%; no unresolved P0 | Start one adjacent-market pilot |
| Market pilot ready | >=500 reviewed eligible items in target locale, including >=300 approved universal items; local reviewer, 2 community partners, rights/privacy review, localized onboarding and support | Invite-only pilot; retain ID queue |
| Pilot viable | >=200 activated humans, two mature weekly cohorts >=100 each, D7 >=20%, completion >=80%, p95 offer <=8s, event human-match share >=50%, no material fairness regression | Consider public rollout |
| Cross-market / infrastructure | Equivalent variant tests pass; observed latency and queue density support change; rollback tested | Enable via feature flag; split queues or deploy new region only when measured benefit exceeds fragmentation cost |

Evaluate mature cohorts, report counts and confidence intervals, separate incentive-driven acquisition, and keep pilot traffic isolated from core KPI denominators. Failure means iterate or stop expansion, not lower quality gates. Malaysia is a candidate, not a committed next market; validate demand before choosing. Brand remains TBD.

## 10. Cloudflare-native delivery (v0.3)
Use Workers Paid for public beta; no Redis, VPS or external SQL required initially. R2 stores permitted evidence and archives; Vectorize is optional until semantic deduplication is needed; AI Gateway routes offline model calls only. Keep pure TypeScript game rules independent of platform. One ID market queue, no multi-region deployment project; Cloudflare edge ingress is global but each match has one authority. Do not promise a specific physical location. Validate mobile RTT, actual duration billing, recovery and reviewer capacity before beta. Infrastructure budget proposal: $25/month alert for early beta excluding model inference and labor; pause new factory batches before impacting live games. See SPEC 07 for scenario model and gates.
