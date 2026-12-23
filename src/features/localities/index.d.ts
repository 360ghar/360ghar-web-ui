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
