# 360 Tours v2 Phase 1 — 360ghar.com

[Draft PR #57](https://github.com/360ghar/360ghar-web-ui/pull/57) · [Implementation plan](plans/2026-12-17-tours-v2-p1-website.md) · [All six repositories](https://github.com/360ghar/360-tours/blob/tours-v2/docs/TOURS_V2_HANDOFF.md)

Checkpoint on 2026-12-22. The last implementation commit here is `4f969fd`.
Continue on `tours-v2` against `main`. Read the plan, check `git status -sb`
and `git log -5 --oneline`, and compare the local HEAD with the live PR.
Keep later edits. Update this checklist as you complete each step.

## Where to resume

The listing changes and the map defect found in independent review are
complete. Recheck the listing-to-Tours links against the finished creator
and viewer. Use a local API and synthetic account for browser tests.

- [x] Sync the generated types. Keep a valid positive listing ID through
      property, tour and map routes. Reject unsafe integers. The former
      nine-digit rule rejected legitimate IDs, including `2147483669`.
- [x] Prefer a valid external HTTPS tour. Fall back to the linked tour ID.
      Show the creation prompt only when no tour can play. Keep the page
      frame policy. See [the ID parser](../src/features/property/propertyId.ts),
      [tour loading](../src/features/property/loadTour.ts) and
      [gallery tests](../src/features/property/tourFrame.test.tsx).
- [ ] If the API changes, use `pnpm api:sync && pnpm api:types`.
      Compare `openapi/openapi.json` with `../360ghar-backend/docs/openapi.json`.
- [ ] Rerun `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build`.
      Use a loopback API origin. Check the owner and gallery flows on
      phone and desktop without a query override. Check the map SVG too.
- [ ] Recheck availability after unpublish and republish in Phase 2.
      Preserve a valid external URL and avoid stale private tour media.

## Evidence

The lane passed schema checks, lint, types, build and 1,344 unit tests
with one skip. The offline FAQ service used its fallback during the build.
Fourteen Chromium cases and six more cases with local API responses
passed. A valid large ID initially returned 404 for the map. The 19 focused
checks passed after the correction. GitHub CI passed on `4f969fd` and
WellMerged reported failure. Check the latest commit before release.

Real store pages, installed device links, deployed embeds and motion
controls are NOT-RUN. They require device or production access. A merge
to main deploys the website through Cloudflare Workers Builds.

## Before merge

- [ ] Check GitHub Actions, external checks and review threads on the latest commit.
      Resolve defects with regression tests. Record the reason for any rejected finding.
      A draft can skip automated review. Request review when the work is ready.
- [ ] After all Phase 1 work, rerun the checks independently and send the results
      to the maintainer of `360-tours/docs/VERIFICATION_LOG.md` for the phase report.
- [ ] Wait for [backend #68](https://github.com/360ghar/360ghar-backend/pull/68) and its production checks.
- [ ] Obtain approval for this merge at the reviewed commit. This branch requires code owner
      approval. Get separate permission before any admin override.
      Keep live service calls, deployments and store actions out of local tests.
