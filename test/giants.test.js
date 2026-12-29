import assert from 'node:assert/strict';
import test from 'node:test';
import { between, legAt, legs, milestones } from '../src/core/depth.js';
import { atSeat, dayMove, seatGiants } from '../src/core/giants.js';
import { grown, weight } from '../src/core/market.js';
import { smooth } from '../src/core/track.js';
import { market, on } from './data.js';

const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not within ${by} of ${b}`);
const giants = { count: market.count, rows: market.companies.map((c) => c.row), heft: (row, day) => weight(market, 'size', row, day), grown: (row, day) => grown(market, row, day) };
const row = (ticker) => market.companies.find((c) => c.ticker === ticker).row;

test('the balls are the biggest companies of every day, one seat each', () => {
  for (const seats of [6, 8, 10]) {
    const plan = seatGiants(giants, seats);
    for (let day = 0; day < market.count; day++) {
      const sitting = [...plan.slice(day * seats, (day + 1) * seats)];
      assert.equal(new Set(sitting).size, seats);
      const smallest = Math.min(...sitting.map((r) => giants.heft(r, day)));
      assert.ok(smallest > 0);
      for (const r of giants.rows) if (!sitting.includes(r)) assert.ok(giants.heft(r, day) <= smallest * 1.06 + 1e-9, `${market.companies[r].name} on ${market.days[day]}`);
    }
  }
});

test('a ball stands exactly on its number at every close', () => {
  const plan = seatGiants(giants, 10);
  for (let day = 1; day < market.count; day++) {
    for (let seat = 0; seat < 10; seat++) {
      const ball = atSeat(giants, plan, seat, day);
      assert.equal(ball.row, plan[day * 10 + seat]);
      near(ball.move, dayMove(giants.grown, ball.row, day), 1e-9);
      near(ball.heft, giants.heft(ball.row, day), 1e-9);
    }
  }
});

test('the move of a day matches the ones reported', () => {
  near(dayMove(giants.grown, row('NVDA'), on('2026-11-23')), 31.5, 0.1);
  assert.ok(Number.isNaN(dayMove(giants.grown, row('NVDA'), 0)));
});

test('the falls and climbs begin and end where the page says', () => {
  const list = legs(market.size, 5);
  assert.deepEqual(list.map((l) => market.days[l.to]), ['2026-01-27', '2026-03-30', '2026-10-06', '2026-11-20', '2026-12-03', '2026-12-15', '2026-12-24']);
  assert.equal(list[0].from, 0);
  list.forEach((leg, i) => { if (i) assert.equal(leg.from, list[i - 1].to); });
  near(between(market.size[on('2026-01-27')], market.size[on('2026-03-30')]), -9.1, 0.05);
  near(between(market.size[on('2026-10-06')], market.size[on('2026-11-20')]), -11.6, 0.05);
  assert.equal(legAt(list, 0), null);
  assert.equal(legAt(list, on('2026-03-30')).up, false); // the low belongs to the fall
  assert.equal(legAt(list, on('2026-03-31')).up, true);
});

test('no close goes past the turning point a wall is measured from', () => {
  for (const kind of ['size', 'equal']) {
    const line = market.lines[kind];
    for (const leg of legs(line, 5)) {
      if (!leg.from) continue; // the first one is measured from the start of the year, not from a turn
      const inside = line.slice(leg.from, leg.to + 1);
      if (leg.up) assert.equal(Math.min(...inside), line[leg.from]);
      else assert.equal(Math.max(...inside), line[leg.from]);
    }
  }
});

test('each number beside the track stands where the track passes it', () => {
  const line = smooth(market.size);
  let count = 0;
  for (const leg of legs(market.size, 5)) {
    for (const mark of milestones(line, leg, 3)) {
      near(between(line.at(leg.from), line.at(mark.day)), mark.change, 0.12);
      count++;
    }
  }
  assert.ok(count > 12);
});
