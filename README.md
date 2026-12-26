# Mikiro | Real-time trivia game
Version: 0.3 • 26 December 2026 • Draft for validation

[Local setup, authentication, tests and release limits](docs/local.md)

Mikiro. An original Indonesian social trivia game inspired by the genre, not a replica of Duel Otak. All content and UI must be original or properly licensed.

## Read in order
1. [PRD](PRD-trivia-game.md): product goals, scope, launch gates.
2. [Gameplay](specs/01-gameplay.md): experience and rules.
3. [Realtime & matchmaking](specs/02-realtime-matchmaking.md): authoritative match protocol, queues, lifecycle.
4. [Synthetic opponents](specs/03-opponents.md): bot and replay design, trust.
5. [Question Factory](specs/04-question-factory.md): grounded generation, validation, curation, difficulty.
6. [Growth & launch](specs/05-growth-launch.md): acquisition, community events, experiments.
7. [Analytics](specs/06-analytics.md): event contracts and measurement.
8. [Architecture & delivery](specs/07-architecture-delivery.md): stack, milestones, testing, operations.

## Decision status
Requirements are proposed for founder approval. Numeric goals, budgets, game timing and technical choices are experimental defaults, not verified market benchmarks. The PRD defines the product; specialist specs define implementation details. Resolve conflicts in favor of the PRD's outcome and trust requirements, then update the affected spec.

## v0.2 change log
Indonesia-first distribution, global-ready contracts. All seven specs revised. Alpha remains id-ID only, one deployment region, one public queue, 2,000 reviewed items. English content, cross-language public pairing and additional infrastructure are gated, not MVP deliverables. PRD and specialist specs share these constraints. See PRD section 9 for expansion gates.

## v0.3 change log
Cloudflare-native deployment replaces the Node/PostgreSQL baseline. Product scope and Indonesia-first expansion gates remain unchanged. SPEC 07 is the infrastructure authority, including ADRs, limits, cost and release gates. No cloud resources have been provisioned. Pricing snapshot: 2026-12-26; refresh before deployment.
