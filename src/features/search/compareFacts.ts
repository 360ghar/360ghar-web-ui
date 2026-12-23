/** Highlight every tied winner, only when there are different known values.
 * Do not compare amounts paid over different periods. A zero age or count is
 * meaningful, whereas the API also uses zero as an unlisted price.
 */
export function bestIndices(values: (number | null | undefined)[], direction: 'min' | 'max', monetary = false) {
  const known = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && (monetary ? v > 0 : v >= 0));
  if (new Set(known).size < 2) return new Set<number>();
  const target = direction === 'min' ? Math.min(...known) : Math.max(...known);
  return new Set(values.flatMap((v, i) => (v === target ? [i] : [])));
}
