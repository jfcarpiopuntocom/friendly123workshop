# F11/F12 — backend merge boundary: confirmed RED, not fixed

Base friendly-123 d303b687. Exact function docs/mock-backend.js _mergePayoutEvidence lines 4478–4499, actual docs/core/payout-ledger.js.
All three receipts individually validate. A=(a,x,100c), B=(b,x,100c), C=(b,y,200c), same location and payee.
A+B -> payouts=[A], payoutConflicts=[], payoutQuarantine=[].
Serialize and reopen those three arrays, receive C -> verified 300c.
One-shot receive A+B+C -> verified 0c.
The function itself was executed with injected arrays, JSON cloning and a no-op revision observer; this is not native IndexedDB, complete sync or a real customer incident.

Relevant routes in base:
- _catalogoInterno exports payouts/payoutConflicts/payoutQuarantine (947–948).
- _validarCatalogo validates conflict records (999); restore assigns arrays (1059–1060).
- local payout, legacy settlement, rollback and reversal (2759, 2844, 2867–2872, 8837, 8920).
- _mergePayoutEvidence compacts and rewrites arrays (4478–4499), called in sync merge (4588).
- compatiblePayouts transport (5800–5801), catalog import optArr (6080–6081).
- read consumers: commission obligations, ledger, reversal guard (2679, 2947, 6631, 8880, 8897).

Existing conflicts field means a conflict and blocks settlement; do not encode harmless aliases as conflicts. Simply optimizing group formation does not restore lost evidence. Separate durable evidence prototype from derived views. Require a migration and old-peer forwarding/ACK tests before release; no inference of discarded historical aliases.

## Full catalog and backup witness — 30 Nov

Executed locally with Node v22.16.0, extracted from user recovery ZIP. Six used modules compared against Git blob SHA of d303b687 and all six matched:
- docs/mock-backend.js 8b061871d4c59e21808b6f66031875f2d1af9ff9
- docs/core/payout-ledger.js 6b40b555a331af750a135deddacaf85b68c403ad
- docs/core/business-read-model.js da9ce70613868cd4605f6c728536809971274abc
- docs/estado-idb.js f7694a32df89c950db8e8fd3ec82d61ae1256316
- docs/estado-ab.js 6585241304882e86bed697fd4dc6b64402d1b71b
- test/helpers/browser.cjs c03565ed2734ce17dabc6c93c8c08ed7182dfe67

The actual catalog merge returns ok:true for A+B, backup export contains only A; restore into fresh isolated browser VM returns ok:true/schemaVersion 3; late C gives verified=300c and zero conflicts. A+B+C in one batch gives verified=0c and one conflict. Full backup route evidence, not native IDB, actual relay, or real customer data. Invariants remain refuted. Run the adjacent experiment script against the pinned checkout; it asserts the known defect rather than marking it safe.
