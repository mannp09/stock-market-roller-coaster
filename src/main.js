import { EVENTS, PERIODS } from './content/events.js';
import { between, legAt } from './core/depth.js';
import { change, grown, readMarket } from './core/market.js';
import { VIEWS, pace, viewAt } from './core/zoom.js';
import { Balance } from './view/balance.js';
import { NAMES } from './view/colors.js';
import { date, el, longDate, percent, tone } from './view/format.js';
import { corner } from './view/corner.js';
import { Labels } from './view/labels.js';
import { showReasons, study } from './view/reasons.js';
import { Sound } from './view/sound.js';
import { Stage } from './view/stage.js';
import { Table } from './view/table.js';
import { Timeline } from './view/timeline.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const SPEEDS = [1, 2, 0.5];

const [json, buffer] = await Promise.all([
  fetch('data/market.json').then((r) => r.json()),
  fetch('data/companies.bin').then((r) => r.arrayBuffer()),
  document.fonts.load('800 40px Manrope').catch(() => {}),
]);
const market = readMarket(json, buffer);
const last = market.count - 1;
const events = EVENTS.map((event) => {
  const index = market.days.indexOf(event.day);
  return { ...event, index, below: market.size[index] < market.equal[index], moves: { size: change(market, 'size', index - 1, index), equal: change(market, 'equal', index - 1, index) } };
});
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const state = { day: last, goal: last, zoom: 0, zoomGoal: 0, kind: 'size', playing: false, speed: 0, crowd: false, crowdNow: 0, range: null, crowdAsked: false, pick: -1, event: null, eventHeld: false, rush: 0, facing: false };
const sound = new Sound();
let stage = null;
let labels = null;
let timeline = null;
let looking = false;
let queued = false;
let then = 0;

const wake = () => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(tick);
};

/* The ride */

function setDay(day, { quick = false } = {}) {
  state.goal = clamp(day, 0, last);
  if (quick || calm) state.day = state.goal;
  wake();
}

function setZoom(zoom) {
  state.zoomGoal = clamp(zoom, 0, 1);
  stage?.rig.settle();
  if (calm) state.zoom = state.zoomGoal;
  // The companies come out for the ride, until someone says otherwise.
  if (!state.crowdAsked) state.crowd = state.zoomGoal > 0.6;
  wake();
}

function play(on = !state.playing) {
  if (on && state.goal >= last - 0.01) setDay(0, { quick: true });
  state.playing = on;
  $('play').classList.toggle('playing', on);
  $('play').setAttribute('aria-label', on ? 'Pause' : 'Play');
  stage?.rig.settle();
  if (on) hideHint();
  else setDay(Math.round(state.goal)); // rest on a close
  wake();
}

const hideHint = () => $('hint').classList.add('gone');

function pickCompany(row, { show = false } = {}) {
  state.pick = row === state.pick && !show ? -1 : row;
  table.choose(state.pick);
  if (show && state.pick >= 0) {
    scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
    // Start where the company was in the index.
    if (!(grown(market, state.pick, Math.floor(state.goal)) > 0)) {
      let day = 0;
      while (day < last && !(grown(market, state.pick, day) > 0)) day++;
      setDay(day);
    }
  }
  wake();
}

function showEvent(event, held = false) {
  if (state.event === event && state.eventHeld === held) return;
  state.eventHeld = held;
  if (state.event === event) return;
  state.event = event;
  const card = $('card');
  card.hidden = true;
  delete card.dataset.spot;
  if (!event) return;
  // On a fall the balls are low, so the news goes high, and the other way round.
  card.dataset.way = tone(event.moves.size);
  $('card-date').textContent = longDate(event.day);
  $('card-title').textContent = event.title;
  $('card-text').textContent = event.text;
  $('card-moves').replaceChildren(...moves(event));
  $('card-link').hidden = !event.url;
  if (event.url) {
    $('card-link').href = event.url;
    $('card-link').textContent = event.source;
  }
  void card.offsetWidth; // start the entrance again
  card.hidden = false;
}

