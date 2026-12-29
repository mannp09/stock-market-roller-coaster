import * as THREE from '../../vendor/three/three.module.min.js';
import { RoomEnvironment } from '../../vendor/three/RoomEnvironment.js';
import { DAY, PERCENT, bend, lane, layTrack, smooth } from '../core/track.js';
import { grown, weight } from '../core/market.js';
import { SIDE } from '../core/zoom.js';
import { Balls } from './balls.js';
import { COLORS } from './colors.js';
import { buildRails } from './rails.js';
import { ribbons } from './ribbon.js';
import { ALL, Rig, TRACKS } from './rig.js';
import { buildBoards, buildDust, buildGates, buildWorld, fade } from './scenery.js';
import { buildTrain } from './train.js';
import { buildWalls } from './walls.js';

const KINDS = ['size', 'equal'];
const TAP = 7; // pixels
const TURN = 5; // percent that counts as a new fall or climb
const STEP = 3; // percent between the lines that show how deep it is
const mix = THREE.MathUtils.lerp;
const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));

/** Everything drawn in 3D, and every way to touch it. */
export class Stage {
  /** @param {{canvas: HTMLCanvasElement, market: object, events: object[], on: Record<string, Function>}} options */
  constructor({ canvas, market, events, on }) {
    this.canvas = canvas;
    this.market = market;
    this.events = events;
    this.on = on;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#000');
    const room = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = room.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.42;
    room.dispose();
    const moon = new THREE.DirectionalLight('#dfe9ff', 2.4);
    moon.position.set(-0.6, 1, 0.55);
    this.scene.add(moon, new THREE.HemisphereLight('#9cc4ff', '#141a26', 0.9));

    this.last = market.count - 1;
    this.rig = new Rig(this.last);
    this.year = new THREE.Group(); // squeezed sideways when seen from far away
    this.world = buildWorld(this.last);
    this.scene.add(this.world.sky, this.world.stars, this.year);
    this.year.add(this.world.ground);

    this.tracks = {};
    for (const kind of KINDS) {
      const track = layTrack(market.lines[kind], kind);
      const rails = buildRails(track);
      const drawn = this.#drawTrack(track);
      const gates = buildGates(track, market.days);
      const boards = buildBoards(track, events);
      const walls = buildWalls(track, { turn: TURN, step: STEP, outside: kind === 'size' ? 1 : -1 });
      const train = buildTrain(kind);
      this.year.add(rails.group, drawn, gates, boards, walls.wall, walls.marks);
      this.scene.add(train.group);
      this.tracks[kind] = { track, rails, drawn, gates, boards, walls, train };
    }
    this.#drawCompanies();
    this.#zeroLine();
    this.dust = buildDust(this.tracks.size.track);
    this.year.add(this.dust.points);
    this.balls = new Balls({ count: market.count, rows: market.companies.map((c) => c.row), heft: (row, day) => weight(market, 'size', row, day), grown: (row, day) => grown(market, row, day), lanes: this.lanes });
    this.scene.add(this.balls.group);
    this.stale = true;
    this.#listen();
  }

