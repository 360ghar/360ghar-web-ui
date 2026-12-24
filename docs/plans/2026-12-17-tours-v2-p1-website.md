# 360 Tours v2 Phase 1 in 360ghar-web-ui

## Purpose

Preserve owner handoff and gallery playback when new tours have no public URL yet.

## Context

Work on `tours-v2` from `4889ced3a8`. Use the approved
design of 2026-12-15 and the reviewed Phase 1 backend plan in
`360ghar-backend/docs/superpowers/plans/`. The backend owns job state
and asset access. Wait for backend implementation and review before T1.
Run only local checks. Keep any device and live checks separate.

## Plan of work

### T1. Check the contract

Run `pnpm api:sync && pnpm api:types` from the repo root.
Compare with `cmp openapi/openapi.json ../360ghar-backend/docs/openapi.json`.
Commit the copy and `src/lib/api/schema.d.ts` together. Regenerate on any later
contract change. Never edit the generated file by hand.

### T2. Handle the Phase 1 response

Check the property selectors, `src/features/property/tourFrame.ts` and
the gallery against the generated property response. Test a null tour link,
a valid first-party embed and an existing external tour. Add coverage in
`tourFrame.test.tsx` or the gallery tests for any missing case. Verify that
an owner can start capture for a property with no tour. Preserve the frame
sandbox, Hindi copy and the current security headers. Phase 1 also covers video
frame validation for existing listings. Publication belongs to Phase 2.
See the [gallery plan](2026-12-18-tours-v2-gallery.md).

### T3. Update lane documentation and run all checks

Update these outcomes and any changed user workflow in this repo. Record
new findings, test counts, failures and unavailable checks. Commit only
this lane's files at the end of each step. Request an independent diff
review. Fix confirmed issues with tests and repeat all checks.

## Validation

Run `pnpm lint && pnpm typecheck && pnpm test && pnpm build` in the repo root.
Use local API mocks. Do not publish the build. The coordinator repeats
the gates and adds the verified result to the phase log.

## Independent review on 2026-12-22

In T1 run `pnpm check:api`. In T2 handle the case with no URL but a
published tour ID. It has an embed and needs no create prompt. Preserve an
external HTTPS URL in preference to the embed. Check the existing selector
cases and run the mocked owner tests in `tests/e2e/account.spec.ts` and
`tests/e2e/post-property.spec.ts` on local hosts in T3.

## Progress

- [x] T1. Backend review and contract check
- [x] T2. Consumer checks
- [x] T3. Documentation and full gates

## Surprises and discoveries

The plan critic checked this lane against the source files. The corrections above apply to all tasks.

## Decision log

2026-12-22. Keep the existing release targets and service settings.
The Phase 1 design introduces no new public host.

## Outcomes and retrospective

Use a published tour ID when the listing has no tour URL. Keep an
external HTTPS tour when the property has one. Show the create link only
when the listing has no playable tour. These rules already worked. New
tests use the generated property types and cover both cases.

See the 2026-12-22 entry in `docs/quality.md` for the full lane checks.
The coordinator repeats all checks after the independent diff review.

### Property ID check

The capture link kept the full property ID. Both listing pages rejected
any ID with more than nine digits. Three new tests failed. Use one parser
for both routes. It accepts positive decimal IDs through the largest safe
JavaScript integer. A rounded ID can point at the wrong property.
After the change all 150 focused checks and the changed-file lint passed.

### Independent review. Listing map

The street map route still rejected IDs with more than nine digits.
An ID of 1234567890 returned 404 in the new test. The route now uses
the same parser as the two listing pages. It accepts a canonical
positive decimal ID up to 9007199254740991. It rejects aliases that
use leading zeros.

The original Phase 1 API check, full lint, type checks, 1,344 passing
unit tests, one skipped unit test and production build preceded the
map correction. Fourteen browser tests and six gallery cases used local
responses on phone and desktop. After the map correction, the 19 focused
checks and changed-file lint passed. Check the latest PR revision for
the subsequent full-suite results.
