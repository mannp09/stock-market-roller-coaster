/**
 * Stack circles on a beam: each one lands as low as it can at its own spot without touching another.
 * @param {{x: number, r: number}[]} items
 * @returns {Float64Array} the height of each circle's middle above the beam
 */
export function pile(items) {
  const y = new Float64Array(items.length);
  const order = items.map((_, i) => i).sort((a, b) => items[b].r - items[a].r);
  const placed = [];
  for (const i of order) {
    const { x, r } = items[i];
    const near = placed.filter((j) => Math.abs(items[j].x - x) < items[j].r + r);
    const tries = [r, ...near.map((j) => y[j] + Math.sqrt((items[j].r + r) ** 2 - (items[j].x - x) ** 2))].sort((a, b) => a - b);
    y[i] = tries.find((t) => t >= r - 1e-9 && near.every((j) => Math.hypot(items[j].x - x, y[j] - t) >= items[j].r + r - 1e-6)) ?? tries.at(-1);
    placed.push(i);
  }
  return y;
}
