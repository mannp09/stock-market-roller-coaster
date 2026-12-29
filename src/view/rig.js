import * as THREE from '../../vendor/three/three.module.min.js';
import { NEAR, frame } from '../core/zoom.js';
import { DAY, FLOOR, PERCENT } from '../core/track.js';
import { seat } from './rails.js';

const UP = new THREE.Vector3(0, 1, 0);
const mix = THREE.MathUtils.lerp;
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const turned = new THREE.Matrix4();
const SIDE_LENS = 24;
export const TRACKS = [-9.5, 18.6]; // percent; the bottom and top of the year with some air
export const ALL = [-66, 108]; // the same with every company in the picture

/** The camera. It slides from a chart seen from the side, round behind the train and into the front seat. */
export class Rig {
  constructor(last) {
    this.last = last;
    this.camera = new THREE.PerspectiveCamera(SIDE_LENS, 1, 0.1, 12000);
    this.look = { yaw: 0, pitch: 0 };
    this.scale = new THREE.Vector3(1, 1, 1);
    this.target = new THREE.Vector3();
    this.width = this.height = 1;
    this.pads = { top: 0, bottom: 0 };
    this.form = { eye: new THREE.Vector3(), turn: new THREE.Quaternion(), lens: SIDE_LENS, shift: 0 }; // you, facing forward
  }

  resize(width, height, pads) {
    Object.assign(this, { width, height, pads });
  }

  /** @param {number} day @param {number} zoom @param {ReturnType<import('../core/track.js').layTrack>} track */
  update(day, zoom, track, crowd = 0, range = TRACKS, rush = 0) {
    const { camera, last, width, height, pads } = this;
    const clear = Math.max(120, height - pads.top - pads.bottom);
    const away = Math.max(0, 1 - zoom / 0.4);
    this.wide = crowd * away;
    const [low, high] = [mix(TRACKS[0], range[0], away), mix(TRACKS[1], range[1], away)];
    const tall = ((high - low) * PERCENT * height) / clear;
    const days = last * (width < 700 ? 1.14 : 1.24); // room for the names at the end of the lines
    const f = (this.frame = frame(zoom, { aspect: width / height, days, tall, unit: DAY }));
    this.scale.set(f.squeeze, 1, mix(0.02, 1, f.swing));

    // From the side.
    const place = track.at(day);
    const spot = seat(place, this.scale, (this.spot ??= {}));
    const half = f.span / 2;
    const edge = (days - last) * (width < 700 ? 0.7 : 0.24);
    const centre = half * 2 >= days ? days / 2 - edge : Math.min(Math.max(day, half - edge), days - edge - half);
    this.centre = centre;
    const near = 1 - (f.height - NEAR) / Math.max(1, tall - NEAR);
    const middle = mix(((low + high) / 2) * PERCENT, place.y, Math.min(1, Math.max(0, near)));
    const far = f.height / (2 * Math.tan(THREE.MathUtils.degToRad(SIDE_LENS / 2)));
    const aim = this.target.set(centre * DAY * f.squeeze, middle, 0);
    const eye = camera.position.copy(aim);
    eye.z += far;
    this.shift = ((pads.bottom - pads.top) / 2) * (1 - f.swing) + (pads.bottom * 0.28) * f.swing;
    let lens = SIDE_LENS;
    camera.up.copy(UP);
    if (f.swing > 0) {
      const ahead = (this.chord ??= new THREE.Vector3()).copy(track.at(Math.min(last, day + 1.4))).multiply(this.scale).sub(spot.at);
      if (ahead.lengthSq() < 9) ahead.copy(spot.ahead).multiplyScalar(20);
      const way = { heading: Math.atan2(ahead.z, ahead.x), climb: Math.atan2(ahead.y, Math.hypot(ahead.x, ahead.z)), from: eye.clone(), aside: (centre * DAY * f.squeeze - spot.at.x) * (1 - f.swing) };
      // First the way you face when you face forward. The big companies keep their places in front of that.
      lens = this.#sit(track, way, 0, 0, eye, aim) + rush * 6 * f.swing;
      const { form } = this;
      camera.up.lerp(spot.up, f.board * 0.65).normalize();
      form.eye.copy(eye);
      form.turn.setFromRotationMatrix(turned.lookAt(eye, aim, camera.up));
      form.lens = lens;
      form.shift = this.shift;
      // Then the way you have turned your head.
      const { yaw, pitch } = this.look;
      if (yaw || pitch) {
        this.#sit(track, way, yaw, pitch, eye, aim);
        camera.up.copy(UP).lerp(spot.up, f.board * 0.65 * Math.max(0, Math.cos(yaw))).normalize();
      }
    }

    camera.fov = lens;
    camera.aspect = width / height;
    // Slide the picture so the middle of the year sits between the numbers above and the controls below.
    camera.setViewOffset(width, height, 0, this.shift, width, height);
    camera.near = mix(5, 0.12, f.swing);
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    this.pixels = height / f.height; // pixels for each unit, from the side
  }

