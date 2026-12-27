import { pile } from '../core/pile.js';
import { COLORS, NAMES } from './colors.js';
import { percent } from './format.js';

const mix = (a, b, t) => a + (b - a) * t;

/** Every company on one beam, at its own change. Weigh them by size or equally and the balance point moves. */
export class Balance {
  constructor({ canvas, tip, onPick }) {
    Object.assign(this, { canvas, tip, onPick });
    this.even = 0; // 0 by size, 1 equal
    canvas.addEventListener('pointermove', (e) => this.#hover(e));
    canvas.addEventListener('pointerleave', () => (tip.hidden = true));
    canvas.addEventListener('click', (e) => {
      const hit = this.#hit(e);
      if (hit) onPick(hit.row);
    });
  }

  load(rows, totals) {
    this.rows = rows.filter((r) => r.whole);
    this.totals = totals;
    this.layout();
  }

  layout() {
    const { canvas, rows } = this;
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!rows || !w) return;
    const ratio = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    Object.assign(this, { w, h, ratio });
    const moves = rows.map((r) => r.move).sort((a, b) => a - b);
    const low = Math.min(moves[Math.floor(moves.length * 0.004)], -4);
    const high = Math.max(moves[Math.floor(moves.length * 0.985)], 4);
    const pad = 26;
    this.x = (v) => pad + ((Math.min(high, Math.max(low, v)) - low) / (high - low)) * (w - pad * 2);
    this.range = [low, high];
    this.beam = h - 74;
    this.dots = rows.map((r) => ({ ...r, cx: this.x(r.move), off: r.move > high ? 1 : r.move < low ? -1 : 0 }));
    // The same total area either way, as large as the tallest pile allows.
    for (const kind of ['size', 'equal']) {
      let area = w * this.beam * 0.3;
      for (let i = 0; i < 12; i++) {
        const items = this.dots.map((d) => ({ x: d.cx, r: Math.sqrt((area * d[kind]) / 100 / Math.PI) }));
        const y = pile(items);
        const top = Math.max(...items.map((c, n) => y[n] + c.r));
        this.dots.forEach((d, n) => { d[`${kind}R`] = items[n].r; d[`${kind}Y`] = y[n]; });
        if (top < this.beam - 14) break;
        area *= 0.82;
      }
    }
    this.draw();
  }

  set(even) {
    this.even = even;
    this.draw();
  }

  draw() {
    const { canvas, ratio, w, beam, dots, even, totals, range } = this;
    if (!dots) return;
    const pen = canvas.getContext('2d');
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, w, this.h);
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';

    // No numbers under the two pointers.
    const at = this.x(mix(totals.size, totals.equal, even));
    const ghost = this.x(totals[even < 0.5 ? 'equal' : 'size']);
    const step = [5, 10, 20, 25, 50, 100].find((s) => ((range[1] - range[0]) / s) * 58 < w) ?? 100;
    pen.font = '600 12px Manrope, system-ui, sans-serif';
    for (let v = Math.ceil(range[0] / step) * step; v <= range[1]; v += step) {
      pen.fillStyle = v ? 'rgb(255 255 255 / 0.10)' : 'rgb(255 255 255 / 0.34)';
      pen.fillRect(Math.round(this.x(v)), 6, 1, beam - 6);
      pen.fillStyle = COLORS.soft;
      if (Math.abs(this.x(v) - at) > 34 && Math.abs(this.x(v) - ghost) > 30) pen.fillText(v ? percent(v, 0) : '0%', this.x(v), beam + 18);
    }
    for (const d of dots) {
      d.r = mix(d.sizeR, d.equalR, even);
      d.y = beam - mix(d.sizeY, d.equalY, even);
      pen.beginPath();
      pen.arc(d.cx, d.y, Math.max(0.6, d.r - 0.5), 0, Math.PI * 2);
      pen.fillStyle = d.move < 0 ? COLORS.down : COLORS.up;
      pen.globalAlpha = 0.88;
      pen.fill();
      pen.globalAlpha = 1;
      if (d.r > 15) {
        pen.fillStyle = '#000';
        pen.font = `800 ${Math.min(16, d.r * 0.62)}px Manrope, system-ui, sans-serif`;
        pen.fillText(d.ticker, d.cx, d.y);
      }
    }
    pen.fillStyle = COLORS.ink;
    pen.fillRect(12, beam, w - 24, 2.5);

    const point = mix(totals.size, totals.equal, even);
    const x = this.x(point);
    const other = even < 0.5 ? 'equal' : 'size';
    const kind = even < 0.5 ? 'size' : 'equal';
    pen.fillStyle = COLORS[kind];
    pen.beginPath();
    pen.moveTo(x, beam + 3);
    pen.lineTo(x - 13, beam + 30);
    pen.lineTo(x + 13, beam + 30);
    pen.closePath();
    pen.fill();
    pen.strokeStyle = COLORS[other];
    pen.lineWidth = 1.5;
    const o = this.x(totals[other]);
    if (Math.abs(o - x) > 5) {
      pen.beginPath();
      pen.moveTo(o, beam + 4);
      pen.lineTo(o - 9, beam + 23);
      pen.lineTo(o + 9, beam + 23);
      pen.closePath();
      pen.stroke();
    }
    pen.font = '700 15px Manrope, system-ui, sans-serif';
    const text = even > 0.02 && even < 0.98 ? `Balances at ${percent(point)}` : `${NAMES[kind]} balances at ${percent(point)}`;
    const half = pen.measureText(text).width / 2 + 8;
    pen.fillStyle = COLORS[kind];
    pen.fillText(text, Math.min(w - half, Math.max(half, x)), beam + 48);
  }

  #hit(e) {
    const box = this.canvas.getBoundingClientRect();
    const [x, y] = [e.clientX - box.left, e.clientY - box.top];
    let best = null;
    for (const d of this.dots ?? []) {
      const away = Math.hypot(d.cx - x, d.y - y) - d.r;
      if (away < 6 && (!best || away < best.away)) best = { ...d, away };
    }
    return best;
  }

  #hover(e) {
    const hit = this.#hit(e);
    const { tip } = this;
    tip.hidden = !hit;
    this.canvas.style.cursor = hit ? 'pointer' : 'default';
    if (!hit) return;
    tip.querySelector('b').textContent = hit.name;
    tip.querySelector('span').textContent = `${percent(hit.move)}, ${hit.size.toFixed(2)}% of the S&P 500 and ${hit.equal.toFixed(2)}% of equal weight at the start`;
    tip.style.left = `${Math.min(this.w - 236, Math.max(4, hit.cx - 118))}px`;
    tip.style.top = `${hit.y - hit.r > 86 ? hit.y - hit.r - 82 : hit.y + hit.r + 10}px`;
  }
}
