import { COLORS } from './colors.js';

/** The year in miniature: drag it to start anywhere. A real slider sits on top, so keys and screen readers work. */
export class Timeline {
  constructor({ canvas, input, market, events, describe, onDay }) {
    Object.assign(this, { canvas, input, market, events, describe });
    input.max = market.count - 1;
    input.addEventListener('input', () => onDay(Number(input.value)));
    this.spoken = -1;
  }

  update(day, kind) {
    const { canvas, input, market } = this;
    const box = canvas.getBoundingClientRect();
    const ratio = Math.min(2, devicePixelRatio);
    const [w, h] = [Math.round(box.width * ratio), Math.round(box.height * ratio)];
    if (!w) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const pen = canvas.getContext('2d');
    pen.clearRect(0, 0, w, h);
    const last = market.count - 1;
    const pad = 9 * ratio;
    const x = (d) => pad + (d / last) * (w - pad * 2);
    const all = [...market.size, ...market.equal];
    const [low, high] = [Math.min(...all), Math.max(...all)];
    const y = (v) => h - 7 * ratio - ((v - low) / (high - low)) * (h - 14 * ratio);
    const draw = (line, color, alpha, wide) => {
      pen.beginPath();
      line.forEach((v, d) => (d ? pen.lineTo(x(d), y(v)) : pen.moveTo(x(d), y(v))));
      pen.strokeStyle = color;
      pen.globalAlpha = alpha;
      pen.lineWidth = wide * ratio;
      pen.lineJoin = 'round';
      pen.stroke();
    };
    const order = kind === 'size' ? ['equal', 'size'] : ['size', 'equal'];
    for (const k of order) draw(market.lines[k], COLORS[k], 0.34, 1.5);
    pen.save();
    pen.beginPath();
    pen.rect(0, 0, x(day), h);
    pen.clip();
    for (const k of order) draw(market.lines[k], COLORS[k], 1, k === kind ? 2.2 : 1.6);
    pen.restore();
    pen.globalAlpha = 1;
    pen.fillStyle = '#fff';
    pen.beginPath();
    pen.roundRect(x(day) - 1.5 * ratio, 1 * ratio, 3 * ratio, h - 2 * ratio, 1.5 * ratio);
    pen.fill();
    const whole = Math.round(day);
    if (whole !== this.spoken) {
      this.spoken = whole;
      input.value = whole;
      input.setAttribute('aria-valuetext', this.describe(whole));
    }
  }
}
