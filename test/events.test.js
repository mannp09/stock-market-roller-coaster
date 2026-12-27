import assert from 'node:assert/strict';
import test from 'node:test';
import { EVENTS } from '../src/content/events.js';
import { change, grown } from '../src/core/market.js';
import { market, on } from './data.js';

const day = (iso, kind = 'size') => change(market, kind, on(iso) - 1, on(iso));
const ranked = market.days.slice(1).map((d) => [d, day(d)]).sort((a, b) => b[1] - a[1]);
const nvidia = market.companies.find((c) => c.ticker === 'NVDA').row;
const nvidiaDay = (iso) => (grown(market, nvidia, on(iso)) / grown(market, nvidia, on(iso) - 1) - 1) * 100;

test('every event is on a trading day, in order, with a safe link', () => {
  EVENTS.forEach((event, i) => {
    assert.ok(on(event.day) > 0, event.day);
    if (i) assert.ok(event.day > EVENTS[i - 1].day);
    assert.ok(event.sign.length <= 14, event.sign);
    assert.equal(Boolean(event.url), Boolean(event.source));
    if (event.url) assert.equal(new URL(event.url).protocol, 'https:');
  });
});

test('what the events say about the numbers is true', () => {
  const top = Math.max(...market.size);
  const bottom = Math.min(...market.size);
  assert.equal(market.days[market.size.indexOf(top)], '2026-10-06');
  assert.equal(on('2026-03-31') - market.size.indexOf(bottom), 1); // one day after the low
  assert.equal(ranked.at(-1)[0], '2026-11-05'); // the worst day
  assert.equal(ranked[1][0], '2026-12-17'); // the second-best day
  assert.ok(market.size[on('2026-11-20')] < (100 + top) * 0.9 - 100); // more than 10% down
  assert.ok(market.size[on('2026-11-19')] > (100 + top) * 0.9 - 100); // for the first time
  assert.ok(market.size[on('2026-04-15')] > Math.max(...market.size.slice(0, on('2026-04-15'))));
  assert.ok(market.size.slice(on('2026-10-06')).every((v) => v >= market.size[on('2026-12-15')]));
  assert.equal(Math.round(nvidiaDay('2026-11-23')), 31);
  assert.ok(nvidiaDay('2026-12-17') > 11.5 && nvidiaDay('2026-12-17') < 12);
});

test('equal weight takes the lead on October 22 and keeps it', () => {
  const crossed = on('2026-10-22');
  assert.ok(market.equal[crossed - 1] < market.size[crossed - 1]);
  for (let i = crossed; i < market.count; i++) assert.ok(market.equal[i] > market.size[i], market.days[i]);
});