/** Where the news card is, or null. */
function cardBox() {
  if (!state.event) return null;
  const { left: x, top, width: w, height: h } = $('card').getBoundingClientRect();
  return { x, y: top + scrollY, w, h };
}

const moves = (event) => ['size', 'equal'].map((k) => el('span', {}, NAMES[k], el('b', { class: tone(event.moves[k]) }, percent(event.moves[k]))));

function openEvent(event) {
  hideHint();
  play(false);
  setDay(event.index);
  showEvent(event, true);
}

function tick(now) {
  queued = false;
  const dt = Math.min(0.05, (now - then) / 1000 || 0.016);
  then = now;
  const inView = scrollY < innerHeight;
  const before = state.day;

  if (state.playing) {
    const slope = stage ? stage.tracks[state.kind].track.at(state.day) : { dy: 0, dx: 1 };
    const near = clamp((state.zoom - 0.5) / 0.3, 0, 1);
    // Up close, hills slow the train and drops let it run.
    const pull = 1 + near * clamp((-slope.dy / slope.dx) * 0.75, -0.42, 0.75);
    const want = pace(state.zoom) * SPEEDS[state.speed] * pull;
    state.rate = (state.rate ?? want) + (want - (state.rate ?? want)) * Math.min(1, dt * 2.2);
    state.day = state.goal = Math.min(last, state.day + state.rate * dt);
    if (state.day >= last) {
      play(false);
      if (state.zoom > 0.6) setZoom(VIEWS.side); // the end of the track: step back and see the whole ride
    }
  } else {
    state.rate = undefined;
    const gap = state.goal - state.day;
    state.day = Math.abs(gap) < 0.004 ? state.goal : state.day + gap * (1 - Math.exp(-dt * 11));
  }
  const zoomGap = state.zoomGoal - state.zoom;
  state.zoom = Math.abs(zoomGap) < 0.0006 ? state.zoomGoal : state.zoom + zoomGap * (1 - Math.exp(-dt * 5.5));
  const crowdGap = Number(state.crowd) - state.crowdNow;
  state.crowdNow = Math.abs(crowdGap) < 0.01 ? Number(state.crowd) : state.crowdNow + crowdGap * (1 - Math.exp(-dt * 7));
  // Make room for what is in the picture.
  let roomGap = 0;
  if (stage) {
    const goal = stage.room(state.crowd, state.pick);
    state.range ??= [...goal];
    goal.forEach((v, i) => {
      const gap = v - state.range[i];
      state.range[i] = calm || Math.abs(gap) < 0.05 ? v : state.range[i] + gap * (1 - Math.exp(-dt * 7));
      roomGap ||= Math.abs(v - state.range[i]);
    });
  }
  const look = stage?.rig.look;
  if (look && !looking && (state.playing || state.zoom < 0.5 || state.facing)) {
    look.yaw = Math.abs(look.yaw) < 0.002 ? 0 : look.yaw * Math.exp(-dt * 3);
    look.pitch = Math.abs(look.pitch) < 0.002 ? 0 : look.pitch * Math.exp(-dt * 3);
  }
  if (look && !look.yaw && !look.pitch) state.facing = false;
  // The view opens up a little on the way down.
  const drop = state.playing && !calm && stage ? stage.tracks[state.kind].track.at(state.day) : null;
  const rushGoal = drop ? clamp((-drop.dy / drop.dx) * 1.3, 0, 1) : 0;
  state.rush = Math.abs(rushGoal - state.rush) < 0.004 ? rushGoal : state.rush + (rushGoal - state.rush) * (1 - Math.exp(-dt * 3));

  // The news shows as you reach it and leaves once you are past.
  if (!state.eventHeld || Math.abs(state.event.index - state.day) > 1) {
    const window_ = state.zoom > 0.6 ? [0.8, state.playing ? 3.5 : 1] : [0.5, state.playing ? 9 : 2.5];
    const passing = events.filter((e) => state.day >= e.index - window_[0] && state.day <= e.index + window_[1]).at(-1) ?? null;
    showEvent(state.day >= last && !state.playing ? null : passing);
  }

  readout();
  if (stage && inView) {
    stage.draw({ day: state.day, zoom: state.zoom, kind: state.kind, crowd: state.crowdNow, pick: state.pick, range: state.range, rush: state.rush });
    if (state.event && state.zoom < 0.5) $('card').dataset.spot = corner($('card'), stage, { day: state.day, busy: state.pick >= 0 });
    labels.update(stage, { day: state.day, zoom: state.zoom, kind: state.kind, crowd: state.crowdNow, pick: state.pick, card: cardBox() });
  }
  if (inView) timeline.update(state.day, state.kind);
  const speed = (Math.abs(state.day - before) / dt) || 0;
  const s = stage?.tracks[state.kind].track.at(state.day);
  sound.update({ moving: state.playing && inView, speed, slope: s ? s.dy / s.dx : 0, near: clamp((state.zoom - 0.3) / 0.5, 0.12, 1), day: state.day });
  if (state.playing || state.day !== state.goal || state.zoom !== state.zoomGoal || crowdGap || roomGap || state.rush !== rushGoal || (look && !looking && (state.playing || state.zoom < 0.5 || state.facing) && (look.yaw || look.pitch))) wake();
}

