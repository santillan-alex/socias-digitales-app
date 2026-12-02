# Narrow existing order panel closure

Only the existing `/admin/pedidos` presentation and duplicate payment-ID validation changed. No new screen, checkout, payment link, charge, shipment, spreadsheet, DB operation or feature flags. The existing administrator guard and provider read-only route remain unchanged.

Flor can use the existing panel to locate the exact sale, verify the payment/delivery and obtain an individual quote from the official Andreani calculator. Shipping already included/free must not be charged again; if separate terms were disclosed before purchase, reconcile exact freight separately and without commission. One payment is one record, not another spreadsheet. Existing provider account details and shipping guide must be checked before dispatch. The page explicitly states that quote/freight/tracking persistence inside Socias is not yet enabled. This is not operational persistence or a release authorization.

The dormant journal candidate needs a later reviewed explicit mode for included vs separate freight: carrier cost remains actual ARS quote; customer due is zero for explicitly included shipping, or quote amount when separately disclosed. Its old collected==quote assumption must not be activated for included/free orders. No full payment link should be persisted/generated until official provider proof/format confirmed.

5 local focused source/SSR tests passed and isolated strict TypeScript showed zero diagnostics. No full build, physical device, production deployment, live provider or actual DB QA. Current managed environment read-only/no local PG engine. User has frozen new feature work; do not enlarge scope or activate while prerequisites remain.