  /** Behind the train or in the front seat, with your head turned by `yaw` and tipped by `pitch`. Returns the lens. */
  #sit(track, { heading: ahead, climb, from: start, aside }, yaw, pitch, eye, aim) {
    const { spot, scale, last, frame: f } = this;
    const upright = this.height / this.width > 1.2;
    const heading = ahead + yaw;
    const toward = Math.cos(yaw); // 1 facing forward, -1 facing back, where every hill runs the other way
    // Round to the back: turn, rise and close in together, always about the train.
    const from = start.clone().sub(spot.at);
    const back = (upright ? 17 : 14.5) * (1 + 0.45 * (1 - toward) + 0.5 * Math.max(0, pitch));
    const r = Math.exp(mix(Math.log(from.length()), Math.log(back), f.swing));
    const turn = mix(Math.PI / 2, heading + Math.PI, f.swing);
    const rise = mix(Math.asin(from.y / from.length()), clamp(0.25 - climb * 0.3 * toward + pitch, -0.9, 1.45), f.swing);
    eye.set(Math.cos(turn) * Math.cos(rise), Math.sin(rise), Math.sin(turn) * Math.cos(rise)).multiplyScalar(r).add(spot.at);
    eye.x += aside;
    // Behind a steep drop the track is above the train. Stay on top of it, never underneath.
    const over = track.at(clamp(eye.x / (DAY * scale.x), 0, last));
    const beside = Math.min(1, Math.abs(eye.z - over.z * scale.z) / 14);
    const under = over.y + 5.5 - eye.y;
    eye.y += 2 * Math.log1p(Math.exp(Math.min(60, under) / 2)) * (1 - beside * beside) * f.swing;
    eye.y = Math.max(eye.y, FLOOR + 2);
    const front = new THREE.Vector3(Math.cos(heading), Math.sin(climb) * 0.5 * toward, Math.sin(heading)).multiplyScalar(9 * Math.cos(clamp(pitch, 0, 1.5))).add(spot.at);
    front.y += 2.4;
    aim.lerp(front, f.swing);
    let lens = mix(SIDE_LENS, upright ? 72 : 58, f.swing);

    if (f.board > 0) {
      // Looking back, you sit up to see over the row behind.
      const head = new THREE.Vector3().copy(spot.at).addScaledVector(spot.up, 2.02 + 0.8 * (1 - toward)).addScaledVector(spot.ahead, 0.25 + 0.4 * (1 - toward));
      // Look where the track goes, but never so far over the edge that all you see is the car.
      const level = Math.asin(spot.ahead.y);
      const tilt = clamp((level + Math.min(0.3, Math.max(-0.2, climb * 0.8 - level))) * toward + pitch - 0.02, -1.45, 1.45);
      const out = new THREE.Vector3(Math.cos(heading) * Math.cos(tilt), Math.sin(tilt), Math.sin(heading) * Math.cos(tilt)).multiplyScalar(20).add(head);
      // Over the riders' heads on the way in, not through them.
      eye.lerp(head, f.board);
      eye.y += Math.sin(f.board * Math.PI) * 1.4;
      aim.lerp(out, f.board);
      lens = mix(lens, upright ? 86 : 74, f.board);
    }
    return lens;
  }

  /** Turn your head by a drag in pixels. The picture follows the finger. */
  turn(dx, dy) {
    const { look } = this;
    const speed = Math.max(0.005, 2.9 / this.width);
    look.yaw -= dx * speed;
    const seat = this.frame.board > 0.5;
    look.pitch = clamp(look.pitch + dy * speed * 0.8, seat ? -1.35 : -1, seat ? 1.35 : 1.2);
  }

  /** The same way, counted the short way round, so facing forward again never spins. */
  settle() {
    this.look.yaw = Math.atan2(Math.sin(this.look.yaw), Math.cos(this.look.yaw));
  }

  /** Where a point of the year lands on screen, in pixels. */
  project(x, y, z, out = {}) {
    return this.screen((this.v ??= new THREE.Vector3()).set(x, y, z).multiply(this.scale), out);
  }

  /** The same for a point that is not squeezed with the year. Changes `v`. */
  screen(v, out = {}) {
    out.away = v.distanceTo(this.camera.position);
    v.applyMatrix4(this.camera.matrixWorldInverse);
    out.front = v.z < -this.camera.near;
    v.applyMatrix4(this.camera.projectionMatrix);
    out.x = ((v.x + 1) / 2) * this.width;
    out.y = ((1 - v.y) / 2) * this.height;
    return out;
  }

  /** 0 for a point behind the date and the numbers at the top, 1 once it is clear of them. */
  clear(x, y, z) {
    const p = this.project(x, y, z, (this.q ??= {}));
    return p.front ? Math.min(1, Math.max(0, (p.y - this.pads.top) / 14)) : 1;
  }

  /** From the side: the day under a pixel. */
  dayAt(x) {
    return this.centre + ((x - this.width / 2) / this.width) * this.frame.span;
  }
}