const said = {};
function say(id, text, css) {
  if (said[id] === text) return;
  said[id] = text;
  $(id).textContent = text;
  if (css !== undefined) $(id).className = css;
}

function readout() {
  const whole = Math.round(state.day);
  say('date', whole ? date(market.days[whole]) : 'New Year');
  for (const kind of ['size', 'equal']) {
    const v = market.lines[kind][whole];
    say(`now-${kind}`, percent(v), whole ? tone(v) : '');
  }
  // How far the ride has fallen or climbed since it last turned.
  const line = market.lines[state.kind];
  const leg = stage && legAt(stage.tracks[state.kind].walls.legs, whole);
  const turned = leg ? between(line[leg.from], line[whole]) : 0;
  say('depth', leg ? `${percent(turned)} from the ${leg.from ? `${leg.up ? 'low' : 'high'} of ${date(market.days[leg.from])}` : 'start'}` : '', tone(turned));
  const view = viewAt(state.zoomGoal);
  const free = view !== 'side' && !state.playing;
  $('ride').toggleAttribute('data-free', free);
  say('key', view === 'side' ? '' : free ? 'Drag to look all the way around. Press play to carry on.' : 'The biggest companies ride beside you. Height is the move that day, size is the share of the index.');
  $('hint').hidden = view !== 'side';
  $('key').hidden = view === 'side';
  const { yaw = 0, pitch = 0 } = stage?.rig.look ?? {};
  $('forward').hidden = !free || state.facing || Math.hypot(Math.sin(yaw / 2) * 2, pitch) < 0.3;
  if ($('ride').dataset.view !== view || said.kind !== state.kind) {
    $('ride').dataset.view = view;
    said.kind = state.kind;
    for (const b of $('views').children) b.setAttribute('aria-pressed', String(b.dataset.view === view));
    for (const b of $('kinds').children) b.setAttribute('aria-pressed', String(b.dataset.kind === state.kind));
  }
  $('crowd').setAttribute('aria-pressed', String(state.crowd));
  const zoom = Math.round(state.zoom * 1000);
  if (said.zoom !== zoom) {
    said.zoom = zoom;
    if (document.activeElement !== $('zoom') || !$('zoom').matches(':active')) $('zoom').value = zoom;
    $('zoom').style.setProperty('--fill', `${zoom / 10}%`);
    $('zoom').setAttribute('aria-valuetext', { side: 'From the side', chase: 'Behind the train', seat: 'In the front seat' }[view]);
  }
  const chosen = $('chosen');
  chosen.hidden = state.pick < 0;
  if (state.pick >= 0) {
    say('chosen-name', market.companies[state.pick].name);
    const g = grown(market, state.pick, whole);
    say('chosen-move', g > 0 ? percent((g - 1) * 100) : 'Not in the index', g > 0 ? tone((g - 1) * 100) : 'soft');
  }
}

