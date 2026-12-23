# Worker release and monitoring

Release the API before the website. The Railway web service uses the full migration runner as its pre-deploy command. The runner checks all six Tours v2 columns even when its ledger shows no pending migrations. Stop if that query fails and reconcile the production migration history. The check does not change the liveness endpoint. Single-file migrations and dry runs do not enforce the release gate.

Verify anonymous GET /api/v1/properties/cards with a known locality against the full list with the same filters. Compare IDs, ordering, totals, cursor, photos and prices. The card endpoint excludes contacts and skips linked-tour enrichment. The website falls back to the older property list for 404 and 422 responses during rollback. Roll back the website first if both releases must be reverted.

## Before releasing the Worker

- Use the production origins and deployment procedure in AGENTS.md. Run node scripts/check-worker-build.mjs after the build. It checks static files, uncompressed upload size, the generated art and the bilingual sitemaps without publishing.
- In a separate local build, point API_ORIGIN and PUBLIC_API_BASE at a fixture service, then run Wrangler locally. Run `node scripts/check-locality-replay.mjs http://127.0.0.1:8787 empty` with no homes, then restart with a separate Wrangler cache directory (use a fresh `--persist-to` path for each run) and a populated fixture and replace `empty` with the property ID served on every intent page. Rebuild with production origins before release.
- Keep the locale, purpose, filters and tracking parameters intact. Do not cache authenticated responses. Page freshness still follows the existing HTML cache tiers. Manifest absence can be memoized for 30 seconds on top of up to 30 seconds of Worker API cache. Invalid, incomplete and private manifests fall back to individual reads. Each isolate backs off failed probes for ten seconds. Aged snapshots expire within their remaining freshness window.
- The owned sitemap checker runs at most two concurrent page checks, 500 ms apart. It retains all sampled URLs. It identifies itself as 360ghar-sitemap-check. The December 22 Chrome-like traffic was not attributed to this job. Do not deny shared networks or verified crawlers based on user agent alone.

## Monitoring

Run node scripts/worker-budget.mjs with CLOUDFLARE_ACCOUNT_ID and an account-scoped Analytics Read token in CLOUDFLARE_API_TOKEN. The script reads the UTC day and the last complete hour in five-minute buckets, allowing for ingestion delay. It warns at 70,000 daily requests and fails at 90,000 or on a bucket with 10 resource failures or at least 0.5% failures across 100 or more requests. Adaptive analytics are estimates. Resource failures can include memory. Check the exact outcome in Workers Logs.

Keep credentials out of this repository's workflows. The example worker-budget.yml.example is for a separate private monitoring repository with a copy of the script, Node 24, the account ID variable and a dedicated read-only secret. The five-minute example can use up to 8,928 runner minutes per 31-day month with one-minute billing. Check runner allowances first or use an existing scheduler. No deployment token is needed.

Review one comparable crawl and seven days of real usage before claiming free-tier headroom. Check visitor 503s on the apex separately from internal cache lookups, Worker CPU by route and outcome, origin card requests, missed content, indexing and conversion. Target under 0.1% CPU failures and under 0.1% visitor 503s. If errors persist, inspect a CPU profile before increasing crawl concurrency. Roll back on incorrect filters, missing content, broken redirects or private cache hits.
