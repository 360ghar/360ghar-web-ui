# Tours v2 on 360ghar.com: tour embed and "Create 360 tour" link (phase P0, web-ui lane)

Date: 2026-12-16. Status: done (T1 to T6, review fixes F1 to F3). Branch: `refactor/untangle-2026-12-15` (work in place).

Sources: `360-tours/docs/design/2026-12-15-tours-v2-design.md` (WS3 "360ghar.com and the 360Ghar app", WS7 step 4 "Entry points"), the phase brief (fixed contracts), `AGENTS.md`, `docs/conventions.md`, `docs/design-system.md`.

`AGENTS.md` names no plan folder and no plan format. This plan uses `docs/plans/` and the headings Purpose, Context, Plan of work, Validation, Progress, Decision Log.

## Purpose

1. A property whose `virtual_tour_url` is `https://tours.360ghar.com/embed/{tourId}` shows the tour on 360ghar.com: in the gallery viewer (`src/features/property/Gallery.tsx`) and on `/property/:id/virtual-tour` (`src/features/property/VirtualTourPage.astro`). The frame gets the permissions that the tours embed needs (fullscreen, gyroscope, accelerometer, WebXR) and the same sandbox as the official tours embed code. Old tours on other hosts (Kuula) keep working.
2. Property owners get a "Create 360 tour" link where the site has an owner flow. The link opens the 360 Tours app through the universal link, with the property selected. Store links for the 360 Tours app come from env vars and are hidden when the vars are not set. English and Hindi copy.

## Context

### Fixed contracts (decided centrally; do not change)

- Create link (universal link): `https://api.360ghar.com/tours/create/{propertyId}`. Use `new` as the id when there is no property. The backend deep-link registry (`360ghar-backend/app/services/deeplinks/registry.py`, path `/{path_prefix}/{entity}/{id}`) gets a tours-app entry with `path_prefix="tours"` (backend lane). The custom-scheme fallback `tours360://create/{propertyId}` is for apps only; the web does not use it (D6).
- Embed URL in `virtual_tour_url`: `https://tours.360ghar.com/embed/{tourId}`. Tour ids are UUID strings (`360ghar-backend/app/models/tours.py`, `String(36)`). The backend fills the field on publish (backend lane).
- Store page URLs are config values, empty by default. Hide a store button when its value is empty.

### What the code does today

- `Gallery.tsx:301-303`: the tour mode renders `<iframe src={media.tour} allow="fullscreen; xr-spatial-tracking; gyroscope; accelerometer" allowFullScreen>` for any URL. "Open in a new tab" (`Gallery.tsx:268-273`) points at the raw URL. The iframe exists only after a click (React state), so `renderToStaticMarkup` of `Gallery` cannot see it.
- `VirtualTourPage.astro:23` reads `p?.virtual_tour_url`. Its `<script>` (lines 269-283) builds the iframe on click with the same `allow` literal. "Open in a new tab" (line 81) points at the raw URL. The same value goes to `video=` (og) and the `VideoObject` `embedUrl`.
- Both property routes pass the API record through `withDevTour` (`src/features/property/load.ts:46`): `src/pages/property/[id].astro:21` (after `loadProperty`) and `src/features/property/loadTour.ts:11`. `withDevTour` adds a dev-only `?_tour=https://...` override. `[id].astro:42` passes `video={p?.virtual_tour_url}`, and `schema.ts:73-81` puts it in JSON-LD. Nothing checks the protocol of the API value.
- No Content-Security-Policy exists: not in `src/middleware.ts` (`SECURITY_HEADERS`, lines 10-15), not in `public/_headers`, not in `netlify.toml`. `Permissions-Policy` is `camera=(), microphone=(), geolocation=(self)` in all three files. It does not name fullscreen, gyroscope, accelerometer or xr-spatial-tracking, so the iframe `allow` attribute can delegate them. Nothing blocks a `tours.360ghar.com` frame today.
- The tours web app (`360-tours/web/src/utils/embedCode.ts`, other lane, read only) defines the embed contract: `EMBED_IFRAME_ALLOW = 'fullscreen; xr-spatial-tracking; accelerometer; gyroscope'`, `EMBED_IFRAME_SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-forms'`, `EMBED_IFRAME_REFERRER_POLICY = 'strict-origin-when-cross-origin'`. Its routes are `/embed/:id` and `/view/:id` (`360-tours/web/src/constants/routes.ts`). Its `public/_headers` sends no `X-Frame-Options` and no `frame-ancestors` for `/embed/*`.
- Owner flows on this site:
  - `/account?tab=listings`: `Listings` in `src/features/account/Account.tsx` (line 845) lists `GET /api/v1/properties/me` items (`Property`: `id: number`, `virtual_tour_url?: string | null`). `ListingFacts` (line 824) shows an "Add photos" nudge link. The overview card "Your listings" (line 1378) also renders `ListingFacts`. The empty state (line 891) is `AcctState` (`src/features/account/AcctState.tsx`), which takes `secondary?: { label; href?; onClick? }` and renders it as a `.link`.
  - `/post-property`: `PostProperty.tsx` shows a success sheet when `done: Property | null` is set (lines 758-812). The sheet already has its one `.btn-primary` ("See the listing"), a "What happens next" list, and links.
  - `/list-property-free` is a notice page under review. It is not an owner flow (D8).
