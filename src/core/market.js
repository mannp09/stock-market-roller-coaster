/** The year as numbers: two indexes, about 500 companies, one column for each trading day. No page in here. */

const TENTH = 655350; // weights are stored as 16-bit numbers where 65535 is 10%

/**
 * @param {object} json data/market.json
 * @param {ArrayBuffer} buffer data/companies.bin
 */
export function readMarket(json, buffer) {
  const days = json.days.length;
  const rows = json.companies.length * days;
  if (buffer.byteLength !== rows * 8) throw new Error('The two data files do not match');
  const growth = new Float32Array(buffer, 0, rows);
  const size = new Uint16Array(buffer, rows * 4, rows);
  const equal = new Uint16Array(buffer, rows * 6, rows);
  const companies = json.companies.map(([ticker, name, sector], row) => ({ ticker, name, sector, row }));
  return { ...json, companies, count: days, growth, weights: { size, equal }, lines: { size: json.size, equal: json.equal } };
}

const at = (market, row, day) => row * market.count + day;

/** A company's weight in an index at a day's close, 0 to 1. */
export const weight = (market, kind, row, day) => market.weights[kind][at(market, row, day)] / TENTH;

/** Growth since the company joined, or NaN on days it was not in the index. */
export const grown = (market, row, day) => market.growth[at(market, row, day)];

/** Percent change of an index between two closes. */
export function change(market, kind, from, to) {
  const line = market.lines[kind];
  return ((1 + line[to] / 100) / (1 + line[from] / 100) - 1) * 100;
}

/**
 * What every company did to both indexes between two closes.
 *
 * Each day a company moves an index by its weight the night before times its own move. Adding those up,
 * each scaled by where the index already stood, gives points that sum to the index's change exactly.
 * @returns {{rows: object[], total: {size: number, equal: number}}} in percentage points
 */
export function explain(market, from, to) {
  const { count, growth, weights, companies } = market;
  const kinds = ['size', 'equal'];
  const level = { size: new Float64Array(count), equal: new Float64Array(count) };
  const sums = { size: new Float64Array(count), equal: new Float64Array(count) };
  const move = (i) => (growth[i - 1] > 0 && growth[i] > 0 ? growth[i] / growth[i - 1] - 1 : 0);
  for (const { row } of companies) {
    for (let day = from + 1; day <= to; day++) {
      const i = at(market, row, day);
      const m = move(i);
      for (const kind of kinds) sums[kind][day] += (weights[kind][i - 1] / TENTH) * m;
    }
  }
  for (const kind of kinds) {
    level[kind][from] = 1;
    for (let day = from + 1; day <= to; day++) level[kind][day] = level[kind][day - 1] * (1 + sums[kind][day]);
  }
  const rows = [];
  for (const company of companies) {
    const points = { size: 0, equal: 0 };
    let first = -1;
    let last = -1;
    for (let day = from; day <= to; day++) {
      const i = at(market, company.row, day);
      if (!(growth[i] > 0)) continue;
      if (first < 0) first = day;
      last = day;
      if (day === from) continue;
      const m = move(i);
      for (const kind of kinds) points[kind] += (weights[kind][i - 1] / TENTH) * m * level[kind][day - 1] * 100;
    }
    if (first < 0 || first === last) continue;
    rows.push({
      ...company,
      first,
      last,
      whole: first === from && last === to, // in the index for all of it
      move: (grown(market, company.row, last) / grown(market, company.row, first) - 1) * 100,
      size: weight(market, 'size', company.row, first) * 100,
      equal: weight(market, 'equal', company.row, first) * 100,
      points,
      gap: points.size - points.equal,
    });
  }
  return { rows, total: { size: (level.size[to] - 1) * 100, equal: (level.equal[to] - 1) * 100 } };
}

/** The combined weight of the biggest companies at a close, in percent. */
export function topWeight(market, day, n = 10) {
  return market.companies.map(({ row }) => weight(market, 'size', row, day)).sort((a, b) => b - a).slice(0, n)
    .reduce((sum, w) => sum + w, 0) * 100;
}

/** Add rows up by sector. Weights are the ones at the start, so a company that joined later adds points but no weight. */
export function bySector(rows, from) {
  const sectors = new Map();
  for (const row of rows) {
    const s = sectors.get(row.sector) ?? { sector: row.sector, size: 0, equal: 0, points: { size: 0, equal: 0 }, gap: 0, count: 0 };
    s.count += 1;
    if (row.first === from) {
      s.size += row.size;
      s.equal += row.equal;
    }
    s.points.size += row.points.size;
    s.points.equal += row.points.equal;
    s.gap += row.gap;
    sectors.set(row.sector, s);
  }
  return [...sectors.values()];
}
