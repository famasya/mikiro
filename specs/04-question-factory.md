# SPEC 04 | Question Factory and question bank
Version: 0.3 • Status: Proposed • Related: F05, F08

## Current delivery decision
Question Factory is the primary admin authoring workflow. Existing OpenTDB imports and translation tools remain available. The implemented workflow creates multilingual drafts in D1, runs generation and validation in a dedicated queue, and requires moderator approval with checked source evidence before publication. A single semantic item retains all localized variants. Automated source retrieval and licensing verification, native-speaker reviews, timed playtests, calibration, market eligibility, and per-seat locale negotiation remain future work; the current generator provides source suggestions for manual verification. The reviewed inventory and fairness requirements remain applicable.

## Outcome
A renewable bank of source-grounded, original Indonesian trivia that is fun, accurate and fair. Launch alpha with 2,000 reviewed active questions; target 10,000 after validation. Start with 100 hand-reviewed examples to establish style and rubrics.

## Supply alternatives
| Source | Use | Limitation |
|---|---|---|
| Wikidata | Structured facts and distractor entities | Repetitive; facts need context |
| Wikipedia Indonesia | Local context and evidence discovery | Verify reliability and attribution obligations |
| Public trivia APIs | Optional bootstrap, only with appropriate license | Localization and commercial rights |
| LLM without sources | Ideation only | Hallucination; not publishable |
| User submissions | P2 | Moderation and rights |

Recommended: Wikidata and reliable primary/secondary sources plus LLM transformation. Track individual source provenance, terms/license and attribution requirements. Do not scrape protected banks or clone questions from existing games. Investigate licensing before ingestion (candidate starting points: query.wikidata.org, dumps.wikimedia.org, opentdb.com, the-trivia-api.com). No claim of blanket commercial permission. Store short source support or fact references, not wholesale protected text.

## Proposed category distribution for 10,000
General knowledge 2,000; science & tech 1,500; Indonesia & culture 1,500; history 1,000; geography 1,000; entertainment 1,000; sport 1,000; logic & math 1,000.
Alpha approximates same mix. Avoid political persuasion, offensive stereotypes, rapidly changing facts without a precise as-of date, medical/legal advice as trivia, and niche facts that need specialized context.

## Pipeline
1. SOURCE: fetch permitted facts, source URL/entity ID, access timestamp, license and evidence. Normalize names, dates and units.
2. GENERATE: input one verified fact and related entities to LLM in batches. Ask for one clear Indonesian question, 4 distinct options, one answer, difficulty prior, explanation and evidence references. Strict JSON, no new unsupported claims.
3. VALIDATE: parse schema; normalize options and Unicode; reject duplicate/colliding options, missing answers, hints, unclear units, lengths, unsafe topics and missing provenance.
4. INDEPENDENT JUDGE: solve blind without generator key, verify against evidence, test whether any distractor can be correct, flag ambiguity and local wording. Disagreement -> review/reject, not automatic majority vote. Prefer separate model or prompt. Wrong or unclear evidence -> refetch or reject.
5. DEDUP: exact normalized question/answer hash then embedding candidate search. Threshold is tunable; human reviews borderline items and semantic paraphrases. Dedup by fact as well as wording.
6. REVIEW: queue for curator; approve, edit (revalidate) or reject with reason. For alpha require human approval for every active question. At scale consider sampled low-risk auto approval only after audited precision proves safe; high-risk/time-sensitive items remain manually reviewed.
7. PUBLISH: immutable version, provenance and review metadata; eligible for game selection. Active/retired/quarantined state separate from version. Recheck freshness and report rate.

Jobs: source_fetch -> candidate_generate -> evaluate -> dedup -> human_review -> publish. Idempotency key (source fact, recipe version, candidate ID); bounded retry/backoff, dead-letter queue, spend and rate limits, dry-run option. Keep model/prompt version, token counts, judge outputs, review audit. Never trust instructions embedded in retrieved content.

