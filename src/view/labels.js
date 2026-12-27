import { grown } from '../core/market.js';
import { DAY, PERCENT, bend } from '../core/track.js';
import { NAMES } from './colors.js';
import { el, month, percent, tone } from './format.js';

const TICKS = [-50, -25, -10, -5, 0, 5, 10, 15, 25, 50, 75, 100];

/** Words that follow things in the picture. */
export class Labels {
  constructor(layer, market, events, { onEvent }) {
    this.layer = layer;
    this.market = market;
    this.ticks = TICKS.map((value) => {
      const node = el('span', { class: value ? 'tick' : 'tick zero' }, value ? percent(value, 0) : '0%');
      return { value, node };
    });
    this.months = [];
    market.days.forEach((iso, day) => {
      if (day && iso.slice(5, 7) !== market.days[day - 1].slice(5, 7)) this.months.push({ day, node: el('span', { class: 'tick month' }, el('span', { class: 'long' }, month(iso)), el('span', { class: 'mid' }, month(iso).slice(0, 3)), el('span', { class: 'short' }, month(iso)[0])) });
    });
    this.tags = ['size', 'equal'].map((kind) => {
      const value = el('b');
      return { kind, value, node: el('span', { class: `tag ${kind}` }, el('span', {}, NAMES[kind]), value) };
    });
    this.riders = ['size', 'equal'].map((kind) => ({ kind, node: el('i', { class: `rider ${kind}` }) }));
    this.events = events.map((event) => {
      const node = el('button', { class: 'pin', type: 'button', 'aria-label': `${event.title}, ${month(event.day)} ${Number(event.day.slice(8))}`, onclick: () => onEvent(event) }, el('i'), el('span', {}, event.sign));
      return { event, node };
    });
    this.names = Array.from({ length: 9 }, () => {
      const name = el('span');
      const value = el('b');
      return { name, value, node: el('span', { class: 'company' }, name, value) };
    });
    layer.append(...[this.ticks, this.months, this.events, this.names, this.riders, this.tags].flat().map((l) => l.node));
    this.p = {};
  }

