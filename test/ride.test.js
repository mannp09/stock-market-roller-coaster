import assert from 'node:assert/strict';
import test from 'node:test';
import { pile } from '../src/core/pile.js';
import { DAY, PERCENT, lane, layTrack, smooth } from '../src/core/track.js';
import { CHASE, SIDE, VIEWS, frame, pace, viewAt } from '../src/core/zoom.js';
import { market } from './data.js';

test('both tracks pass through every close', () => {
  for (const kind of ['size', 'equal']) {
    const track = layTrack(market.lines[kind], kind);
    market.lines[kind].forEach((value, day) => {
      const p = track.at(day);
      assert.ok(Math.abs(p.y - value * PERCENT) < 1e-9);
      assert.equal(p.x, day * DAY);
    });
  }
});

test('between two closes the track never goes above or below them', () => {
  for (const kind of ['size', 'equal']) {
    const values = market.lines[kind];
    const line = smooth(values);
    for (let day = 0; day < values.length - 1; day++) {
      const [low, high] = [Math.min(values[day], values[day + 1]), Math.max(values[day], values[day + 1])];
      for (let u = 0.05; u < 1; u += 0.05) {
        const v = line.at(day + u);
        assert.ok(v >= low - 1e-9 && v <= high + 1e-9, `${market.days[day]} ${v}`);
      }
    }
  }
});

test('the slope is the slope of the line', () => {
  const line = smooth(market.size);
  for (let day = 0.3; day < 240; day += 7.37) {
    const slope = (line.at(day + 1e-5) - line.at(day - 1e-5)) / 2e-5;
    assert.ok(Math.abs(slope - line.slope(day)) < 1e-3);
  }
});

test('zooming never jumps', () => {
  const view = { aspect: 1.7, days: 300, tall: 180, unit: DAY };
  let before = frame(0, view);
  assert.ok(Math.abs(before.span - 300) < 1e-9);
  assert.equal(before.swing, 0);
  for (let z = 0.002; z <= 1; z += 0.002) {
    const now = frame(z, view);
    assert.ok(Math.abs(now.span / before.span - 1) < 0.05);
    assert.ok(Math.abs(now.height / before.height - 1) < 0.05);
    assert.ok(now.swing >= before.swing && now.swing - before.swing < 0.02);
    assert.ok(now.board >= before.board && now.board - before.board < 0.02);
    before = now;
  }
  assert.ok(Math.abs(frame(SIDE, view).squeeze - 1) < 1e-9); // true to scale before the camera turns
  assert.equal(frame(CHASE, view).swing, 1);
  assert.equal(frame(1, view).board, 1);
});

test('each view button lands on its own view, and closer is slower', () => {
  for (const [name, zoom] of Object.entries(VIEWS)) assert.equal(viewAt(zoom), name);
  assert.ok(pace(0) > pace(0.5) && pace(0.5) > pace(1));
});

test('no two trails share a lane', () => {
  const total = market.companies.length;
  assert.equal(new Set(market.companies.map((_, i) => lane(i, total).toFixed(6))).size, total);
});

test('circles on the beam never overlap or sink into it', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const items = Array.from({ length: 220 }, () => ({ x: random() * 600, r: 1 + random() ** 3 * 24 }));
  const y = pile(items);
  items.forEach((a, i) => {
    assert.ok(y[i] >= a.r - 1e-6);
    for (let j = 0; j < i; j++) assert.ok(Math.hypot(a.x - items[j].x, y[i] - y[j]) >= a.r + items[j].r - 1e-4);
  });
});
