# MujerBlack catalog reconciliation and manual shipping candidate

Frozen source: 7abf82761b24811da82e42f5be2682d088c5da2d. This branch contains only additive, dormant modules and a proposed schema. It does not provide a live route, a background job, a provider request, a checkout, a payment, a label, or an activation.

## Catalog
- Preserved selection intent must be separate from a visible catalog snapshot. Reconcile planning requires both expected revisions and full fresh verified inventory. The same selected IDs survive temporary unavailability. No unselected ID is added.
- The existing empty-snapshot contract does not support zero visible products; `requiereSoporteVacio` marks an explicit blocker. A later writer must validate existing DB/DTO compatibility before any empty publication; no fake item.
- A future narrow invoker transaction must lock selection + snapshot in fixed order, compare both revisions, write and read back exact authoritative values, and stop old competing writers. No writer exists here. Flag is off unless explicitly configured.

## Manual shipping
- Trusted existing order reader supplies unblocked paid physical OrderDto only; browser cannot supply it. Output keeps payment reference, digest, date and destination postal code only. No recipient name, street, contact, or provider secret.
- Every proposed event requires fresh matching provider observation, immutable quote revision and action ID. Missing quote validity requires review rather than allowing payment/preparation/dispatch. Freight evidence is separate; does not create charges or commission. Existing tracking reference records an actual manually handled shipment, not a label-generation instruction.
- This pure planner is not database CAS. A later active-admin + same-origin server endpoint and narrow invoker SQL writer must implement exactly the state transitions, atomic event insert/parent revision update, fresh authoritative order readback, no update/delete of event history, and manual reconciliation on changed payment or new quote. Existing provider reader only covers seven days; older exact records require official readback support. Do not guess endpoints or use client input for verified payments.
- Passive SQL draft creates private tables with RLS, SELECT for service role only, no user grants, no write grants, no seed. It is NOT an applied migration. Test actual PostgreSQL and metadata before reviewing any separate writer.
- Focused 8 tests executed from exact source blobs in Node via TypeScript transpilation; isolated strict type-check 0 diagnostics. No full application build, no DB engine tests, no production or provider tests. Gates remain off; do not activate. 