function measure() {
  const dock = $('dock').offsetHeight;
  $('ride').style.setProperty('--dock', `${dock}px`);
  const top = $('top').offsetHeight + 10;
  $('ride').style.setProperty('--head', `${top}px`);
  stage?.resize({ top, bottom: dock });
  wake();
}

/* Below the ride */

const table = new Table({ head: $('table-head'), body: $('table-body'), search: $('search'), sector: $('sector'), count: $('found'), more: $('more'), onPick: (row) => pickCompany(row, { show: true }) });
const balance = new Balance({ canvas: $('beam'), tip: $('tip'), onPick: (row) => pickCompany(row, { show: true }) });

function choosePeriod(period) {
  for (const b of $('periods').children) b.setAttribute('aria-pressed', String(b.dataset.id === period.id));
  const s = study(market, period);
  showReasons(market, s, period, (row) => pickCompany(row, { show: true }));
  balance.load(s.rows, s.totals);
  table.load(s.rows, state.pick);
  $('companies-text').textContent = `${longDate(period.from)} to ${longDate(period.to)}. Points are what a company added to each index. Pick one to follow it on the ride.`;
}

$('periods').append(...PERIODS.map((p) => el('button', { type: 'button', 'data-id': p.id, onclick: () => choosePeriod(p) }, p.name)));
$('even').addEventListener('input', (e) => {
  e.target.style.setProperty('--fill', `${e.target.value}%`);
  balance.set(e.target.value / 100);
});

$('events').append(...events.map((event) => el('li', {},
  el('time', { datetime: event.day }, longDate(event.day)),
  el('h3', {}, event.title),
  el('p', {}, event.text),
  el('p', { class: 'moves' }, ...moves(event)),
  el('div', { class: 'foot' },
    el('button', { type: 'button', onclick: () => { play(false); setDay(event.index - 3, { quick: true }); setZoom(VIEWS.seat); scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); setTimeout(() => play(true), calm ? 0 : 900); } }, 'Ride Into It'),
    event.url && el('a', { href: event.url, target: '_blank', rel: 'noopener' }, event.source)),
)));

$('method').textContent = `Every day from the last close of 2025 to ${longDate(market.days[last])}, the page adds up what each company did: its weight the night before, times its own move. The total stays within ${market.widestGap.size.toFixed(2)} points of the real S&P 500 and ${market.widestGap.equal.toFixed(2)} points of the real equal weight index all year. ${market.companies.length} companies were in the index at some point in 2026, about 500 at a time.`;
$('dividends').textContent = `With dividends, SPY returned ${percent(market.withDividends.SPY)} and RSP ${percent(market.withDividends.RSP)}.`;

/* Controls */

try {
  stage = new Stage({
    canvas: $('scene'), market, events,
    on: {
      zoom: (by) => { hideHint(); setZoom(state.zoomGoal + by); },
      day: (day) => { hideHint(); if (state.playing) play(false); setDay(day); },
      jump: (day) => { hideHint(); setDay(day, { quick: state.playing }); },
      look: () => { looking = true; state.facing = false; wake(); },
      release: () => { looking = false; stage?.rig.settle(); wake(); },
      pick: (row) => pickCompany(row),
      event: openEvent,
      hover: (row, at) => {
        const tip = $('hover');
        const crowded = state.crowd || state.pick >= 0;
        tip.hidden = !(row >= 0 && crowded);
        if (tip.hidden) return;
        const g = grown(market, row, Math.round(state.day));
        tip.replaceChildren(market.companies[row].name, el('b', { class: tone((g - 1) * 100, 0) }, g > 0 ? percent((g - 1) * 100, 0) : ''));
        tip.style.transform = `translate(${Math.min(at.x + 14, innerWidth - 230)}px, ${at.y - 36}px)`;
      },
    },
  });
  labels = new Labels($('labels'), market, events, { onEvent: openEvent });
} catch (problem) {
  console.error(problem);
  $('no-webgl').hidden = false;
}
timeline = new Timeline({ canvas: $('mini'), input: $('scrub'), market, events, describe: (d) => `${longDate(market.days[d])}, S&P 500 ${percent(market.size[d])}, equal weight ${percent(market.equal[d])}`, onDay: (d) => { hideHint(); if (state.playing) play(false); setDay(d); } });

