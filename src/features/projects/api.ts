/**
 * Project intelligence API: fetchers for `/api/v1/data-hub` (projects, developers,
 * micro-markets, market pulse, the map, and the watchlist).
 *
 * The same fetchers run on the server (page 1, wrapped in `safe`) and in islands,
 * so both render the same data. `safe` and `Loaded` follow `data-hub/api.ts`, and a
 * `Loaded` from here passes straight to `stateOf`/`settle` in `data-hub/route.ts`.
 *
 * Every call goes through the typed client, so a path, a query name or a body is
 * checked against `src/lib/api/schema.d.ts` at build time.
 */
import { api, call } from '@/lib/api/client';
import { ApiError, networkError } from '@/lib/api/errors';
import { collectPages } from '@/lib/api/pages';
import type {
  DeveloperDetail,
  MapBounds,
  MarketPulse,
  MicroMarketDetail,
  ProjectDetail,
  ProjectMapPoint,
  ProjectSummary,
  WatchlistItem,
} from './types';

export type {
  DeveloperDetail,
  MapBounds,
  MarketPulse,
  MicroMarketDetail,
  PricePoint,
  ProjectDetail,
  ProjectFaqItem,
  ProjectMapPoint,
  ProjectSummary,
  WatchlistItem,
} from './types';

export type Loaded<T> = { data: T; error: null } | { data: null; error: ApiError };

/** Server helper: runs a fetcher and never throws. */
export async function safe<T>(fn: () => Promise<T>): Promise<Loaded<T>> {
  try {
    return { data: await fn(), error: null };
  } catch (error) {
    return { data: null, error: error instanceof ApiError ? error : networkError(error) };
  }
}

/**
 * Every project, page by page, for a caller that needs the whole set rather than
 * page 1 — today the sitemap, which lists the project detail pages. Those pages
 * are indexable and no other enumerator exists: the backend has no export route,
 * so the list API is paged.
 */
export function allProjects(): Promise<ProjectSummary[]> {
  return collectPages((cursor) =>
    call(api.GET('/api/v1/data-hub/projects', { params: { query: { limit: 100, ...(cursor ? { cursor } : {}) } } })),
  );
}

export function project(slug: string): Promise<ProjectDetail> {
  return call(api.GET('/api/v1/data-hub/projects/{slug}', { params: { path: { slug } } }));
}

export function developer(slug: string): Promise<DeveloperDetail> {
  return call(api.GET('/api/v1/data-hub/developers/{slug}', { params: { path: { slug } } }));
}

export function microMarket(city: string, slug: string): Promise<MicroMarketDetail> {
  return call(api.GET('/api/v1/data-hub/micro-markets/{city}/{slug}', { params: { path: { city, slug } } }));
}

/**
 * One reading per city, the latest for each. The route is not paginated: it answers
 * with a bare array and takes no `limit` or `cursor`.
 */
export function marketPulse(city: string | null = null): Promise<MarketPulse[]> {
  return call(api.GET('/api/v1/data-hub/market-pulse', { params: { query: { city } } }));
}

/** Every city's latest reading, for the page. */
export function allMarketPulse(): Promise<MarketPulse[]> {
  return marketPulse(null);
}

/** The points inside a bounding box, for the discovery overlay. The route caps the count itself. */
export function mapProjects(bounds: MapBounds): Promise<ProjectMapPoint[]> {
  return call(api.GET('/api/v1/data-hub/map/projects', { params: { query: bounds } }));
}

/**
 * The window the discovery page loads with: Gurugram and its growth corridors.
 * It is the first box, not the only one: when the visitor zooms, the overlay
 * sends its own box back through `mapProjects`.
 */
export const DEFAULT_BOUNDS: MapBounds = { min_lat: 28.28, min_lng: 76.82, max_lat: 28.56, max_lng: 77.2 };

export function addToWatchlist(body: { project_id: number; notes?: string | null }): Promise<WatchlistItem> {
  return call(api.POST('/api/v1/data-hub/watchlist', { body }));
}

/** The signed-in account's watchlist. One bare array: the route is not paginated. */
export function watchlist(): Promise<WatchlistItem[]> {
  return call(api.GET('/api/v1/data-hub/watchlist'));
}

/** The route answers 204, so the typed client returns `undefined`, which `void` accepts. */
export function removeFromWatchlist(projectId: number): Promise<void> {
  return call(api.DELETE('/api/v1/data-hub/watchlist/{project_id}', { params: { path: { project_id: projectId } } }));
}
