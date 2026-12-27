import { el, percent, signed, tone } from './format.js';

const COLUMNS = [
  { key: 'name', name: 'Company', text: true },
  { key: 'sector', name: 'Sector', text: true, extra: true },
  { key: 'move', name: 'Change' },
  { key: 'size', name: 'S&P\u00a0500 Weight' },
  { key: 'equal', name: 'Equal Weight', extra: true },
  { key: 'p1', name: 'S&P\u00a0500 Points' },
  { key: 'p2', name: 'Equal Points', extra: true },
];
const FIRST = 25;

/** Every company, with search, sorting and a sector filter. */
export class Table {
  constructor({ head, body, search, sector, count, more, onPick }) {
    Object.assign(this, { body, search, sector, count, more, onPick });
    this.sort = { key: 'size', down: true };
    this.all = false;
    this.heads = COLUMNS.map((c) => {
      const button = el('button', { type: 'button', onclick: () => {
        this.sort = { key: c.key, down: this.sort.key === c.key ? !this.sort.down : !c.text };
        this.draw();
      } }, c.name);
      return { c, th: el('th', { scope: 'col', class: `${c.text ? '' : 'num'} ${c.extra ? 'extra' : ''}`.trim() }, button) };
    });
    head.replaceChildren(...this.heads.map((h) => h.th));
    search.addEventListener('input', () => this.draw());
    sector.addEventListener('change', () => this.draw());
    more.addEventListener('click', () => { this.all = !this.all; this.draw(); });
  }

  load(rows, pick) {
    this.rows = rows.map((r) => ({ ...r, p1: r.points.size, p2: r.points.equal }));
    this.pick = pick;
    if (this.sector.options.length < 2) this.sector.append(...[...new Set(rows.map((r) => r.sector))].sort().map((s) => el('option', { value: s }, s)));
    this.draw();
  }

  choose(pick) {
    this.pick = pick;
    this.draw();
  }

  draw() {
    const { key, down } = this.sort;
    const words = this.search.value.trim().toLowerCase();
    const found = this.rows.filter((r) => (!this.sector.value || r.sector === this.sector.value) && (!words || r.name.toLowerCase().includes(words) || r.ticker.toLowerCase().startsWith(words)));
    found.sort((a, b) => (typeof a[key] === 'string' ? a[key].localeCompare(b[key]) : a[key] - b[key]) * (down ? -1 : 1));
    for (const { c, th } of this.heads) {
      if (c.key === key) th.setAttribute('aria-sort', down ? 'descending' : 'ascending');
      else th.removeAttribute('aria-sort');
    }
    const shown = this.all ? found : found.slice(0, FIRST);
    this.body.replaceChildren(...shown.map((r) => el('tr', { class: r.row === this.pick ? 'picked' : null },
      el('th', { scope: 'row' }, el('button', { type: 'button', 'aria-pressed': String(r.row === this.pick), onclick: () => this.onPick(r.row) }, el('span', {}, r.name), el('small', {}, r.whole ? r.ticker : `${r.ticker}, in the index for part of this`))),
      el('td', { class: 'extra soft' }, r.sector),
      el('td', { class: `num ${tone(r.move)}` }, percent(r.move)),
      el('td', { class: 'num' }, `${r.size.toFixed(2)}%`),
      el('td', { class: 'num extra' }, `${r.equal.toFixed(2)}%`),
      el('td', { class: 'num' }, signed(r.p1, 2)),
      el('td', { class: 'num extra' }, signed(r.p2, 2)),
    )));
    if (!found.length) this.body.append(el('tr', {}, el('td', { colspan: COLUMNS.length, class: 'soft none' }, 'No company matches.')));
    this.count.textContent = `${found.length} ${found.length === 1 ? 'company' : 'companies'}`;
    this.more.hidden = found.length <= FIRST;
    this.more.textContent = this.all ? 'Show Fewer' : `Show All ${found.length}`;
  }
}
