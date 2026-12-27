import { bySector, change, explain, topWeight } from '../core/market.js';
import { NAMES } from './colors.js';
import { date, el, percent, points, signed, tone } from './format.js';

const $ = (id) => document.getElementById(id);

/** The numbers for one stretch of the year. */
export function study(market, period) {
  const from = market.days.indexOf(period.from);
  const to = market.days.indexOf(period.to);
  const { rows } = explain(market, from, to);
  const totals = { size: change(market, 'size', from, to), equal: change(market, 'equal', from, to) };
  const ten = [...rows].filter((r) => r.first === from).sort((a, b) => b.size - a.size).slice(0, 10);
  const sum = (kind) => ten.reduce((s, r) => s + r.points[kind], 0);
  const stayed = rows.filter((r) => r.whole);
  return {
    from, to, rows, totals, ten, stayed,
    top: topWeight(market, from),
    tenEqual: ten.reduce((s, r) => s + r.equal, 0),
    tenPoints: { size: sum('size'), equal: sum('equal') },
    up: stayed.filter((r) => r.move > 0).length,
    down: stayed.filter((r) => r.move < 0).length,
  };
}

/** Two bars from a shared zero, one to the left for losses and one to the right for gains. */
function bar(value, most, kind) {
  const wide = `${(Math.abs(value) / most) * 50}%`;
  const fill = el('i', { class: kind });
  fill.style.width = wide;
  fill.style[value < 0 ? 'right' : 'left'] = '50%';
  return el('div', { class: 'track' }, fill);
}

export function showReasons(market, s, period, onPick) {
  const lead = s.totals.size - s.totals.equal;
  const front = lead > 0 ? 'size' : 'equal';
  $('totals').replaceChildren(
    ...['size', 'equal'].map((kind) => el('div', {}, el('dt', {}, el('i', { class: `dot ${kind}` }), NAMES[kind]), el('dd', {}, percent(s.totals[kind])))),
    el('div', {}, el('dt', {}, `${NAMES[front]} Ahead By`), el('dd', {}, points(Math.abs(lead)).replace(/^\+/, ''))),
    el('div', {}, el('dt', {}, 'Went Up'), el('dd', {}, `${s.up} of ${s.stayed.length}`)),
  );
  $('period-dates').textContent = period.id === 'year'
    ? `From the last close of 2025 to ${date(period.to)}, 2026.`
    : `${date(period.from)} to ${date(period.to)}, 2026.`;

  // Who the points came from.
  const rest = { size: s.totals.size - s.tenPoints.size, equal: s.totals.equal - s.tenPoints.equal };
  const most = Math.max(...['size', 'equal'].flatMap((k) => [Math.abs(s.tenPoints[k]), Math.abs(rest[k])]));
  $('split').replaceChildren(...[['The Ten Biggest', s.tenPoints], ['Everyone Else', rest]].map(([name, values]) => el('div', { class: 'pair' },
    el('h4', {}, name),
    ...['size', 'equal'].map((kind) => el('div', { class: 'row' }, el('span', {}, NAMES[kind]), bar(values[kind], most, kind), el('b', {}, signed(values[kind])))),
  )));
  $('split-text').textContent = `The ten biggest companies were ${s.top.toFixed(0)}% of the S&P 500 and ${s.tenEqual.toFixed(0)}% of equal weight. ${sentence(s, rest)}`;

  $('ten').replaceChildren(...s.ten.map((r) => el('li', {}, el('button', { type: 'button', onclick: () => onPick(r.row) },
    el('span', {}, r.name), el('small', {}, `${r.size.toFixed(1)}%`), el('span', { class: tone(r.move) }, percent(r.move))))));

  // Companies that pushed the two apart.
  const ranked = [...s.rows].sort((a, b) => a.gap - b.gap);
  const sides = [['size', ranked.slice(-7).reverse()], ['equal', ranked.slice(0, 7)]];
  const widest = Math.max(...sides.flatMap(([, list]) => list.map((r) => Math.abs(r.gap))));
  $('pushers').replaceChildren(...sides.map(([kind, list]) => el('div', {},
    el('h4', {}, el('i', { class: `dot ${kind}` }), `Helped ${NAMES[kind]}`),
    ...list.map((r) => {
      const fill = el('i', { class: kind });
      fill.style.width = `${(Math.abs(r.gap) / widest) * 100}%`;
      return el('button', { class: 'pusher', type: 'button', onclick: () => onPick(r.row) },
        el('span', {}, r.name), el('em', { class: tone(r.move, 0) }, percent(r.move, 0)), el('div', { class: 'meter' }, fill), el('b', {}, Math.abs(r.gap).toFixed(2)));
    }),
  )));

  // Sectors.
  const sectors = bySector(s.rows, s.from).sort((a, b) => b.size - a.size);
  const heavy = Math.max(...sectors.flatMap((x) => [x.size, x.equal]));
  $('sectors').replaceChildren(...sectors.map((x) => el('tr', {},
    el('th', { scope: 'row' }, x.sector),
    el('td', { class: 'weights' }, ...['size', 'equal'].map((kind) => {
      const fill = el('i', { class: kind });
      fill.style.width = `${(x[kind] / heavy) * 100}%`;
      return el('div', { class: 'meter' }, fill, el('small', {}, `${x[kind].toFixed(0)}%`));
    })),
    el('td', { class: 'num' }, signed(x.points.size)),
    el('td', { class: 'num' }, signed(x.points.equal)),
  )));
}

function sentence(s, rest) {
  const added = (v) => `${v < 0 ? 'took away' : 'added'} ${Math.abs(v).toFixed(1)}`;
  return `They ${added(s.tenPoints.size)} points ${s.tenPoints.size < 0 ? 'from' : 'to'} the S&P 500. Everyone else ${added(rest.size)}.`;
}
