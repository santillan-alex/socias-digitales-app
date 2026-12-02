# Whop first-image pilot — staging only

This is a deliberately limited first-photo pilot, not a batch or new production capability. New gate absent by default. No UI, no cron, no DB grant, no checkout or product publish, no activation in preview. No credentials needed for tests.

Official source:
- https://docs.whop.com/developer/guides/direct-file-uploads
- https://docs.whop.com/api-reference/files/create-file
- https://docs.whop.com/api-reference/files/retrieve-file
- https://docs.whop.com/api-reference/products/update-product
- https://docs.whop.com/api-reference/products/retrieve-product

The public CDN is irrevocable and is accessible even for a hidden product. Only a specific approved image/scope and non-sensitive bytes may be uploaded. Do not enable until seller confirms public release of that exact image, verifies actual immutable product+variant SKU, and guarantees exclusive writer (including native UI). Product PATCH replaces the whole gallery and offers no documented conditional update; this pilot refuses any existing gallery, including a concurrent change observed before PATCH. It cannot guarantee an atomic comparison across external concurrent writers. A production launch requires sandbox QA and a controlled exclusive window or a provider-supported conditional update. No broad enablement.

Four allowlist values identify exactly one approved product, variant, SKU and SHA-256 file hash. Only an active admin and same-origin explicit POST can invoke it. The server verifies authentic provider account and exact current native variant SKU. Titles, inferred SKUs and user-supplied URLs are never identifiers. Existing product price/stock/visibility/affiliate attributes aren't sent. Graded candidate, not a tested provider integration.

Server-side gate requires all of SOCIAS_WHOP_MEDIA_PILOT_ENABLED, SOCIAS_WHOP_MEDIA_PUBLIC_APPROVED and SOCIAS_WHOP_MEDIA_EXCLUSIVE_WRITER = true, plus exact SOCIAS_WHOP_MEDIA_PRODUCT_ID, SOCIAS_WHOP_MEDIA_VARIANT_ID, SOCIAS_WHOP_MEDIA_SKU, SOCIAS_WHOP_MEDIA_SHA256. Keep all absent. POST body raw approved JPEG/PNG with Content-Type exactly, header x-confirmar-foto-publica: publicar-solo-foto-aprobada. No arbitrary destination. The provider's signed URL must use exact documented upload.whop.com, without credentials forwarded. Unexpected different host/header contract blocks. Once POST file succeeds, failure may leave orphan public CDN; record operator-visible unresolved status and no blind retry.

Provider file create idempotency key binds same product/hash; user must never assume a failed PATCH did not persist. GET exact product gallery readback authoritative. No new upload attempt without manual review. No auth/secret, raw provider response, signed URLs or raw asset data in returned result or logs. Not a public catalog fallback and no claims of product visibility.

Test only with synthetic fixture bytes/account and transport. Offline test does not establish production API scopes, ready dimensions, exact storage URL behavior, native SKU availability or cross-writer synchronization. If a genuine provider response is outside documented strict allowlist, stop and diagnose; never relax automatically.