  /**
   * Draws the ride once while you are still looking at the whole picture, so zooming in the first time does not
   * stutter. The view you had is drawn again before the screen changes.
   */
  #warmUp() {
    this.warm = true;
    const later = window.requestIdleCallback ?? ((next) => setTimeout(next, 200));
    later(() => {
      const now = this.view;
      if (now.zoom < 0.3) for (const zoom of [0.6, 1]) this.draw({ ...now, zoom, crowd: 1 });
      this.draw(now);
    });
  }

  #drawTrack(track) {
    const points = [];
    const along = [];
    for (let i = 0; i <= track.last * 8; i++) {
      const p = track.at(i / 8);
      points.push([p.x, p.y, p.z]);
      along.push([p.dx, p.dy, p.dz]);
    }
    const c = new THREE.Color(COLORS[track.kind]);
    const mesh = ribbons([{ points, along, tint: () => [c.r, c.g, c.b], wide: 1, row: -9 }]);
    mesh.renderOrder = track.kind === 'size' ? 4 : 3;
    return mesh;
  }

  /** One trail for each company. Height is its own change, on the same scale as the tracks. */
  #drawCompanies() {
    const { market } = this;
    const most = market.companies.map(({ row }) => {
      let best = 0;
      for (let day = 0; day < market.count; day += 5) best = Math.max(best, weight(market, 'size', row, day));
      return { row, best };
    }).sort((a, b) => b.best - a.best);
    this.lanes = new Map();
    const up = new THREE.Color(COLORS.up);
    const down = new THREE.Color(COLORS.down);
    const lines = [];
    most.forEach(({ row }, rank) => {
      const z = lane(rank, most.length);
      this.lanes.set(row, { z, rank });
      const days = [];
      for (let day = 0; day < market.count; day++) if (grown(market, row, day) > 0) days.push([day, (grown(market, row, day) - 1) * 100]);
      if (days.length < 2) return;
      const points = days.map(([day, v]) => [day * DAY, v * PERCENT, bend(day).z + z]);
      const along = days.map(([day], i) => {
        const [a, b] = [days[Math.max(0, i - 1)], days[Math.min(days.length - 1, i + 1)]];
        return [DAY, ((b[1] - a[1]) / (b[0] - a[0])) * PERCENT, bend(day).turn];
      });
      const tint = (i) => {
        const v = days[i][1];
        const c = v < 0 ? down : up;
        const strong = (0.3 + 0.7 * clamp(Math.abs(v) / 30)) * (rank < 10 ? 1.25 : rank < 60 ? 0.85 : 0.55);
        return [c.r * strong, c.g * strong, c.b * strong];
      };
      lines.push({ points, along, tint, wide: rank < 10 ? 3.6 : rank < 60 ? 1.6 : 1, row });
    });
    this.crowd = ribbons(lines, { glow: true });
    this.crowd.renderOrder = 1;
    this.year.add(this.crowd);
    this.giants = most.slice(0, 26).map((m) => m.row);
    // For the names at the end of the year: the biggest, and the ones that moved the most.
    const end = lines.map(({ row }) => ({ row, v: (grown(market, row, this.last) - 1) * 100 })).filter((r) => Number.isFinite(r.v)).sort((a, b) => b.v - a.v);
    this.notable = [...this.giants.slice(0, 1), ...end.filter((r) => r.v < 104).slice(0, 3).map((r) => r.row), ...end.slice(-3).map((r) => r.row), ...this.giants.slice(1, 9)];
  }

  /** The company someone picked, as a bright line as smooth as the tracks. */
  #drawPicked(row) {
    if (this.picked?.row === row) return;
    if (this.picked) {
      this.year.remove(this.picked.mesh);
      this.picked.mesh.geometry.dispose();
      this.picked.mesh.material.dispose();
      this.picked = null;
    }
    if (row < 0) return;
    const values = [];
    let first = -1;
    for (let day = 0; day <= this.last; day++) {
      const g = grown(this.market, row, day);
      if (!(g > 0)) continue;
      if (first < 0) first = day;
      values.push((g - 1) * 100);
    }
    if (values.length < 2) return;
    const line = smooth(values);
    const { z } = this.lanes.get(row);
    const points = [];
    const along = [];
    for (let i = 0; i <= (values.length - 1) * 8; i++) {
      const day = first + i / 8;
      const b = bend(day);
      points.push([day * DAY, line.at(i / 8) * PERCENT, b.z + z]);
      along.push([DAY, line.slope(i / 8) * PERCENT, b.turn]);
    }
    const mesh = ribbons([{ points, along, tint: () => [1, 1, 1], wide: 3.5, row: -9 }]);
    mesh.renderOrder = 2;
    this.year.add(mesh);
    this.picked = { row, mesh };
  }

  #zeroLine() {
    const points = [[0, 0, 0], [this.last * DAY, 0, 0]];
    this.zero = ribbons([{ points, along: points.map(() => [1, 0, 0]), tint: () => [0.42, 0.42, 0.46], wide: 1, row: -9 }]);
    this.zero.renderOrder = 2;
    this.year.add(this.zero);
  }

  resize(pads) {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    const ratio = Math.min(2, devicePixelRatio);
    if (width !== this.rig.width || height !== this.rig.height || ratio !== this.renderer.getPixelRatio()) {
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(width, height, false);
    }
    this.rig.resize(width, height, pads);
    this.stale = true;
  }

  /** @param {{day: number, zoom: number, kind: 'size'|'equal', crowd: number, pick: number}} state */
  draw({ day, zoom, kind, crowd, pick, range, rush }) {
    this.view = { day, zoom, kind, crowd, pick, range, rush };
    const { rig, tracks, renderer } = this;
    rig.update(day, zoom, tracks[kind].track, crowd, range, rush);
    this.state = { day, zoom, kind };
    this.year.scale.copy(rig.scale);
    const { swing, board } = rig.frame;
    const close = clamp((zoom - 0.2) / 0.2); // the metal shows
    const night = clamp((zoom - 0.42) / 0.25);
    this.world.show(night, rig.camera.position);
    const window_ = [rig.width, rig.height];
    for (const k of KINDS) {
      const t = tracks[k];
      const mine = k === kind;
      t.rails.show(close);
      const line = t.drawn.material.uniforms;
      line.uWindow.value.set(...window_);
      line.uWide.value = mine ? 4 : 3;
      line.uAlpha.value = 1 - clamp((zoom - 0.3) / 0.2);
      t.drawn.visible = line.uAlpha.value > 0;
      fade(t.gates, clamp((zoom - 0.42) / 0.12) * (mine ? 1 : 0.5), rig);
      fade(t.boards, mine ? clamp((zoom - 0.62) / 0.12) : 0, rig, day);
      t.walls.show({ alpha: mine ? mix(1.5, 1, swing) * (1 - rig.wide) : 0, near: swing, day, rig });
      t.train.group.visible = zoom > 0.3; // a dot stands in for it before that
      const size = Math.max(1, 1 + (1.6 - 1) * (1 - clamp((zoom - 0.3) / 0.2)));
      t.train.place(t.track, day, rig.scale, size);
      t.train.front(!mine || board < 0.35);
      const slope = t.track.at(day);
      t.train.cheer(clamp(0.45 - (slope.dy / slope.dx) * 3));
    }
    const c = this.crowd.material.uniforms;
    c.uWindow.value.set(...window_);
    c.uHaze.value = 0.0016 * swing;
    c.uAlpha.value = crowd * THREE.MathUtils.lerp(0.2, 0.62, clamp(zoom / 0.7)) * (1 - 0.35 * swing);
    c.uPick.value = pick;
    c.uDim.value = pick >= 0 ? 0.35 : 1;
    this.crowd.visible = crowd > 0.01;
    this.#drawPicked(pick);
    this.picked?.mesh.material.uniforms.uWindow.value.set(...window_);
    this.zero.material.uniforms.uWindow.value.set(...window_);
    this.zero.material.uniforms.uAlpha.value = 1 - clamp((zoom - 0.4) / 0.2);
    this.dust.show(swing, rig.height);
    this.balls.update(rig, day, crowd * clamp(rig.wide * 1.5));
    renderer.render(this.scene, rig.camera);
    this.stale = false;
    if (!this.warm) this.#warmUp();
  }

  /** How much room the picture needs, bottom and top in percent: the tracks, everyone, or the tracks and one company. */
  room(crowd, pick) {
    if (crowd) return ALL;
    if (pick < 0) return TRACKS;
    let [low, high] = TRACKS;
    for (let day = 0; day <= this.last; day++) {
      const v = (grown(this.market, pick, day) - 1) * 100;
      if (v < low) low = v;
      if (v > high) high = v;
    }
    return [low < TRACKS[0] ? low * 1.08 : low, high > TRACKS[1] ? Math.min(ALL[1], high * 1.08) : high];
  }

  /** Where a company's trail is on a day, on screen. */
  spot(row, day, out) {
    const d = clamp(day, 0, this.last);
    const i = Math.min(this.last - 1, Math.floor(d));
    const [a, b] = [grown(this.market, row, i), grown(this.market, row, i + 1)];
    if (!(a > 0) || !(b > 0)) return null;
    const v = (a + (b - a) * (d - i) - 1) * 100;
    return this.rig.project(d * DAY, v * PERCENT, bend(d).z + this.lanes.get(row).z, out);
  }

  /** The company nearest to a point on the canvas. */
  #companyAt(x, y, within) {
    const { rig, state } = this;
    if (!state) return -1;
    // A ball is the easiest thing to hit, so it goes first.
    for (const { row, show, px } of this.balls.items) if (show > 0.5 && px && Math.hypot(px.x - x, px.y - y) < px.r + within / 2) return row;
    if (!this.crowd.visible) return -1;
    const side = rig.frame.swing < 0.5;
    const days = [];
    if (side) days.push(clamp(rig.dayAt(x), 0, this.last));
    else for (let d = state.day; d < state.day + 34; d += d < state.day + 8 ? 0.5 : 2) days.push(d);
    let best = { row: -1, away: within };
    const p = {};
    for (const { row } of this.market.companies) {
      for (const day of days) {
        if (day > this.last || !this.spot(row, day, p) || !p.front) continue;
        const away = Math.hypot(p.x - x, p.y - y);
        if (away < best.away) best = { row, away };
      }
    }
    return best.row;
  }

  /** On a touch screen fingers go straight through the news pins, so two of them can zoom. A tap finds the pin here. */
  #eventAt(x, y) {
    if (this.state.zoom > 0.44 || this.rig.wide > 0.5) return null;
    let best = { event: null, away: 20 };
    for (const event of this.events) {
      const place = this.tracks.size.track.at(event.index);
      const p = this.rig.project(place.x, place.y, place.z);
      const away = Math.hypot(p.x - x, p.y - y);
      if (away < best.away) best = { event, away };
    }
    return best.event;
  }

  #listen() {
    const { canvas, on } = this;
    const at = (e) => {
      const box = canvas.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    };
    const held = new Map();
    let moved = 0;
    let gap = 0;
    let hover = 0;
    const spread = () => {
      const [a, b] = [...held.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      on.hover(-1);
      held.set(e.pointerId, at(e));
      canvas.setPointerCapture(e.pointerId);
      if (held.size === 1) moved = 0;
      if (held.size === 2) { gap = spread(); moved = TAP; }
    });
    canvas.addEventListener('pointermove', (e) => {
      const now = at(e);
      const was = held.get(e.pointerId);
      if (!was) {
        if (e.pointerType !== 'mouse') return;
        cancelAnimationFrame(hover);
        hover = requestAnimationFrame(() => on.hover(this.#companyAt(now.x, now.y, 9), now));
        return;
      }
      held.set(e.pointerId, now);
      if (held.size === 2) {
        const wide = spread();
        if (gap > 0 && wide > 0) on.zoom(Math.log2(wide / gap) * 0.22);
        gap = wide;
        return;
      }
      if (held.size > 2) return;
      moved += Math.hypot(now.x - was.x, now.y - was.y);
      if (moved < TAP || !this.rig.frame) return;
      const dx = now.x - was.x;
      if (this.rig.frame.swing > 0.5) {
        this.rig.turn(dx, now.y - was.y);
        on.look();
      } else if (this.state.zoom < SIDE * 0.24) on.day(this.rig.dayAt(now.x));
      else on.day(this.state.day - (dx / this.rig.width) * this.rig.frame.span);
    });
    const drop = (e) => {
      const was = held.get(e.pointerId);
      held.delete(e.pointerId);
      if (!was || e.type === 'pointercancel' || !this.rig.frame) return on.release();
      if (moved < TAP && held.size === 0) {
        if (this.rig.frame.swing > 0.5) on.pick(this.#companyAt(was.x, was.y, 22));
        else {
          const event = e.pointerType === 'mouse' ? null : this.#eventAt(was.x, was.y);
          if (event) on.event(event);
          else on.jump(this.rig.dayAt(was.x));
        }
      }
      on.release();
    };
    canvas.addEventListener('pointerup', drop);
    canvas.addEventListener('pointercancel', drop);
    canvas.addEventListener('pointerleave', () => { cancelAnimationFrame(hover); on.hover(-1); });

    // Scrolling zooms. Zoomed all the way out, scrolling on moves down the page, and a scroll that began
    // as one never turns into the other halfway.
    let mode = null;
    let quiet = 0;
    canvas.addEventListener('wheel', (e) => {
      if (!this.state) return; // nothing is drawn yet
      clearTimeout(quiet);
      quiet = setTimeout(() => (mode = null), 180);
      const lines = e.deltaMode === 1 ? 18 : 1;
      const delta = e.deltaY * lines;
      const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (!mode) mode = e.ctrlKey || e.metaKey ? 'zoom' : sideways ? 'slide' : (delta > 0 && this.state.zoom <= 0.002) || scrollY > 4 ? 'page' : 'zoom';
      if (mode === 'page') return;
      e.preventDefault();
      on.hover(-1);
      if (mode === 'slide') on.day(this.state.day + ((e.deltaX * lines) / this.rig.width) * Math.min(this.rig.frame.span, 40));
      else on.zoom(-clamp(delta, -120, 120) * (e.ctrlKey ? 0.004 : 0.00065));
    }, { passive: false });
  }
}