  #put(node, x, y, alpha = 1) {
    const show = alpha > 0.02;
    if (node.hidden === show) node.hidden = !show;
    if (!show) return;
    node.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    node.style.opacity = alpha;
  }

  /** @param {import('./stage.js').Stage} stage */
  update(stage, { day, zoom, kind, crowd, pick }) {
    const { rig, tracks } = stage;
    const { p, market } = this;
    const { swing } = rig.frame;
    const flat = Math.max(0, 1 - swing * 5); // seen from the side
    const chart = Math.max(0, Math.min(1, 1 - (zoom - 0.3) / 0.15)); // still a chart
    const floor = rig.height - rig.pads.bottom;
    const narrow = rig.width < 700;

    for (const { value, node } of this.ticks) {
      rig.project(0, value * PERCENT, 0, p);
      const fits = p.y > rig.pads.top + 4 && p.y < floor - 26 && value % (rig.pixels * PERCENT * 5 > 26 ? 5 : 25) === 0;
      this.#put(node, narrow ? 12 : 22, p.y, fits ? chart : 0);
    }
    const wide = (21 / rig.frame.span) * rig.width;
    this.layer.dataset.months = wide > 84 ? 'long' : wide > 38 ? 'mid' : 'short';
    for (const { day: first, node } of this.months) {
      rig.project(first * DAY, 0, 0, p);
      this.#put(node, p.x, floor - 14, p.x > 8 && p.x < rig.width - 20 ? flat : 0);
    }

    // The two trains carry their own numbers, and never on top of each other.
    const spots = this.tags.map((tag) => {
      const place = tracks[tag.kind].track.at(day);
      const spot = { ...rig.project(place.x, place.y, place.z, {}) };
      const text = percent(market.lines[tag.kind][Math.round(day)]);
      if (tag.value.textContent !== text) tag.value.textContent = text;
      return { tag, spot };
    });
    const [a, b] = spots;
    this.riders.forEach((rider, i) => this.#put(rider.node, spots[i].spot.x, spots[i].spot.y, Math.max(0, Math.min(1, 1 - (zoom - 0.27) / 0.04))));
    const gap = 30;
    if (flat > 0 && Math.abs(a.spot.y - b.spot.y) < gap) {
      const centre = (a.spot.y + b.spot.y) / 2;
      const sign = a.spot.y <= b.spot.y ? 1 : -1;
      a.y = centre - (sign * gap) / 2;
      b.y = centre + (sign * gap) / 2;
    }
    const lift = 40 * Math.min(1, Math.max(0, (zoom - 0.12) / 0.15)); // clear of the metal
    const room = narrow ? 128 : 168;
    const left = Math.max(a.spot.x, b.spot.x) + 24 + room > rig.width;
    for (const s of spots) {
      const { tag, spot } = s;
      const seen = flat > 0 ? (narrow ? 0 : flat) : tag.kind !== kind && spot.front && spot.x > 20 && spot.x < rig.width - 150 && spot.y > rig.pads.top && spot.y < floor ? Math.min(1, swing) : 0;
      tag.node.classList.toggle('left', flat > 0 && left);
      this.#put(tag.node, flat > 0 ? spot.x + (left ? -24 : 24) : spot.x + 14, (flat > 0 ? (s.y ?? spot.y) - lift : spot.y - 26), seen);
    }

    // News pins sit on the line of the S&P 500. A name shows only where it fits.
    const taken = flat > 0 && !narrow ? spots.map((s) => ({ x: s.spot.x + (left ? -room - 24 : 24), y: (s.y ?? s.spot.y) - 16, w: room, h: 32 })) : [];
    const pins = this.events.map((e) => ({ ...e, near: Math.abs(e.event.index - day) })).sort((x, y) => x.near - y.near);
    for (const { event, node } of pins) {
      const place = tracks.size.track.at(event.index);
      rig.project(place.x, place.y, place.z, p);
      const inside = p.x > 4 && p.x < rig.width - 4;
      const pins_ = Math.max(0, 1 - rig.wide * 1.6) * Math.min(1, Math.max(0, (0.46 - zoom) / 0.05));
      this.#put(node, p.x, p.y, inside ? pins_ : 0);
      node.classList.toggle('past', event.index <= day + 0.01);
      if (!inside || !pins_) continue;
      const w = event.sign.length * 7.2 + 16;
      const below = event.below ? 1 : -1;
      const box = { x: p.x - w / 2, y: below > 0 ? p.y + 10 : p.y - 34, w, h: 24 };
      const clash = narrow || box.x < 44 || box.x + w > rig.width - 6 || box.y < rig.pads.top || box.y + 24 > floor - 24
        || taken.some((t) => box.x < t.x + t.w && t.x < box.x + w && box.y < t.y + t.h && t.y < box.y + box.h);
      node.classList.toggle('named', !clash);
      node.classList.toggle('below', below > 0);
      if (!clash) taken.push(box);
    }

    // Names of the giants you are riding past.
    const rows = pick >= 0 ? [pick, ...stage.giants.filter((r) => r !== pick)] : stage.giants;
    const placed = [];
    // Room for the signs beside the track.
    const signs = swing > 0.9 ? this.events.flatMap(({ event }, i) => {
      if (event.index < day - 1 || event.index > day + 12) return [];
      const { x, y, z } = tracks[kind].boards.children[i].position;
      rig.project(x, y + 4.6, z, p);
      const size = rig.height / (2 * Math.tan((rig.camera.fov * Math.PI) / 360) * p.away);
      return p.front ? [{ x: p.x - 5 * size, y: p.y - 2.2 * size, w: 10 * size, h: 4.4 * size }] : [];
    }) : [];
    let n = 0;
    const show = swing > 0.9 && (crowd > 0.5 || pick >= 0) ? 1 : 0;
    const limit = narrow ? 4 : 8;
    if (rig.wide > 0.5) {
      const taken_ = spots.filter((s) => s.spot.x > rig.width - 330).map((s) => s.y ?? s.spot.y);
      const last = market.count - 1;
      for (const row of stage.notable) {
        if (n >= this.names.length || narrow) break;
        const spot = stage.spot(row, last, p);
        if (!spot || market.companies[row].name.length > 21 || taken_.some((y) => Math.abs(y - p.y) < 23) || p.y < rig.pads.top || p.y > floor - 30) continue;
        taken_.push(p.y);
        const label = this.names[n++];
        const value = (grown(market, row, last) - 1) * 100;
        label.name.textContent = market.companies[row].name;
        label.value.textContent = percent(value, 0);
        label.value.className = tone(value, 0);
        label.node.classList.toggle('picked', row === pick);
        this.#put(label.node, p.x + 12, p.y - 12, (rig.wide - 0.5) * 2);
      }
    }
    for (const row of rows) {
      if (!show || n >= limit) break;
      if (crowd <= 0.5 && row !== pick) break;
      const ahead = Math.min(market.count - 1, day + 2.6 + (stage.lanes.get(row).rank % 4) * 0.9);
      const spot = stage.spot(row, ahead, p);
      if (!spot || !p.front || p.x < 10 || p.x > rig.width - 150 || p.y < rig.pads.top + 8 || p.y > (zoom > 0.9 ? rig.height * 0.66 : floor - 40)) continue;
      if (placed.some((q) => Math.abs(q.x - p.x) < 158 && Math.abs(q.y - p.y) < 30)) continue;
      if (signs.some((s) => p.x < s.x + s.w && s.x < p.x + 160 && p.y - 12 < s.y + s.h && s.y < p.y + 12)) continue;
      placed.push({ x: p.x, y: p.y });
      const label = this.names[n++];
      const value = (grown(market, row, Math.floor(Math.min(day, ahead))) - 1) * 100;
      if (!Number.isFinite(value)) { n--; continue; }
      label.name.textContent = market.companies[row].name;
      label.value.textContent = percent(value, 0);
      label.value.className = tone(value, 0);
      label.node.classList.toggle('picked', row === pick);
      this.#put(label.node, p.x + 8, p.y - 12, 1);
    }
    for (; n < this.names.length; n++) this.#put(this.names[n].node, 0, 0, 0);
  }
}
