/**
 * RERA project-intelligence shapes for `/api/v1/data-hub`, taken from the generated
 * backend contract (`src/lib/api/schema.d.ts`). Do not write DTOs by hand: run
 * `pnpm api:sync && pnpm api:types` after the backend spec changes.
 *
 * Field names are the wire names, verbatim: do not rename them here.
 *
 * Two fields are deliberately absent from the API and must not be invented:
 * a person's contact details, and a bank account number.
 */
import type { components, operations } from '@/lib/api/schema';

type S = components['schemas'];

/** One row of a project list, a map, a developer's portfolio or a watchlist. */
export type ProjectSummary = S['ProjectSummaryResponse'];

/** One price observation. `source` says whether it was declared at launch, filed, or derived. */
export type PricePoint = S['PricePointResponse'];

/** One question and its answer, as filed with the authority. */
export type ProjectFaqItem = S['FaqItemResponse'];

/** A project with every sub-record the detail route returns. */
export type ProjectDetail = S['ProjectDetailResponse'];

/** A developer with the dossier and the score behind it. */
export type DeveloperDetail = S['DeveloperDetailResponse'];

/**
 * A micro-market with its price level and stage mix. `stage_breakdown` is a map of
 * stage name to project count, not a list of rows.
 */
export type MicroMarketDetail = S['MicroMarketDetailResponse'];

/** One city's reading for one day. */
export type MarketPulse = S['MarketPulseResponse'];

/** A project as a point on a map. */
export type ProjectMapPoint = S['ProjectMapPointResponse'];

/** A saved project. `alert_prefs` is free-form and is shown as stored. */
export type WatchlistItem = S['WatchlistItemResponse'];

/** The bounding box `/map/projects` is queried with: the route's own four query keys. */
export type MapBounds = NonNullable<operations['list_map_projects_api_v1_data_hub_map_projects_get']['parameters']['query']>;
