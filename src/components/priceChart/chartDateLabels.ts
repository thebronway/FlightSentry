/**
 * Picks which checks get a date label under the chart: one per new date, skipping
 * any that would overlap. The first and last checks are always labelled.
 */
export function selectDateLabelIndices(
  dateLabels: string[],
  xCoords: number[],
  minSpacing = 44
): Set<number> {
  const selected = new Set<number>();
  if (dateLabels.length === 0) return selected;

  const last = dateLabels.length - 1;
  selected.add(0);
  selected.add(last);

  let previousX = xCoords[0];
  for (let i = 1; i < last; i++) {
    if (dateLabels[i] === dateLabels[i - 1]) continue;
    if (xCoords[i] - previousX < minSpacing || xCoords[last] - xCoords[i] < minSpacing) continue;
    selected.add(i);
    previousX = xCoords[i];
  }

  return selected;
}
