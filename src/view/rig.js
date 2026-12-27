import * as THREE from '../../vendor/three/three.module.min.js';
import { NEAR, frame } from '../core/zoom.js';
import { DAY, PERCENT } from '../core/track.js';
import { seat } from './rails.js';

const UP = new THREE.Vector3(0, 1, 0);
const mix = THREE.MathUtils.lerp;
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
  }

  resize(width, height, pads) {
    Object.assign(this, { width, height, pads });
  }

  /** @param {number} day @param {number} zoom @param {ReturnType<import('../core/track.js').layTrack>} track */
  update(day, zoom, track, crowd = 0, range = TRACKS) {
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
    let lens = SIDE_LENS;
    const upright = height / width;

    if (f.swing > 0) {
      // Round to the back: turn, rise and close in together, always about the train.
      const ahead = (this.ahead ??= {});
      seat(track.at(Math.min(last, day + 1.1)), this.scale, ahead);
      const chord = (this.chord ??= new THREE.Vector3()).copy(track.at(Math.min(last, day + 1.4))).multiply(this.scale).sub(spot.at);
      if (chord.lengthSq() < 9) chord.copy(spot.ahead).multiplyScalar(20);
      const heading = Math.atan2(chord.z, chord.x) + this.look.yaw;
      const climb = Math.atan2(chord.y, Math.hypot(chord.x, chord.z));
      const from = eye.clone().sub(spot.at);
      const radius = mix(Math.log(from.length()), Math.log(upright > 1.2 ? 17 : 14.5), f.swing);
      const turn = mix(Math.PI / 2, heading + Math.PI, f.swing);
      const rise = mix(Math.asin(from.y / from.length()), 0.25 - climb * 0.3 - this.look.pitch, f.swing);
      const r = Math.exp(radius);
      const behind = new THREE.Vector3(Math.cos(turn) * Math.cos(rise), Math.sin(rise), Math.sin(turn) * Math.cos(rise)).multiplyScalar(r).add(spot.at);
      behind.x += (centre * DAY * f.squeeze - spot.at.x) * (1 - f.swing);
      eye.copy(behind);
      // Behind a steep drop the track is above the train. Stay on top of it, never underneath.
      const over = track.at(Math.min(last, Math.max(0, eye.x / (DAY * f.squeeze))));
      const beside = Math.min(1, Math.abs(eye.z - over.z * this.scale.z) / 14);
      const under = over.y + 5.5 - eye.y;
      eye.y += 2 * Math.log1p(Math.exp(Math.min(60, under) / 2)) * (1 - beside * beside) * f.swing;
      const front = new THREE.Vector3(Math.cos(heading), Math.sin(climb) * 0.5, Math.sin(heading)).multiplyScalar(9).add(spot.at);
      front.y += 2.4;
      aim.lerp(front, f.swing);
      lens = mix(SIDE_LENS, upright > 1.2 ? 72 : 58, f.swing);

      if (f.board > 0) {
        const head = (this.head ??= new THREE.Vector3()).copy(spot.at).addScaledVector(spot.up, 2.02).addScaledVector(spot.ahead, 0.25);
        // Look where the track goes, but never so far over the edge that all you see is the car.
        const level = Math.asin(spot.ahead.y);
        const tilt = level + Math.min(0.3, Math.max(-0.2, climb * 0.8 - level)) + this.look.pitch - 0.02;
        const out = new THREE.Vector3(Math.cos(heading) * Math.cos(tilt), Math.sin(tilt), Math.sin(heading) * Math.cos(tilt)).multiplyScalar(20).add(head);
        // Over the riders' heads on the way in, not through them.
        eye.lerp(head, f.board);
        eye.y += Math.sin(f.board * Math.PI) * 1.4;
        aim.lerp(out, f.board);
        lens = mix(lens, upright > 1.2 ? 86 : 74, f.board);
      }
    }

    camera.up.copy(UP).lerp(spot.up, f.board * 0.65).normalize();
    camera.fov = lens;
    camera.aspect = width / height;
    // Slide the picture so the middle of the year sits between the numbers above and the controls below.
    const shift = ((pads.bottom - pads.top) / 2) * (1 - f.swing) + (pads.bottom * 0.28) * f.swing;
    camera.setViewOffset(width, height, 0, shift, width, height);
    camera.near = mix(5, 0.12, f.swing);
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    this.pixels = height / f.height; // pixels for each unit, from the side
  }

  /** Where a point of the year lands on screen, in pixels. */
  project(x, y, z, out = {}) {
    const v = (this.v ??= new THREE.Vector3()).set(x, y, z).multiply(this.scale);
    out.away = v.distanceTo(this.camera.position);
    v.applyMatrix4(this.camera.matrixWorldInverse);
    out.front = v.z < -this.camera.near;
    v.applyMatrix4(this.camera.projectionMatrix);
    out.x = ((v.x + 1) / 2) * this.width;
    out.y = ((1 - v.y) / 2) * this.height;
    return out;
  }

  /** From the side: the day under a pixel. */
  dayAt(x) {
    return this.centre + ((x - this.width / 2) / this.width) * this.frame.span;
  }
}