$('play').addEventListener('click', () => play());
$('views').addEventListener('click', (e) => {
  const view = e.target.dataset?.view;
  if (!view) return;
  hideHint();
  if (view !== 'side' && state.goal >= last - 0.01) setDay(0, { quick: true });
  setZoom(VIEWS[view]);
});
$('kinds').addEventListener('click', (e) => {
  if (!e.target.dataset?.kind) return;
  state.kind = e.target.dataset.kind;
  wake();
});
$('crowd').addEventListener('click', () => { state.crowdAsked = true; state.crowd = !state.crowd; wake(); });
$('zoom').addEventListener('input', (e) => { hideHint(); setZoom(e.target.value / 1000); });
$('zoom-in').addEventListener('click', () => { hideHint(); setZoom(state.zoomGoal + 0.125); });
$('zoom-out').addEventListener('click', () => setZoom(state.zoomGoal - 0.125));
$('speed').addEventListener('click', () => {
  state.speed = (state.speed + 1) % SPEEDS.length;
  $('speed').textContent = `${SPEEDS[state.speed] === 0.5 ? '½' : SPEEDS[state.speed]}×`;
  $('speed').setAttribute('aria-label', `Speed, ${SPEEDS[state.speed]} times`);
});
$('sound').addEventListener('click', async () => $('sound').setAttribute('aria-pressed', String(await sound.toggle())));
const faceForward = () => { stage?.rig.settle(); state.facing = true; if (calm && stage) Object.assign(stage.rig.look, { yaw: 0, pitch: 0 }); wake(); };
$('forward').addEventListener('click', faceForward);
$('chosen-clear').addEventListener('click', () => pickCompany(-1, { show: true }));

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || scrollY > innerHeight * 0.6 || /^(INPUT|SELECT|BUTTON|A)$/.test(e.target.tagName)) return;
  const step = e.shiftKey ? 5 : 1;
  const turn = { a: [70, 0], d: [-70, 0], w: [0, 50], s: [0, -50] }[e.key.toLowerCase()];
  if (turn && stage && state.zoom > 0.65) {
    e.preventDefault();
    state.facing = false;
    stage.rig.turn(...turn);
    return wake();
  }
  const act = {
    0: faceForward,
    ' ': () => play(), ArrowLeft: () => setDay(Math.round(state.goal) - step), ArrowRight: () => setDay(Math.round(state.goal) + step),
    '+': () => setZoom(state.zoomGoal + 0.1), '=': () => setZoom(state.zoomGoal + 0.1), '-': () => setZoom(state.zoomGoal - 0.1),
    1: () => setZoom(VIEWS.side), 2: () => setZoom(VIEWS.chase), 3: () => setZoom(VIEWS.seat), Home: () => setDay(0), End: () => setDay(last),
  }[e.key];
  if (!act) return;
  e.preventDefault();
  hideHint();
  if (e.key.startsWith('Arrow') && state.playing) play(false);
  act();
});
new ResizeObserver(measure).observe($('ride'));
new ResizeObserver(measure).observe($('dock'));
let relay = 0;
addEventListener('resize', () => { clearTimeout(relay); relay = setTimeout(() => balance.layout(), 120); });
addEventListener('scroll', () => { if (scrollY < innerHeight) wake(); }, { passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden && state.playing) play(false); });

choosePeriod(PERIODS[0]);
measure();