- `src/lib/apps.ts` `APPS` drives the footer, `/app`, JSON-LD and QR codes through `APP_KEYS`. `src/ui/StoreBadges.astro` renders the official badges (`/badges/google-play-{en|hi}.png` 443/444 x 132, `/badges/app-store.svg` 119.66 x 40, shown 44 px tall, `rel="noopener"`, `aria-label` on the link, `alt=""` on the image). The tours app must not go into `APPS` yet (D5).
- Design rules (`docs/conventions.md`): one `.btn-primary` per view; `.link` already has `min-height: 44px`; no em dashes in new copy; island text tables are small `{ en, hi }` objects in the feature folder; dense screens (account, forms) stay flat.
- Unit tests: Vitest, `environment: 'node'` (`vitest.config.ts`). Component tests use `renderToStaticMarkup` (for example `src/features/projects/ProjectSections.test.tsx`). Source-scan tests read files with `readFileSync` (for example `src/lib/apps.test.ts`). `src/lib/clientImports.test.ts` fails when a `.tsx` under `src/features` reaches server-only code.
- e2e: `tests/e2e/account.spec.ts` and `tests/e2e/post-property.spec.ts` mock the API with `page.route` (the pages are prerendered and client-only). `tests/e2e/property.spec.ts` needs live listing 182 through the server-side API, and stubs only Kuula and Google Maps frames (`stubFrames`). The local `.env` sets `API_ORIGIN=https://api.360ghar.com` and a Maps key, and the dev proxy `/dev-api` forwards to `process.env.API_ORIGIN` (default production, `astro.config.mjs:21`). An unmocked call in a local e2e run reaches production unless the env is overridden (see Validation).

## Plan of work

### Interfaces (produced by this plan)

`src/features/property/tourFrame.ts` (T1, pure, client-safe):

```ts
export const TOURS_ORIGIN = 'https://tours.360ghar.com';
/** Same literal as EMBED_IFRAME_ALLOW in 360-tours/web/src/utils/embedCode.ts. */
export const TOUR_FRAME_ALLOW = 'fullscreen; xr-spatial-tracking; accelerometer; gyroscope';
/** Same literal as EMBED_IFRAME_SANDBOX. Applied to tours.360ghar.com embeds. */
export const TOURS_EMBED_SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-forms';
/** Tours on other hosts (D24). No allow-top-navigation* and no allow-popups-to-escape-sandbox. */
export const OTHER_TOUR_SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-forms allow-orientation-lock allow-pointer-lock';
/** The origins that serve this site (D27). */
export const SITE_ORIGINS: readonly string[] = ['https://360ghar.com', 'https://www.360ghar.com'];
/** A tour URL on SITE_ORIGINS (D27): OTHER_TOUR_SANDBOX less allow-same-origin. */
export const SITE_ORIGIN_TOUR_SANDBOX = 'allow-scripts allow-popups allow-forms allow-orientation-lock allow-pointer-lock';
export const TOUR_FRAME_REFERRER_POLICY = 'strict-origin-when-cross-origin';
/** The trimmed URL when it parses and its protocol is https:, else null. */
export function safeTourUrl(raw: string | null | undefined): string | null;
/** https://tours.360ghar.com/embed/{tourId} when tourId matches /^[A-Za-z0-9_-]{1,64}$/, else null (D25). */
export function toursEmbedUrl(tourId: string | null | undefined): string | null;
export type TourFields = { virtual_tour_url?: string | null; tour_id?: string | null };
/** The tour that the site shows (D25): safeTourUrl(virtual_tour_url), else toursEmbedUrl(tour_id), else null. */
export function listingTourUrl(p: TourFields): string | null;
/** A copy of p with virtual_tour_url set to listingTourUrl(p), so the tour_id fallback applies (same object when nothing changes). */
export function withSafeTour<T extends TourFields>(p: T): T;
/** The tour id of https://tours.360ghar.com/embed/{tourId}: exact host, one path segment, optional trailing slash, any query or hash; id matches /^[A-Za-z0-9_-]{1,64}$/. Else null. */
export function toursTourId(url: string | null | undefined): string | null;
export type TourFrameAttrs = { src: string; allow: string; referrerPolicy: 'strict-origin-when-cross-origin'; sandbox: string };
/** sandbox is TOURS_EMBED_SANDBOX for a tours embed URL, SITE_ORIGIN_TOUR_SANDBOX for a URL on SITE_ORIGINS, else OTHER_TOUR_SANDBOX (D24, D27). Never without a sandbox. */
export function tourFrameAttrs(url: string): TourFrameAttrs;
/** "Open in a new tab" target: https://tours.360ghar.com/view/{tourId} for a tours embed URL, else the URL unchanged. */
export function tourOpenUrl(url: string): string;
/** The iframe members that applyTourFrame writes. HTMLIFrameElement matches this type. Tests use a plain object (Vitest runs in node, no DOM). */
export type TourFrameTarget = {
  src: string;
  title: string;
  allow: string;
  referrerPolicy: string;
  allowFullscreen: boolean;
  setAttribute(name: string, value: string): void;
};
/**
 * Writes tourFrameAttrs(url) to el: the sandbox, allow, referrerPolicy, title and allowFullscreen = true, then src last (D16).
 * Makes exactly one call el.setAttribute('sandbox', attrs.sandbox), for every URL (D24).
 * Call it before the frame goes into the document. It does not throw for '' or a URL that does not parse.
 */
export function applyTourFrame(el: TourFrameTarget, url: string, title: string): void;
```

`src/features/property/TourEmbed.tsx` (T1). The file name is not `TourFrame.tsx` (D14). The export name is `TourFrame`:

```tsx
/** The tour iframe: tourFrameAttrs(url) plus title, className and allowFullScreen. The sandbox attribute is always set (D24). */
export function TourFrame(props: { url: string; title: string; className?: string }): JSX.Element;
```

Import it as `import { TourFrame } from './TourEmbed';` (in `Gallery.tsx`) and the pure contract as `from './tourFrame'`.