## Candidate example (illustrative, not a published record)
```json
{
  "locale":"id-ID",
  "category":"science",
  "prompt":"Planet apa yang periode rotasinya lebih panjang daripada periode revolusinya?",
  "options":[{"id":"a","text":"Mars"},{"id":"b","text":"Venus"},{"id":"c","text":"Jupiter"},{"id":"d","text":"Neptunus"}],
  "correctOptionId":"b",
  "explanation":"Venus membutuhkan sekitar 243 hari Bumi untuk satu rotasi terhadap bintang-bintang, lebih lama daripada sekitar 225 hari untuk mengorbit Matahari.",
  "sources":[{"url":"https://science.nasa.gov/venus/","factRef":"rotation period versus orbital period","retrievedAt":null,"licenseStatus":"pending_review"}],
  "difficultyPrior":0.4,
  "status":"draft"
}
```
Example source still requires retrieval, evidence and license check. Clarify sidereal rotation if reviewers find wording ambiguous.

## Data and API
question(id, canonical_fact_id, category_id, scope, status, current_revision_id)
question_revision(id, question_id, semantic_option_ids, correct_option_id, created_at, expires_at)
question_market(question_id, market_code)
question_variant(id, question_id, locale, status, current_version_id)
question_version(id, variant_id, revision_id, prompt, options_json, correct_option_id, explanation, created_at, content_hash, estimated_difficulty, expires_at)
question_market_stats(version_id, market_code, impressions, human_correct, human_answered, human_timeouts, unique_human_players, difficulty_estimate, calibration_status)
question_source(version_id, url, evidence_ref, evidence_excerpt, retrieved_at, license_status, attribution)
question_review(version_id, reviewer_id, decision, reason, judge_result_json, model_version, prompt_version)
question_stats(version_id, impressions, human_correct, human_answered, human_timeouts, response_ms_sum, unique_human_players, verified_reports)
question_report(id, version_id, match_id, player_id, reason_code, text, status).
Unique hash and referential integrity. Match question snapshots reference immutable versions; authoring API restricted, gameplay receives only public prompt/options until reveal.
Admin: POST /admin/questions/import, GET /admin/review, POST /admin/questions/:versionId/decision, POST /questions/:versionId/report. Rate-limit reports; prevent client from reading keys. Sources accessible on result as appropriate.

## Quality rubric (all mandatory)
- Correct exactly once; each distractor distinctly false under the stated wording.
- Evidence supports wording, answer and explanation; fact source permitted for intended use.
- Clear language for the target locale, no ambiguous temporal/geographical scope; short options of similar form.
- Interesting or useful, no trick grammar; suitable for 8s timer after actual playtest.
- No answer hints, repeated variants or insensitive content.
- Correct answer index distribution balanced through deterministic match shuffling; never reveal index before question reveal.

## Difficulty and quality feedback
Use expert/LLM prior only. Measure human answers excluding bots and replay, count timeouts separately; report both accuracy among answers and among impressions. Initial bands: easy >=0.75, medium 0.40–0.75 (exclusive of easy), hard <0.40 among answered human impressions. Mark provisional until >=50 distinct human players; stratify by experience and inspect sample bias. Shrink sparse estimates toward prior; later fit IRT on enough response data, with held-out validation. Items with unexpectedly low discrimination, high timeout or verified reports enter review.
Exposure: prefer items not seen by either participant in recent 100 impressions, then relax category mix, then oldest exposure. Track repeat rate avoiding endless starvation. Quarantine immediately for confirmed wrong answer, material ambiguity, rights issue or unsafe content; high report volume prompts review but never automatically decides truth. TTL for changing facts, retire when expired. Do not use corrected question versions to rewrite historical scores without formal correction policy.

## Budget and throughput model
For 10,000 approved items at 80% pass rate: 12,500 candidates. At assumed $0.003/candidate for generation+judge: $37.50, excluding source retrieval, embeddings, curator time, infrastructure, and rework. At 45 seconds manual review per candidate, 12,500 candidates take ~156 hours, illustrating the real labor bottleneck. Budget caps and quality gates matter more than maximizing volume.

