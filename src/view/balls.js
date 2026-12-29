import * as THREE from '../../vendor/three/three.module.min.js';
import { atSeat, dayMove, seatGiants } from '../core/giants.js';
import { DAY, PERCENT, bend } from '../core/track.js';
import { COLORS } from './colors.js';

export const MOST = 10; // balls on a wide screen
const LEAD = 48; // units in front of you
const FULL = 0.08; // a company with this share of the index is a ball of full size
const REACH = 12; // percent from the line to the edge of the picture. A bigger day makes the whole scale smaller, so every height stays true
const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));
const mix = THREE.MathUtils.lerp;

const REST = new THREE.Color('#8e8e93');
const UP = new THREE.Color(COLORS.up);
const DOWN = new THREE.Color(COLORS.down);

/**
 * The biggest companies as balls. The area of a ball is the company's share of the index.
 * On the ride they fly beside you and their height is their move that day, measured from a line at 0%.
 * From the side each one sits on its own trail.
 */
export class Balls {
  /** @param {{count: number, rows: number[], heft: Function, grown: Function, lanes: Map<number, {z: number}>}} market */
  constructor(market) {
    this.market = market;
    this.plans = new Map();
    this.group = new THREE.Group();
    const ball = new THREE.SphereGeometry(1, 40, 28);
    const post = new THREE.CylinderGeometry(1, 1, 1, 8);
    this.zero = [-1, 1].map(() => {
      const mesh = new THREE.Mesh(post, new THREE.MeshBasicMaterial({ color: '#c7c7cc', transparent: true, opacity: 0.4, depthWrite: false }));
      this.group.add(mesh);
      return mesh;
    });
    this.items = Array.from({ length: MOST }, () => {
      const paint = new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.24, metalness: 0.1, emissiveIntensity: 0.34, envMapIntensity: 1.7 });
      const stem = new THREE.Mesh(post, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false }));
      const body = new THREE.Mesh(ball, paint);
      stem.renderOrder = 49; // over the track, so nothing hides a ball or its number
      body.renderOrder = 50;
      this.group.add(body, stem);
      return { body, stem, paint, row: -1, show: 0, at: new THREE.Vector3(), foot: new THREE.Vector3() };
    });
    this.group.traverse((o) => { o.frustumCulled = false; });
  }

  #plan(seats) {
    if (!this.plans.has(seats)) this.plans.set(seats, seatGiants(this.market, seats));
    return this.plans.get(seats);
  }

  /** @param {import('./rig.js').Rig} rig @param {number} crowd are the companies out, 0 to 1 */
  update(rig, day, crowd) {
    const { market, items } = this;
    const { swing } = rig.frame;
    const { width, height, pads, form } = rig;
    const grow = mix(crowd, 1, clamp((swing - 0.3) / 0.5));
    this.group.visible = grow > 0.01;
    this.ride = swing > 0.5;
    if (!this.group.visible) {
      for (const item of items) Object.assign(item, { show: 0, px: null });
      return;
    }
    const seats = width < 700 ? 6 : width < 1100 ? 8 : MOST;
    const plan = this.#plan(seats);
    const side = seats / 2;

    // Room on screen for a full move up and a full move down, and what that is in units where the balls fly.
    const middle = height / 2 - form.shift;
    const words = 44;
    const news = width < 700 ? 58 : width < 1081 ? 74 : 0; // on a phone or a tablet the news card sits over them
    const [above, below] = [middle - pads.top - words - news, height - pads.bottom - middle - words];
    const unit = (2 * LEAD * Math.tan(THREE.MathUtils.degToRad(form.lens / 2))) / height; // units in a pixel
    const reach = Math.max(60, (above + below) / 2);
    const base = ((above - below) / 2) * unit; // the height of 0%
    const biggest = (width < 700 ? 22 : width < 1100 ? 30 : 40) * unit;
    const live_ = items.map((_, k) => (k < seats ? atSeat(market, plan, k, day) : null));
    const wide = (live) => biggest * Math.sqrt(live.heft / FULL);
    // Units for one percent: the usual, or less on a day when someone would leave the picture.
    const each = Math.min((reach / REACH) * unit, ...live_.filter((l) => l?.move).map((l) => (reach * unit - wide(l)) / Math.abs(l.move * l.here)));
    const across = (k) => (width / 2) * mix(width < 700 ? 0.35 : 0.27, 0.86, side > 1 ? k / (side - 1) : 0) * unit;
    const place = (x, y, out) => out.set(x, y, -LEAD).applyQuaternion(form.turn).add(form.eye);
    const thin = 0.9 * unit;

    this.zero.forEach((line, i) => {
      const way = i ? 1 : -1;
      const near = across(0) - biggest * 0.9;
      const far = across(side - 1) + biggest * 0.9;
      place((way * (near + far)) / 2, base, line.position);
      line.quaternion.copy(form.turn).multiply(FLAT);
      line.scale.set(thin * 0.6, far - near, thin * 0.6);
      line.visible = swing > 0.85;
      line.material.opacity = 0.42 * clamp((swing - 0.85) / 0.15);
    });

    items.forEach((item, k) => {
      const live = live_[k];
      item.px = null;
      item.show = live && live.heft > 0 ? grow * live.here : 0;
      item.body.visible = item.show > 0.01;
      item.stem.visible = item.body.visible && swing > 0.6;
      if (!item.body.visible) return;
      const { row } = live;
      const whole = Math.min(market.count - 1, Math.round(day));
      item.row = row;
      item.move = dayMove(market.grown, row, whole);
      item.value = (market.grown(row, whole) - 1) * 100;
      const x = (k % 2 ? -1 : 1) * across(k >> 1);
      const lift = live.move * each;
      place(x, base + lift, item.at);
      place(x, base, item.foot);
      let r = wide(live);
      item.paint.depthTest = item.stem.material.depthTest = !this.ride;
      if (swing < 1) {
        // On its own trail, until the camera has come round.
        const i = Math.min(market.count - 2, Math.floor(day));
        const [a, b] = [market.grown(row, i), market.grown(row, i + 1)];
        const grown = b > 0 ? a + (b - a) * (day - i) : a;
        trail.set(day * DAY, (grown - 1) * 100 * PERCENT, bend(day).z + market.lanes.get(row).z).multiply(rig.scale);
        item.at.lerp(trail, 1 - swing);
        r = mix((3 + 13 * Math.sqrt(live.heft / FULL)) / rig.pixels, r, swing);
      }
      item.radius = r * item.show;
      const px = rig.screen(spare.copy(item.at), {});
      if (px.front) item.px = { x: px.x, y: px.y, r: item.radius / (this.ride ? unit : 1 / rig.pixels) };
      item.body.position.copy(item.at);
      // A wide lens stretches things near the edge of the picture. Press each ball by as much, so it stays round.
      const v = spare.copy(item.at).applyMatrix4(rig.camera.matrixWorldInverse);
      const flat = this.ride && v.z < 0 ? -v.z / v.length() : 1;
      item.body.quaternion.copy(rig.camera.quaternion).multiply(roll.setFromAxisAngle(AXIS, Math.atan2(v.y, v.x)));
      item.body.scale.set(item.radius * flat, item.radius, item.radius * flat);
      const said = (this.ride ? item.move : item.value) || 0; // the color goes with the number, not with the glide
      item.paint.color.copy(REST).lerp(said < 0 ? DOWN : UP, clamp(Math.abs(said) / (this.ride ? 1 : 4)));
      item.paint.emissive.copy(item.paint.color);
      if (item.stem.visible) {
        const long = Math.max(0, Math.abs(lift) - item.radius);
        item.stem.position.copy(item.foot).lerp(item.at, long / 2 / Math.max(0.001, Math.abs(lift)));
        item.stem.quaternion.copy(form.turn);
        item.stem.scale.set(thin * 1.5, Math.max(0.001, long), thin * 1.5);
        item.stem.material.color.copy(item.paint.color);
        item.stem.material.opacity = 0.75 * clamp((swing - 0.85) / 0.15) * item.show;
      }
    });
  }
}
const AXIS = new THREE.Vector3(0, 0, 1);
const FLAT = new THREE.Quaternion().setFromAxisAngle(AXIS, Math.PI / 2);
const roll = new THREE.Quaternion();
const trail = new THREE.Vector3();
const spare = new THREE.Vector3();