`src/lib/securityHeaders.ts` (T1): `export const SECURITY_HEADERS: Record<string, string>`, moved from `src/middleware.ts` without a change of value. The CSP and Permissions-Policy checks are helpers inside the test file only (D3).

`src/features/tours-app/links.ts` (T3):

```ts
export const TOURS_CREATE_BASE = 'https://api.360ghar.com/tours/create';
/** `${TOURS_CREATE_BASE}/${id}` for a positive safe integer id, else `${TOURS_CREATE_BASE}/new`. */
export function createTourUrl(propertyId?: number | null): string;
export type ToursStoreLinks = { ios: string | null; android: string | null };
export type ToursStoreEnv = { PUBLIC_TOURS_APP_STORE_URL?: string; PUBLIC_TOURS_PLAY_STORE_URL?: string };
/** Trims each value. Keeps ios only as an https: URL on apps.apple.com, android only as an https: URL on play.google.com. Else null. */
export function readToursStoreLinks(env: ToursStoreEnv): ToursStoreLinks;
/** Read once from the two PUBLIC_ vars, named one by one so that Vite inlines only them. */
export const TOURS_STORE_LINKS: ToursStoreLinks;
```

Env vars (T3), build time, empty by default: `PUBLIC_TOURS_APP_STORE_URL` (App Store page), `PUBLIC_TOURS_PLAY_STORE_URL` (Google Play page). Declared in `src/env.d.ts`, documented in `.env.example`.

`src/features/tours-app/copy.ts` and `src/features/tours-app/CreateTour.tsx` (T4):

```ts
export type CreateTourCopy = { create: string; title: string; body: string; getApp: string; appStoreLabel: string; playLabel: string };
export const CREATE_TOUR_COPY: Record<Locale, CreateTourCopy>;
/** <a class="link" href={createTourUrl(propertyId)}> with the "tour" icon and the arrow-up-right icon. Same tab, no target, no handler. */
export function CreateTourLink(props: { propertyId: number | null; locale: Locale }): JSX.Element;
/** <ul aria-label={getApp}> of official badges for the set links only. null when both are null. */
export function ToursAppStores(props: { locale: Locale; links?: ToursStoreLinks }): JSX.Element | null;
/** <section aria-labelledby> with a heading (title), body, CreateTourLink and ToursAppStores. links defaults to TOURS_STORE_LINKS. */
export function CreateTourCta(props: { propertyId: number | null; locale: Locale; links?: ToursStoreLinks; headingLevel?: 2 | 3 }): JSX.Element;
```

Copy (T4). No em dashes. Hindi follows the site style ("360° टूर").

| Key | English | Hindi |
|---|---|---|
| `create` | Create 360 tour | 360° टूर बनाएँ |
| `title` | Make the 360° tour yourself | 360° टूर खुद बनाएँ |
| `body` | Use the 360 Tours app on your phone to shoot each room. | अपने फ़ोन पर 360 Tours ऐप से हर कमरे की फ़ोटो लें। |
| `getApp` | Get the 360 Tours app | 360 Tours ऐप पाएँ |
| `appStoreLabel` | Download 360 Tours on the App Store | 360 Tours App Store पर डाउनलोड करें |
| `playLabel` | Get 360 Tours on Google Play | 360 Tours Google Play पर पाएँ |

Placements (T5, D8):

- `Account.tsx` `ListingFacts`: a new prop `tourLink?: boolean` (default `false`). When it is true and `!listingTourUrl(p)` (D25: no https `virtual_tour_url` and no valid `tour_id`), render `<CreateTourLink propertyId={p.id} locale={locale} />` after the "Add photos" link. Only the `Listings` tab passes `tourLink`; the compact overview card (line 1378) does not.
- `Account.tsx` `Listings` empty state: `secondary={{ label: CREATE_TOUR_COPY[locale].create, href: createTourUrl(null) }}` on the existing `AcctState`.
- `PostProperty.tsx` success sheet: `<CreateTourCta propertyId={done.id} locale={locale} headingLevel={3} />` between the "What happens next" block and the action row, only when `!listingTourUrl({ virtual_tour_url: done.virtual_tour_url, tour_id: done.tour_id ?? existing.data?.tour_id })` (D25; new and edit).

### Tasks

Tasks run in this order. Each task ends with its gates green and a commit of its own paths only.

| Task | Deliverable | Main files |
|---|---|---|
| T1 | Tour frame contract (with `applyTourFrame`), `TourFrame` component in `TourEmbed.tsx`, headers module; unit tests | `tourFrame.ts`, `TourEmbed.tsx`, `tourFrame.test.tsx`, `src/lib/securityHeaders.ts`, `src/middleware.ts` |
| T2 | Gallery, virtual tour page and loaders use the contract; scan tests; e2e spec (NOT-RUN) | `Gallery.tsx`, `VirtualTourPage.astro`, `load.ts`, `loadTour.ts`, `tourFrame.test.tsx`, `tests/e2e/property.spec.ts` |
| T3 | Create link and store env module | `src/features/tours-app/links.ts`, `src/env.d.ts`, `.env.example` |
| T4 | CTA components with English and Hindi copy | `src/features/tours-app/copy.ts`, `src/features/tours-app/CreateTour.tsx` |
| T5 | CTA in the owner flows; e2e edits | `Account.tsx`, `PostProperty.tsx`, `tests/e2e/account.spec.ts`, `tests/e2e/post-property.spec.ts` |
| T6 | Lane docs and full lane gates | `docs/inventory.md`, `docs/backend-gaps.md`, `docs/quality.md`, this plan |

## Validation