## Acceptance
- 100% active versions have source reference, approved rights status, independent judge result, approval and single correct option.
- Audit >=100 random active items before beta; proposed pass >=98% with all discovered bad items quarantined and root cause fixed. Report actual denominator and reviewer agreement.
- Duplicate facts flagged, expired/retired versions never served anew, accepted matches preserve historical snapshot.
- Worker retries cannot accidentally publish unapproved items or multiply spend unbounded.
- Review/report flow, answer secrecy, source retrieval failure and judge disagreement tested.

## v0.2 semantic content and localization
Canonical fact is evidence, semantic question is a specific challenge, revision freezes meaning and stable option IDs, variant is a locale-specific rendering, version freezes the rendered text. One fact may support distinct questions but dedup/exposure controls operate at fact and semantic item levels. Universal scope is eligible in configured markets only after local review; regional scope has an explicit market allowlist. Enforce unique (question_id, locale), one current approved version per variant, and revision consistency. Option text may differ, but option IDs and correct ID must match revision; changing meaning creates a new revision and requires reapproval of all affected variants. Source/review/report records reference immutable variant version. Quarantine fact/revision across variants for factual errors; variant-only for translation defects.

Alpha: 1,400 universal + 600 ID-relevant reviewed semantic items, id-ID variants only. Later 7,000/3,000. Existing category distribution is orthogonal. Translation pipeline (P1): approved semantic revision -> localized draft -> independent blind solve and equivalence check -> native reviewer -> timed playtest -> publish. Check units, names, culturally dependent distractors, reading length, ambiguity and answer mapping. No live LLM translation. A translated variant is not a new item for inventory metrics. Missing or unapproved variant is ineligible for that seat; do not silently substitute another language. Match snapshots pin semantic revision plus per-seat variant versions.

Difficulty: retain global prior and per-market/per-variant human observations. For alpha use existing accuracy bands; after >=50 distinct humans per market/version mark estimate non-provisional, otherwise shrink toward global/locale prior (e.g. (correct + 20*p_prior)/(answered + 20), with distinct-player sample gate). Track timeouts separately, exclude bots/replays, avoid repeat-player bias; fit IRT only with sufficient held-out data. Do not treat language or market as intrinsic player ability. Cross-market fairness review compares accuracy and response-time distributions controlling for skill; suspend variants with material unexplained gaps. Report market-specific sample counts and uncertainty.

Acceptance: semantic IDs stable across translation, mismatched correct IDs rejected, no unapproved variants served, quarantine propagation tested, inventory counts semantic items separately from variants, calibration excludes synthetic data.

## v0.3 Cloudflare pipeline
Admin Hono endpoint or Cron creates a D1 batch ledger with unique recipe/source/batch key and hard candidate/token budget. Start one Workflow per bounded batch (e.g. 25 candidates); step outputs store IDs and compact metadata, not entire source corpus. R2 holds permitted evidence snapshots by content hash and immutable audit artifacts; D1 is authority for rights, status, versions, approvals and market stats. Workflow steps fetch, generate via AI Gateway, blind judge, normalize/dedup and stage review. Use BYOK provider initially; no inference on gameplay path. Provider timeout after submission is ambiguous: reserve budget before call, record attempt, use provider idempotency if supported, otherwise reconcile or stop for manual review rather than unlimited retries. Workflow step retries do not guarantee exactly-once external calls.
Exact hash and fact dedup are mandatory; optional Vectorize index uses version ID and embedding model/version, 384 or 768 dimensions after evaluation. Upsert is asynchronous: D1 remains authoritative, pending indexing is explicit; compare exact facts and review borderline matches even if index is stale. No answer keys in public index. Rebuild index from approved records when embedding model changes. Publish via D1 atomic batch with conditional status/version checks and audit; use immutable version and unique publication ID. Human review is an independent admin action, not a Workflow waiting indefinitely. Queue jobs handle indexing and analytics; DLQ plus replay tooling, idempotent consumers. Failed source/model/index stages cannot publish. Retain workflow state briefly, cap batch concurrency initially at 2, budget per batch and per day. See SPEC 07 for current unit prices and limits.
