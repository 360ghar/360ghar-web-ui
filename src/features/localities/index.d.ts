declare module 'virtual:locality-index' {
  const index: {
    full: Record<string, number>;
    bare: Record<string, number>;
    places: [string, string, string, string][];
  };
  export default index;
}

declare module 'virtual:locality-overview' {
  const rows: { groups: number[][]; places: (import('./slugs').Locality & { neighbors: number[] })[] };
  export default rows;
}

declare module 'virtual:locality-pilot' {
  export const places: Record<string, { locality?: string; q?: string }>;
  export const year: number;
}
