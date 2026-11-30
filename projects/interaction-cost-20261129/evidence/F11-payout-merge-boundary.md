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
