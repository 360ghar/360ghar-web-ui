/** Hand-cut paper edges. The same seed always gives the same edge, so server and client render the same shape. */

/** mulberry32: small, fast, deterministic. */
export function rng(seed: number | string): () => number {
  let a = typeof seed === 'number' ? seed : hash(seed);
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * A torn or cut top edge for a full-width band, as an SVG path in a
 * `width` x `height` box. The band is filled below the edge.
 */
export function cutBandPath(seed: number | string, width = 1440, height = 24, segments = 36): string {
  const rand = rng(seed);
  const step = width / segments;
  let d = `M0 ${height}`;
  for (let i = 0; i <= segments; i += 1) {
    const x = r2(Math.min(width, i * step + (i > 0 && i < segments ? (rand() - 0.5) * step * 0.5 : 0)));
    const y = r2(height * 0.25 + rand() * height * 0.55);
    d += ` L${x} ${y}`;
  }
  d += ` L${width} ${height} Z`;
  return d;
}
