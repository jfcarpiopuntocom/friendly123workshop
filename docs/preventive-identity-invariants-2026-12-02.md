# PREV-ID-01 — Prevent repeated identity, money and projection failures

## Why this exists
JFC reports weeks of oscillation and inadequate preventive notes. A fix, a PR, or a green isolated test is not preventive learning. Register the family of failures, not only the particular symptom. This is a technical interpretation of the existing MDD / Methodology 2.0 and the user's complaint on 2 Dec 2026, not authorization to publish or change business policy.

## Evidence and state
- I033: `null` and the literal string `__unassigned__` collide in balancesByPayee, v951 payout-ledger blob 4d81fe67773cbb624f832349b6135faaf5d6c024. Lab 80819d906769172e6a92dfbc3d250dc37683802c; Workshop PR #141, CI 46814625257 (57/57, including 5000 generated/differential histories). Isolated candidate, not proof of release or historical customer impact.
- I028: one receipt credited twice when one person occupies two roles. PR #139 CI 46814388848; same-payee case fixed in candidate, mixed signs and overflow still uncertified.
- BEL-1130-02: stale payment modal creates/adopts wrong operation identity, PR #138 CI 46814436456, physical device evidence pending.
- PREV-ID-01-DASH-01: exact v951 src/dashboard/dashboard-main.js blob 1718a9030f76a23a9fa22b8270d9f6fedcb8e054, cmSaldos lines 1113–1130, groups by [month,rack,payee].join("|"). Synthetic month 2026-11, rack A|B + payee C (100 cents), rack A + payee B|C (200 cents) produce one 300-cent row assigned to first identity. JSON tuple candidate produces two rows of 100 and 200. Exact function exercised in V8; no evidence those IDs occur in customer's data, no full app proof. Candidate only guards tuple collision, not legacy name fallback.
- Other review leads, not yet confirmed defects: commission-history.js lines 68–119,149–150,192,250–294,335 use ID/name fallbacks; dashboard-main.js lines 1118,1171,1283,1322,1862,3184 and local aggregation use string joins, labels, or object-key maps. Review actual contracts and reachability before changing any. Do not blindly replace all || or joins.

## Preventive review matrix
| ID | Invariant / danger | Required counterexamples and oracle |
|---|---|---|
| ID-01 | Distinct typed identities never merge; absence is not an entity | null, undefined, empty, literal sentinels, numeric 0 versus "0" according to documented schema; explicit rejection or distinct partition, never silent alias |
| ID-02 | Composite key encoding is injective for valid tuples | delimiter inside each field, empty components, nested separators; compare against nested Map / tuple oracle |
| ID-03 | Identity is not presentation | same display name/different IDs, renamed person/same ID, absent ID/name equal to another ID; no money assigned using a label |
| ID-04 | Namespace is part of identity | same customer/product/opId in two licenses; account switch during await; no cross-tenant read/write, stale callback fails closed |
| ID-05 | Role is not beneficiary, beneficiary is not obligation | same payee two roles, distinct payees, legacy unassigned, same source ID across kinds; sum cents once per obligation identity; role labels unchanged |
| ID-06 | ID maps cannot collide with object prototypes | __proto__, constructor, toString, null-prototype/Map as appropriate; no accidental inherited keys |
| ID-07 | Unicode/whitespace/case policy must be explicit | NFC/NFD, accents, case, spaces, NUL, punctuation; preserve opaque ID bytes unless documented canonicalization/migration |
| ID-08 | Idempotency is intention identity, not same amount/name/date | two legitimate equal payments stay distinct, lost ACK/replay preserves opId, payload mismatch same opId conflicts, stale modal cannot mint a substitute |
| ID-09 | Cents conservation and bounded precision | partial, full, reversal, duplicate transport, mixed signs, negative adjustment, unsafe integer and overflow; no silently rounded/zeroed balance; independent integer oracle |
| ID-10 | Unknown/incomplete/conflicted is not zero | missing receipt, missing price, stale snapshot, incomplete remote coverage, unknown beneficiary; show review/incomplete; never invent allocation |
| ID-11 | Projection does not rewrite immutable facts | no mutation, audit stable original receipts, ordering and permutations preserve agreed semantics, reopen/export/import same economics |
| ID-12 | Migration/compatibility must preserve identity | old and new keys, restore and mixed-version peers, historical records without metadata; explicit migration or quarantine, no deletion of historical facts |
| ID-13 | App, Dashboard, exports and sync agree on the same revision | same fixture across local/remote-derived data, served source/minified, ES/EN, PC/Chromium/WebKit and physical PWA where relevant; compare per-key counts and balances, not just grand totals |
| ID-14 | CI must detect a reverted fix | RED witness on exact old source, GREEN on candidate, mutation or explicit original implementation check, historical oracle independent of candidate, no unexplained skips or changed fingerprint |

## Operational gate
Before any identity/money/storage/sync/UI projection change, list producers, storage, transport, grouping, consumers, exports, and compatibility aliases. Locate analogous patterns in product, Workshop and Lab. Mark each entry confirmed / hypothesis / excluded with reason. Use deterministic property tests and independent oracles, not an expected value regenerated from the fix. Attach exact base/head, source paths/blobs, case/seed, expected/observed, tests/logs, scope and remaining risks in Notion. Before promotion, run the relevant gates against the combined candidate on the latest released SHA; if a previously green case regresses, reopen it, do not discard the historical test. Do not mark physical, cross-device or deployment verified from synthetic CI.

## Reopen
Any sentinel or delimiter collision, name alias, cross-namespace operation, mismatched opId, balance divergence or lost fact reopens the corresponding family regardless of whether grand totals match. Missing evidence stays open. No automatic merge/publication. Owner's explicit decisions take precedence.

## References
- MDD: https://app.notion.com/p/40a1642b67f381a0a02cf0bfa8b5feac
- Belén: https://app.notion.com/p/4231642b67f381cf92a0e1e17dc7c09d
- v951: https://github.com/jfcarpiopuntocom/friendly-123/commit/8b38c58830cac4b6bbf2a9c4f7a4d781444d3fd8
- I033: https://github.com/jfcarpiopuntocom/friendly123workshop/pull/141
- I028: https://github.com/jfcarpiopuntocom/friendly123workshop/pull/139
- BEL-1130-02: https://github.com/jfcarpiopuntocom/friendly123workshop/pull/138
