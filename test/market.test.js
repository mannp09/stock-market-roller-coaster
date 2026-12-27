import assert from 'node:assert/strict';
import test from 'node:test';
import { bySector, change, explain, grown, readMarket, topWeight, weight } from '../src/core/market.js';
import { PERIODS } from '../src/content/events.js';
import { buffer, json, market, on } from './data.js';

const last = market.count - 1;
const row = (ticker) => market.companies.find((c) => c.ticker === ticker).row;
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what ?? ''} ${a} is not within ${by} of ${b}`);

test('every day is a weekday, in order, from the last close of 2025', () => {
  assert.equal(market.days[0], '2025-12-31');
  market.days.forEach((day, i) => {
    const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
    assert.ok(weekday > 0 && weekday < 6, `${day} is a weekend`);
    if (i) assert.ok(day > market.days[i - 1], `${day} is out of order`);
  });
  for (const holiday of ['2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26']) assert.equal(on(holiday), -1, holiday);
});

test('the S&P 500 matches closes that were reported in the news', () => {
  const start = 6845.5;
  for (const [day, close] of [['2026-03-30', 6343.72], ['2026-10-06', 7818.93], ['2026-11-05', 7353.73], ['2026-11-20', 6910.39], ['2026-12-15', 6893.46], ['2026-12-24', 7430.93]]) {
    near(start * (1 + market.size[on(day)] / 100), close, 0.5, day);
  }
});

test('about 500 companies are in the index every day, and their weights add up', () => {
  for (let day = 0; day <= last; day++) {
    const held = market.companies.filter((c) => grown(market, c.row, day) > 0);
    assert.ok(held.length >= 497 && held.length <= 503, `${held.length} on ${market.days[day]}`);
    for (const kind of ['size', 'equal']) near(held.reduce((s, c) => s + weight(market, kind, c.row, day), 0), 1, 0.002, `${kind} ${market.days[day]}`);
  }
});

test('the companies rebuild both indexes on every single day', () => {
  for (const [kind, most] of [['size', 0.04], ['equal', 0.13]]) {
    for (let day = 1; day <= last; day++) near(explain(market, 0, day).total[kind], market.lines[kind][day], most, `${kind} ${market.days[day]}`);
  }
});

test('points add up for every stretch of the year', () => {
  for (const { id, from, to } of PERIODS) {
    const [a, b] = [on(from), on(to)];
    assert.ok(a >= 0 && b > a, id);
    const { rows, total } = explain(market, a, b);
    for (const kind of ['size', 'equal']) {
      near(rows.reduce((s, r) => s + r.points[kind], 0), total[kind], 1e-9, `${id} rows`);
      near(total[kind], change(market, kind, a, b), 0.2, `${id} index`);
    }
    const sectors = bySector(rows, a);
    assert.equal(sectors.length, 11);
    for (const kind of ['size', 'equal']) {
      near(sectors.reduce((s, x) => s + x[kind], 0), 100, 0.3, `${id} sector weights`); // one company can leave after the first day
      near(sectors.reduce((s, x) => s + x.points[kind], 0), total[kind], 1e-9, `${id} sector points`);
    }
  }
});

test('the story on the page is what the data says', () => {
  near(change(market, 'size', 0, last), 8.55, 0.01);
  near(change(market, 'equal', 0, last), 13.75, 0.01);
  near(topWeight(market, 0), 40.7, 0.1);
  const { rows } = explain(market, 0, last);
  const find = (t) => rows.find((r) => r.ticker === t);
  near(find('NVDA').gap, -1.78, 0.01);
  near(find('AAPL').gap, 1.78, 0.01);
  const best = [...rows].filter((r) => r.whole).sort((a, b) => b.move - a.move)[0];
  assert.equal(best.ticker, 'MRNA');
});

test('a company that is not in the index yet has no growth and no weight', () => {
  const late = market.companies.find((c) => !(grown(market, c.row, 0) > 0));
  assert.ok(late);
  assert.equal(weight(market, 'size', late.row, 0), 0);
  assert.ok(Number.isNaN(grown(market, late.row, 0)));
  near(grown(market, row('AAPL'), 0), 1, 1e-6);
});

test('files that do not belong together are refused', () => {
  assert.throws(() => readMarket(json, buffer.slice(8)));
});