Per task, from `360ghar-web-ui/`: `pnpm lint`, `pnpm typecheck`, `pnpm test`.
End of lane (T6): `pnpm lint && pnpm typecheck && pnpm test && pnpm build`. Stop any dev server before `pnpm build` (`AGENTS.md` rule 1).

New unit tests:

- `src/features/property/tourFrame.test.tsx`: T1 adds the pure-function cases, `applyTourFrame` with a fake element, and `TourFrame` markup (tours URL: `src`, `allow`, `referrerpolicy`, `sandbox`; Kuula URL: no `sandbox` attribute at all). The `applyTourFrame` cases: a tours URL makes exactly one `setAttribute('sandbox', TOURS_EMBED_SANDBOX)` call and sets `src`, `allow`, `referrerPolicy`, `title` and `allowFullscreen`; a Kuula URL makes no `sandbox` call and gets the same `allow` and referrer policy; `''` does not throw and makes no `sandbox` call. T2 adds source scans: `Gallery.tsx` imports `TourFrame` from `./TourEmbed` and uses `<TourFrame` and `tourOpenUrl`; `VirtualTourPage.astro` imports `applyTourFrame` and `tourOpenUrl`, calls `applyTourFrame(`, and does not contain the string `sandbox`; `load.ts` and `loadTour.ts` call `withSafeTour(`; the literal `xr-spatial-tracking` is in no file under `src/` except `tourFrame.ts` and tests.
- `src/lib/securityHeaders.test.ts`: no CSP blocks `https://tours.360ghar.com` frames (no CSP key, or its `frame-src`, else `child-src`, else `default-src` allows the origin); Permissions-Policy does not deny the four features; `SECURITY_HEADERS`, the `/*` block of `public/_headers` and the `/*` block of `netlify.toml` have the same values.
- `src/features/tours-app/links.test.ts`: `createTourUrl`, `readToursStoreLinks`.
- `src/features/tours-app/CreateTour.test.tsx`: `renderToStaticMarkup` for English and Hindi, store links set and unset.

e2e:

- `tests/e2e/account.spec.ts`, `tests/e2e/post-property.spec.ts` (T5). The API is mocked, but unmocked calls go through the dev proxy. Run only with the env overridden, so that no request reaches production:

  ```bash
  API_ORIGIN=http://127.0.0.1:9 PUBLIC_GOOGLE_MAPS_API_KEY= pnpm dev   # the only dev server, port 4321
  curl -s -o /dev/null -w '%{http_code}\n' 'http://localhost:4321/dev-api/api/v1/properties?limit=1'   # must not print 200
  pnpm exec playwright test tests/e2e/account.spec.ts tests/e2e/post-property.spec.ts --project=desktop --project=phone -g "listings show status|an empty account|posts the payload"
  ```

  If the curl prints 200, stop the server and report the run as NOT-RUN. The tests assert the create link `href` only. They never click it.
- `tests/e2e/property.spec.ts` (T2, tours embed test): NOT-RUN (item 1 below).

NOT-RUN checks (cannot run in this environment):

1. `tests/e2e/property.spec.ts`: the property pages load listing 182 on the server through `API_ORIGIN`. No local backend serves that listing, the local `.env` points at production, and the brief forbids live API calls in tests.
2. The deployed tours Worker lets `360ghar.com` frame `https://tours.360ghar.com/embed/{tourId}`: needs the live host.
3. A published tour linked to a test property shows on 360ghar.com end to end: needs the backend fill rule (backend lane) and a deploy.
4. Gyroscope on a real phone and WebXR on a Quest inside the frame: needs devices.
5. The universal link `https://api.360ghar.com/tours/create/{id}` opens the 360 Tours app, and the association files cover the tours app: needs the backend registry entry (backend lane), a deploy and a device.
6. The backend fallback page at `/tours/create/*` when the app is not installed: backend lane, live host.
7. Real store URLs: the store pages do not exist yet (WS7). Unit tests cover set and unset values.
8. Screenshots at 360, 768 and 1440 px checked by eye: no visual review step in this lane run.
9. Conditional: the account and post-property e2e runs, if the env override check fails or Chrome cannot start.

## Progress

