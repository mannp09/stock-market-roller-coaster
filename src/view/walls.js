import * as THREE from '../../vendor/three/three.module.min.js';
import { between, legAt, legs, milestones } from '../core/depth.js';
import { DAY, PERCENT } from '../core/track.js';
import { COLORS } from './colors.js';
import { signed } from './format.js';
import { seat } from './rails.js';
import { sign, upright } from './scenery.js';

const STEPS = 8; // slices for each day
const ASIDE = 15; // from the track to its wall
const whole = { x: 1, y: 1, z: 1 };
const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));

/**
 * The depth of the ride, made visible. Beside every fall a red wall reaches up to the high it began from.
 * Beside every climb a green one reaches down to the low. Lines cross it every few percent, and a number
 * stands where the track passes each one.
 * @param {object} track
 * @param {{turn: number, step: number, outside: 1|-1}} options percent that counts as a turn, percent
 *   between lines, and which side of the track is free
 */
export function buildWalls(track, { turn, step, outside }) {
  const values = Array.from({ length: track.last + 1 }, (_, day) => track.percent(day));
  const list = legs(values, turn);
  const position = [];
  const depth = [];
  const tint = [];
  const index = [];
  const s = {};
  for (const leg of list) {
    const start = values[leg.from];
    const color = new THREE.Color(leg.up ? COLORS.up : COLORS.down);
    for (let i = 0; i <= (leg.to - leg.from) * STEPS; i++) {
      seat(track.at(leg.from + i / STEPS), whole, s);
      const now = s.at.y / PERCENT;
      const n = position.length / 3;
      for (const v of [start, now]) {
        position.push(s.at.x, v * PERCENT, s.at.z + outside * ASIDE);
        depth.push(Math.abs(between(start, v)));
        tint.push(color.r, color.g, color.b);
      }
      if (i) index.push(n - 2, n - 1, n, n - 1, n + 1, n);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('depth', new THREE.Float32BufferAttribute(depth, 1));
  geometry.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3));
  geometry.setIndex(index);
  const paint = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uAlpha: { value: 1 }, uLines: { value: 1 }, uStep: { value: step }, uSpan: { value: new THREE.Vector2() } },
    vertexShader: 'attribute float depth; attribute vec3 tint; varying float vDepth; varying vec3 vTint; varying float vFar; varying float vAlong; void main() { vDepth = depth; vAlong = position.x; vTint = tint; vec4 eye = modelViewMatrix * vec4(position, 1.0); vFar = length(eye.xyz); gl_Position = projectionMatrix * eye; }',
    fragmentShader: /* glsl */ `
      uniform float uAlpha; uniform float uLines; uniform float uStep; uniform vec2 uSpan;
      varying float vDepth; varying vec3 vTint; varying float vFar; varying float vAlong;
      float line(float v, float px) { float w = fwidth(v); return 1.0 - smoothstep(w * px, w * (px + 1.2), abs(v)); }
      void main() {
        // From the side only the fall or climb you are in, as far as you have come.
        float mine = max(uLines, step(uSpan.x, vAlong) * step(vAlong, uSpan.y));
        float g = vDepth / uStep;
        float every = line(fract(g - 0.5) - 0.5, 0.4) * (1.0 - smoothstep(0.15, 0.5, fwidth(g)));
        float rim = line(vDepth, 1.4);
        float glow = 0.13 + 0.10 * exp(-vDepth * 0.35);
        float alpha = max(glow, max(every * 0.42, rim * 0.95) * uLines);
        gl_FragColor = vec4(vTint, alpha * uAlpha * mine * mix(1.0, exp(-vFar * 0.0016), uLines));
        #include <colorspace_fragment>
      }`,
  });
  const wall = new THREE.Mesh(geometry, paint);
  wall.frustumCulled = false;
  wall.renderOrder = 0;

  const marks = new THREE.Group();
  const plate = new THREE.PlaneGeometry(6.4, 3.2);
  for (const leg of list) {
    for (const mark of milestones({ at: track.percent }, leg, step)) {
      seat(track.at(mark.day), whole, s);
      const map = sign([
        { text: `${signed(mark.change, 0)}%`, size: 104, y: 78, color: leg.up ? COLORS.up : COLORS.down },
        { text: leg.up ? 'From The Low' : 'From The High', size: 40, y: 166, color: '#f5f5f7', weight: 700 },
      ], { width: 416, height: 208 });
      const words = new THREE.Mesh(plate, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
      words.position.copy(s.at).addScaledVector(s.right, -outside * 6.6);
      words.position.y += 3.4;
      words.userData.day = mark.day;
      marks.add(words);
    }
  }
  return {
    legs: list,
    wall,
    marks,
    /** @param {{alpha: number, near: number, day: number, rig: object}} view `near` is 0 from the side and 1 on the ride */
    show({ alpha, near, day, rig }) {
      wall.visible = alpha > 0.01;
      paint.uniforms.uAlpha.value = alpha;
      paint.uniforms.uLines.value = near;
      paint.uniforms.uSpan.value.set((legAt(list, Math.ceil(day))?.from ?? 0) * DAY, day * DAY);
      marks.visible = wall.visible && near > 0.4;
      if (!marks.visible) return;
      for (const mark of marks.children) {
        const ahead = mark.userData.day - day;
        const amount = clamp((ahead - 0.6) / 0.6) * clamp((42 - ahead) / 12) * rig.clear(mark.position.x, mark.position.y + 1.4, mark.position.z);
        mark.visible = amount > 0.01;
        mark.material.opacity = amount * near;
        upright(mark, rig.camera);
      }
    },
  };
}