- [x] T1 Tour frame contract, `TourFrame` and headers module. Result: `tourFrame.ts`, `TourEmbed.tsx`, `src/lib/securityHeaders.ts` (middleware imports it, values unchanged); 78 new unit tests in `tourFrame.test.tsx` and `securityHeaders.test.ts`. Gates: `pnpm lint` 0 problems; `pnpm typecheck` 0 errors (884 files); `pnpm test` 172 files, 1235 passed, 1 skipped. No NOT-RUN items in T1.
- [x] T2 Gallery, virtual tour page and loaders use the contract. Result: `Gallery.tsx` renders `TourFrame` and opens a tours embed on `/view/{tourId}`; the `VirtualTourPage.astro` script calls `applyTourFrame` and its new-tab link uses `tourOpenUrl`; `loadProperty` and `loadTour` pass the API record through `withSafeTour`. 5 new source-scan tests in `tourFrame.test.tsx`; a new tours embed test and two Kuula no-sandbox checks in `tests/e2e/property.spec.ts`. Gates: `pnpm lint` 0 problems; `pnpm typecheck` 0 errors (884 files); `pnpm test` 172 files, 1240 passed, 1 skipped. NOT-RUN: `tests/e2e/property.spec.ts` (NOT-RUN item 1).
- [x] T3 Create link and store env module. Result: `src/features/tours-app/links.ts` (`createTourUrl`, `readToursStoreLinks`, `TOURS_STORE_LINKS`); `PUBLIC_TOURS_APP_STORE_URL` and `PUBLIC_TOURS_PLAY_STORE_URL` in `src/env.d.ts` and `.env.example` (empty); 22 new unit tests in `links.test.ts`. Gates: `pnpm lint` 0 problems; `pnpm typecheck` 0 errors (886 files); `pnpm test` 173 files, 1262 passed, 1 skipped. NOT-RUN: real store URLs (NOT-RUN item 7).
- [x] T4 CTA components with English and Hindi copy. Result: `src/features/tours-app/copy.ts` (`CREATE_TOUR_COPY`, the plan Copy table, checked by bytes) and `CreateTour.tsx` (`CreateTourLink`, `ToursAppStores`, `CreateTourCta`); 17 new unit tests in `CreateTour.test.tsx` (markup for en and hi, store links set and unset, heading level, and a source scan for D11). Gates: `pnpm lint` 0 problems; `pnpm typecheck` 0 errors (889 files); `pnpm test` 174 files, 1279 passed, 1 skipped. NOT-RUN: real store URLs (NOT-RUN item 7), screenshots (NOT-RUN item 8).
- [x] T5 CTA in the owner flows. Result: `Account.tsx` `ListingFacts` takes `tourLink` (only the listings tab passes it) and shows `CreateTourLink` for a listing with no `virtual_tour_url` (guard replaced by `listingTourUrl` in the review fixes, D25); the empty listings state has the `secondary` create link (`new`); the `PostProperty.tsx` success sheet shows `CreateTourCta` (h3) between "What happens next" and the action row, new and edit, when `done.virtual_tour_url` is empty. e2e: 5 tests changed in `account.spec.ts` and `post-property.spec.ts` (D20). Run with the env override (proxy check printed 502, 0 Maps requests): the 3 named tests failed at the new assertions before the change (6 failed) and passed after it (6 passed, desktop and phone); with the overview and edit-mode tests, 10 passed. Gates: `pnpm lint` 0 problems; `pnpm typecheck` 0 errors (889 files); `pnpm test` 174 files, 1279 passed, 1 skipped. NOT-RUN: items 5 and 6 (universal link and fallback page), item 7 (real store URLs), item 8 (screenshots).
- [x] T6 Lane docs and full lane gates. Result: `docs/inventory.md` (the `/property/:id/virtual-tour`, `/account` and `/post-property` rows), `docs/backend-gaps.md` (request R28: `/tours/create/*`, the tours-app registry entry, the `virtual_tour_url` fill rule, release order D12), `docs/quality.md` (section "2026-12-16 tours v2 P0"). Full lane gates on `e3550a2`, no dev server running: `pnpm lint` 0 problems; `pnpm typecheck` 0 errors, 0 warnings, 5 hints (889 files, none in lane files); `pnpm test` 174 files, 1279 passed, 1 skipped; `pnpm build` exit 0. e2e re-run of the committed T5 specs with the env override (proxy check 502): 10 passed, desktop and phone (D21). NOT-RUN: items 1 to 8; item 9 did not apply (the e2e ran).

- [x] Review fixes F1 to F3. Result: API sync (`573cf44`, D26); every tour frame has a sandbox (D24); `listingTourUrl` and `tour_id` for the property pages and both "Create 360 tour" guards (D25) (`a34190f`). New unit cases in `tourFrame.test.tsx` (30 of them failed on the old sources); new e2e tests `account: listings use the tour rule of the property pages for Create 360 tour` and `edit mode: a listing with a linked 360 tour gets no Create 360 tour link` (both failed on the old guards); the two Kuula checks in `property.spec.ts` now expect `OTHER_TOUR_SANDBOX`. Full lane gates on `a34190f`, no dev server running: `pnpm lint` 0 problems; `pnpm typecheck` 0 errors, 0 warnings, 5 hints (889 files); `pnpm test` 174 files, 1307 passed, 1 skipped; `pnpm build` exit 0. e2e with the env override (proxy check 502): 14 passed, desktop and phone. NOT-RUN: items 1 to 8, and a real Kuula tour under `OTHER_TOUR_SANDBOX` (live host and devices).
- [x] Second review fixes (web-ui#56). Result: a tour URL on `https://360ghar.com` or `https://www.360ghar.com` gets `SITE_ORIGIN_TOUR_SANDBOX`, with no `allow-same-origin` (D27, `23866fe`; 5 new unit cases failed on the old source). The redirect and self-navigation case was closed in round 2 (D27: the pages of this site refuse all framing). The plan interface, the placements, D8, D23, `docs/inventory.md` and `docs/backend-gaps.md` R28 now state the D24, D25 and D27 rules (`9a0cec7`). The e2e specs click each "Create 360 tour" link (the route answers 204, so nothing leaves the machine) and derive the store badges from the store URLs of the dev server (`3c4351c`). Gates on `3c4351c`, Node 22.23.4, no dev server running: `pnpm typecheck` 0 errors, 0 warnings, 5 hints; `pnpm lint` exit 0; `pnpm test` 174 files, 1315 passed, 1 skipped; `pnpm check:pseo` 0 errors, 91 warnings; `pnpm seo:schemas` pass; `pnpm build` (with `PUBLIC_AI_OWNER_TOOLS=true OG_FROM_API=true`) exit 0. e2e with the env override (proxy check 502): `account.spec.ts` and `post-property.spec.ts`, desktop and phone, 50 passed; `posts the payload` with `PUBLIC_TOURS_APP_STORE_URL` set for the dev server and the spec, 1 passed. NOT-RUN: a real Kuula tour under `OTHER_TOUR_SANDBOX`, and a 360ghar.com page in the frame in a real browser.

Each task ticks its line, adds a one-line result (gate counts, NOT-RUN items), and commits this file with its own paths.

## Decision Log

- **D1. No host allow list for tour frames.** (Still valid. D24 adds a sandbox for every host.) Every https `virtual_tour_url` still renders. Listing 75 has a live Kuula tour, and the e2e spec uses Kuula. The "allow list" in the goal is the iframe `allow` attribute (permissions), not a host filter.
- **D2. https only, applied once at the load boundary.** `withSafeTour` runs in `loadProperty` (`load.ts`) and `loadTour` (`loadTour.ts`), before `withDevTour`. So the gallery, the virtual tour page, `video=` (og), the JSON-LD `embedUrl` and the SEO text all see the same value. A URL that does not parse or is not https (for example `javascript:`) becomes null, which means "no tour". Listing cards from search are not changed: they show only a "360° tour" mark, never a frame.
- **D3. No CSP is added.** The site has none, so nothing blocks the frame, and a new site-wide CSP could break analytics, maps and video frames. A guard test fails if a later CSP or Permissions-Policy blocks `https://tours.360ghar.com` or the four features. The check helpers live in the test file, not in product code. If a builder changes headers, `src/lib/securityHeaders.ts`, `public/_headers` and `netlify.toml` change together.
- **D4. Sandbox only for the tours host.** (Superseded by D24: other hosts now get `OTHER_TOUR_SANDBOX`.) Tours embeds get the tours contract literals (`TOURS_EMBED_SANDBOX`, `TOUR_FRAME_ALLOW`, referrer policy). Other hosts keep today's frame (no sandbox), because their needs are unknown. The `allow` value for all hosts becomes the tours literal (same four features as today, new order). `360-tours/web/src/utils/embedCode.ts` is not changed (other lane, embed-parity rule).
- **D5. The tours app stays out of `APPS`.** `APP_KEYS` feeds the footer, `/app` and JSON-LD; the tours app has no store pages yet. Store links come from `PUBLIC_TOURS_APP_STORE_URL` and `PUBLIC_TOURS_PLAY_STORE_URL`. These are build-time values: a change needs a rebuild.
- **D6. Universal link only, plain anchor.** The web links to `https://api.360ghar.com/tours/create/{id|new}` with a plain `<a href>` in the same tab: universal links do not fire from script navigation. The deep-link origin is a constant, not `PUBLIC_API_BASE` (that is `/dev-api` in dev and empty in production). The web never uses `tours360://`.
- **D7. The create link shows when both store URLs are unset.** The backend fallback page handles a phone without the app. Only the store badges hide.
- **D8. Placements.** Account listings tab rows (`p.id`, only when the listing has no tour by `listingTourUrl` (D25), as a nudge link next to "Add photos"; not in the compact overview card), the empty listings state (`new`, as the `AcctState` `secondary` link), and the post-property success sheet (`done.id`, only when `listingTourUrl` gives no tour; D25). Not on `/list-property-free` (notice page under review). Not on `/property/:id` or `/property/:id/virtual-tour`: they are CDN-cached SSR pages with no owner identity. The CTA uses `.link` styles, so the sheet keeps its one `.btn-primary`.
- **D9. "Open in a new tab" for a tours embed goes to `/view/{tourId}`,** the full public viewer of the tours app, not the bare embed.
- **D10. No capture-mode or device decisions here.** This lane does not touch the capture mode (the M5 gate did not run).
- **D11. No custom analytics event.** PostHog autocapture already records link clicks with their `href`. A `track()` call just before a same-tab navigation is often lost, and the `AcctState` `secondary` link cannot carry a handler.
- **D12. No feature flag; release order instead.** The backend lane adds the tours entry to the deep-link registry in this phase. The site deploys by hand from `main` (`AGENTS.md` rule 7). Release precondition: the backend with `/tours/create/*` is live before this web change deploys. T6 writes this into `docs/backend-gaps.md`.
- **D13. Store URLs are checked by host.** `readToursStoreLinks` keeps only `https://apps.apple.com/...` and `https://play.google.com/...`, so a wrong env value hides the badge instead of linking somewhere else.
- **D14. The component file is `TourEmbed.tsx`, not `TourFrame.tsx` (review fix).** The disk is case-insensitive (macOS). With `tourFrame.ts` and `TourFrame.tsx` in one folder, `import { TourFrame } from './TourFrame'` resolves to `tourFrame.ts`, because TypeScript tries `.ts` before `.tsx`. The reviewer reproduced this with the repo's tsc 5.9.3: TS2305, TS1261 and TS1149. So `pnpm typecheck` fails in T1 and T2. The component export stays `TourFrame`. `tourFrame.ts` keeps its name, because the scans, the Astro `<script>` import and `tourFrame.test.tsx` use it. Do not rename the file back. No other new file name in this plan differs from an existing name only in case.
- **D15. The virtual tour page script calls `applyTourFrame` (review fix).** The `<script>` in `VirtualTourPage.astro` builds the iframe in the browser, so `renderToStaticMarkup` cannot test it, and the property e2e is NOT-RUN. The attribute logic (allow, referrer policy, title, full screen, and sandbox only for a tours embed; since D24, a sandbox for every URL) moves into the pure helper `applyTourFrame` in `tourFrame.ts`. T1 unit-tests it with a plain fake element. The script only creates the iframe, calls the helper and appends the iframe. A T2 source scan checks the call and checks that the page has no `sandbox` string of its own. The React component keeps `tourFrameAttrs` in JSX, because React sets the attributes itself.
- **D16. `applyTourFrame` writes `src` last (T1).** It sets the sandbox (tours embeds only), `allow`, `referrerPolicy`, `title` and `allowFullscreen` first, and `src` last. The result is the same for a frame that is not in the document yet. If a later caller passes a frame that is already in the document, the load that `src` starts already has the sandbox and the permissions. The tests check the calls and the values, not the order.

- **D17. Only the new-tab link changes to the tours viewer (T2).** `data-tour`, the `video=` og value and the JSON-LD `VideoObject` `embedUrl` keep the embed URL, because they name the frame source. The e2e spec also checks the new-tab link on `/virtual-tour`, and checks the `sandbox` attribute of a Kuula frame in the gallery and on `/virtual-tour` (before D24: no attribute; since D24: `OTHER_TOUR_SANDBOX`).

- **D18. Store links keep the trimmed env value (T3).** `readToursStoreLinks` returns the trimmed text, not the `href` that the URL parser makes, the same as `safeTourUrl`. The host check is an exact `hostname` match, so `apps.apple.com.evil.test` and `https://play.google.com@evil.test/` become null. The unit test of `TOURS_STORE_LINKS` checks only the shape (null or an accepted host), because a local `.env` can set the two vars.

- **D19. `ToursAppStores` also defaults `links` to `TOURS_STORE_LINKS` (T4).** The interface gives no default for its `links`. `CreateTourCta` passes its own `links` down, so its `links` prop controls its badges. Tests always pass `links`, because the default comes from the local `.env`. The badge anchors have no `data-store` or `data-app` attribute: `tests/e2e/app-page.spec.ts` counts `a[data-store]` for the apps in `APPS`, and the tours app is not in `APPS` (D5). A source scan in `CreateTour.test.tsx` checks that `CreateTour.tsx` has no click handler, no `track(` call and no `target=` (D11).

- **D20. Two guard assertions beyond the task list (T5).** `account: the overview shows ...` checks that the compact "Your listings" card has no "Create 360 tour" link. `edit mode: loads the listing and saves with PUT` checks the CTA link `.../tours/create/4242` on the edit sheet. So the e2e run proves both rules of D8: only the listings tab, and new and edit. The `posts the payload` test expects one link and no store list in the CTA, which holds only while `PUBLIC_TOURS_APP_STORE_URL` and `PUBLIC_TOURS_PLAY_STORE_URL` are unset for the dev server.

- **D21. T6 ran the T5 e2e tests again (T6).** T5 removed a temporary Maps counter after its last run, so nobody had run the committed spec files. T6 ran the same 5 tests on desktop and phone with the env override of the Validation section: 10 passed.

- **D22. Store badges are in the `/post-property` row of `docs/inventory.md` only (T6).** The T6 task text puts the store badge note on the `/account` row too. The account page shows only `CreateTourLink`, never `ToursAppStores`, so the `/account` row names the create link only.

- **D23. The backend request is R28 in the Requests table of `docs/backend-gaps.md` (T6).** R27 was the highest id. The row also records the `virtual_tour_url` fill rule (WS3), because without it `virtual_tour_url` stays empty for a tours tour (since D25 the property pages fall back to `tour_id`; the search cards do not).

- **D24. Every tour frame has a sandbox (review fix F1, supersedes D4).** The owner of a listing sets `virtual_tour_url` (`POST` and `PUT /properties` take any absolute URL), so a frame on another host can hold any https page. With no sandbox, that page could navigate 360ghar.com to a look-alike page after one user gesture in the frame. A host allow list (option a of the review) was not chosen: the hosts of live tours cannot be listed here without live API calls, and a wrong list hides real tours (listing 75 has a Kuula tour). So `tourFrameAttrs` and `applyTourFrame` give a host other than `tours.360ghar.com` the new `OTHER_TOUR_SANDBOX`: `allow-scripts allow-same-origin allow-popups allow-forms allow-orientation-lock allow-pointer-lock`. It has no `allow-top-navigation*` token. It has no `allow-popups-to-escape-sandbox` token (the review example had it): a window that escapes the sandbox holds a handle to the frame and could navigate this page. The two lock tokens let 360 viewers lock the screen orientation (VR mode) and the pointer (mouse look); they do not let the frame navigate. `TOURS_EMBED_SANDBOX` is not changed (embed parity). `sandbox` in `TourFrameAttrs` is now `string`, not `string | null`, and `applyTourFrame` always makes one `setAttribute('sandbox', ...)` call. The `allow` value (fullscreen, xr-spatial-tracking, accelerometer, gyroscope) for all hosts was the same before this lane (`Gallery.tsx` and `VirtualTourPage.astro` at `f90475d`); Kuula needs the sensors, so it stays. A real Kuula tour under the new sandbox is not checked (NOT-RUN).

- **D25. One tour rule, `listingTourUrl`, with `tour_id` (review fixes F2 and F3).** Since 2026-11-29 the backend sets `tour_id` and `tour_cover_pano_url` through `attach_tour_links` on `GET /properties/me`, the list routes and the detail route, for a linked, public, published tour. The `virtual_tour_url` fill rule (R28) is not on the backend yet. `listingTourUrl(p)` in `tourFrame.ts` gives the tour that the site shows: a safe (`https:`) `virtual_tour_url` first, else `https://tours.360ghar.com/embed/{tour_id}` when `tour_id` matches `/^[A-Za-z0-9_-]{1,64}$/` (`toursEmbedUrl`), else null. `withSafeTour` uses it, so `loadProperty` and `loadTour` show such a tour. The "Create 360 tour" guards in `Account.tsx` (My listings) and `PostProperty.tsx` (success sheet) use it too, so the nudges and the property pages agree (an `http://` URL is "no tour" on both). `POST` and `PUT /properties` do not run `attach_tour_links`, so `done.tour_id` is always null; the edit sheet uses `done.tour_id ?? existing.data?.tour_id`. Search cards still read `virtual_tour_url` only (D2); `backend-gaps.md` R28 records this.

- **D26. API contract sync (review fix F2).** `openapi/openapi.json` is now `360ghar-backend/docs/openapi.json` at `5fd27e3`, and `src/lib/api/schema.d.ts` is regenerated (`pnpm api:types`). The diff is additive: `tour_id` and `tour_cover_pano_url` on `Property` and `PropertyDetail`, the AI job list and the stale flatmate pause route. Lint, typecheck and the unit tests passed on the sync commit before any code change.
- **D27. No allow-same-origin for a tour URL on this site, and no page of this site in a frame (second and third review, web-ui#56 F3 and round 2 N4).** `X-Frame-Options: SAMEORIGIN` (`src/lib/securityHeaders.ts`) let a 360ghar.com page load in the tour frame, and an owner can set `virtual_tour_url` to such a page. With `allow-scripts`, `allow-same-origin` and the origin of the page, the frame can remove its own sandbox through the parent document. So a URL whose origin is in `SITE_ORIGINS` (`https://360ghar.com`, `https://www.360ghar.com`) gets `SITE_ORIGIN_TOUR_SANDBOX`: the `OTHER_TOUR_SANDBOX` tokens less `allow-same-origin`. Other hosts keep `allow-same-origin`, because 360 viewers (Kuula) need their own origin for storage and requests. `TOURS_EMBED_SANDBOX` is not changed (embed parity). A preview origin (for example `*.workers.dev`) is not in `SITE_ORIGINS`.
  The URL check does not see a redirect. A URL on another host can redirect the frame (3xx), or its script can navigate the frame, to a page on this site, which then loads with `allow-same-origin`. Two fixes were possible: remove `allow-same-origin` from `OTHER_TOUR_SANDBOX` for all hosts (needs a real Kuula check, NOT-RUN), or make the pages of this site refuse all framing.
  Decision (2026-12-22, coordinator): the second fix. `OTHER_TOUR_SANDBOX` does not change. `SECURITY_HEADERS` and the `/*` blocks of `public/_headers` and `netlify.toml` now send `X-Frame-Options: DENY` and `Content-Security-Policy: frame-ancestors 'none'`. The middleware sets them on each Worker (SSR) response, and `public/_headers` sets them on each static file, prerendered pages too. Before the change, the pages already sent `SAMEORIGIN`, so no other origin could frame them: partners see no change. The one exception is `/blueprint3d/*`, which the design blueprint tool frames (`Blueprint.tsx:9`). Its `public/_headers` block removes the two values of `/*` with `! ` and sets `SAMEORIGIN` and `frame-ancestors 'self'` (`SAME_ORIGIN_FRAME_HEADERS`). That folder is static three.js code: it reads no URL input and has no message listener. Netlify has no operator that removes a header of `/*`, so on a Netlify rollback the blueprint frame is blocked. Check before the change: a grep of `src` found five frames: the blueprint (own static page), Google Maps, YouTube or Vimeo, the tour frame, and a non-file video URL. Only the blueprint is an own page by design; the tour and video URLs come from listing data. Checks after the change: `securityHeaders.test.ts` pins the values (two of its cases failed on the old headers). `wrangler dev` on the build gave one `DENY` and one `frame-ancestors 'none'` for `/` (Worker), `/account`, `/forgot-password`, `/check-fake-listing`, an `/_astro/` file and a 404, and `SAMEORIGIN` and `frame-ancestors 'self'` for `/blueprint3d/index.html`, `/blueprint3d/` and `/blueprint3d/js/example.js`. In Chrome, `/design-blueprint` loaded the blueprint frame (ready message, two canvases), and frames of `/`, `/account` and `/forgot-password` were blocked.

## Surprises

- **T1.** `renderToStaticMarkup` keeps the React prop case for two iframe attributes: it writes `referrerPolicy="..."` and `allowFullScreen=""`, not lower case. HTML attribute names are not case-sensitive, so the markup is correct. The `TourFrame` tests match these two names without case.
- **T1.** The site has no CSP, so the CSP and Permissions-Policy guards in `securityHeaders.test.ts` pass on the real headers without their block branches. The test file also runs the helpers on synthetic policies (for example `frame-src 'self'`, `gyroscope=(self)`), so that the guards can fail. The CSP helper follows CSP3 for scheme upgrade (`http://tours.360ghar.com` allows the https frame) and for path sources.
- **T5.** `pnpm dev` (astro 7.4.4) starts the dev server as a detached process: the log prints `Dev server running at http://127.0.0.1:4321 (pid N)` and the `pnpm` process exits. Stop it with `pnpm exec astro dev stop`, not by a kill of the `pnpm` PID. The server binds `127.0.0.1`; Playwright `http://localhost:4321` reaches it.
- **T5.** The Maps check used a temporary `page.route(/maps\.googleapis\.com/)` counter that aborted the requests, so nothing left the machine. It counted 0 requests in each run. The counter is not in the commit.
- **T6.** `pnpm build` prerenders `/faq`, which reads `GET /api/v1/faqs/public` at build time. `API_ORIGIN=http://127.0.0.1:9 pnpm build` still inlines `https://api.360ghar.com` as the server origin: the `.env` value wins for this variable that has no `PUBLIC_` prefix. So the T6 build read the public FAQ list from production (read-only GET; `/faq` has 14 questions, prerendered in 773 ms). The dev proxy in `astro.config.mjs` reads `process.env.API_ORIGIN`, so the shell override does work for `pnpm dev` (proxy check 502).
