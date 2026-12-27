import * as THREE from '../../vendor/three/three.module.min.js';
import { FLOOR } from '../core/track.js';
import { COLORS } from './colors.js';

const STEPS = 8; // rings of the tubes for each day
const UP = new THREE.Vector3(0, 1, 0);

/** The way a train sits at a point: ahead, up and to the right, after the year is squeezed. */
export function seat(place, scale, out = {}) {
  const ahead = (out.ahead ??= new THREE.Vector3()).set(place.dx * scale.x, place.dy * scale.y, place.dz * scale.z).normalize();
  const right = (out.right ??= new THREE.Vector3()).crossVectors(ahead, UP).normalize();
  const up = (out.up ??= new THREE.Vector3()).crossVectors(right, ahead);
  const lean = -place.lean * Math.min(1, scale.z);
  const c = Math.cos(lean);
  const s = Math.sin(lean);
  const [rx, ry, rz] = [right.x, right.y, right.z];
  right.set(rx * c + up.x * s, ry * c + up.y * s, rz * c + up.z * s);
  up.set(up.x * c - rx * s, up.y * c - ry * s, up.z * c - rz * s);
  (out.at ??= new THREE.Vector3()).set(place.x * scale.x, place.y * scale.y, place.z * scale.z);
  return out;
}

const whole = { x: 1, y: 1, z: 1 };

function tubes(track, parts) {
  const rings = track.last * STEPS + 1;
  const sides = 6;
  const count = parts.length * rings * sides;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const index = [];
  const s = {};
  let v = 0;
  for (const { right, up, radius } of parts) {
    for (let ring = 0; ring < rings; ring++) {
      seat(track.at(ring / STEPS), whole, s);
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        const [c, n] = [Math.cos(a), Math.sin(a)];
        for (let axis = 0; axis < 3; axis++) {
          const key = 'xyz'[axis];
          const out = s.right[key] * c + s.up[key] * n;
          normal[v * 3 + axis] = out;
          position[v * 3 + axis] = s.at[key] + s.right[key] * right + s.up[key] * up + out * radius;
        }
        if (ring) {
          const next = k === sides - 1 ? v - sides + 1 : v + 1;
          index.push(v - sides, next - sides, v, next - sides, next, v);
        }
        v++;
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setIndex(index);
  return geometry;
}

const matrix = new THREE.Matrix4();
const middle = new THREE.Vector3();
const size = new THREE.Vector3();
const turn = new THREE.Quaternion();
const reach = new THREE.Vector3();

/** Stretch a one-unit cylinder between two points. */
function beam(mesh, i, from, to, thick) {
  reach.subVectors(to, from);
  const length = reach.length();
  turn.setFromUnitVectors(UP, reach.normalize());
  mesh.setMatrixAt(i, matrix.compose(middle.addVectors(from, to).multiplyScalar(0.5), turn, size.set(thick, length, thick)));
}

/** One track: two rails, a spine, ties and the legs that hold it up. */
export function buildRails(track) {
  const group = new THREE.Group();
  const color = COLORS[track.kind];
  const paint = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.2, transparent: true });
  const steel = new THREE.MeshStandardMaterial({ color: '#8d95a5', roughness: 0.5, metalness: 0.5, transparent: true });
  const legs = new THREE.MeshStandardMaterial({ color: '#5a6270', roughness: 0.7, metalness: 0.3, transparent: true });

  const rails = new THREE.Mesh(tubes(track, [{ right: -1.05, up: 0, radius: 0.13 }, { right: 1.05, up: 0, radius: 0.13 }]), paint);
  const spine = new THREE.Mesh(tubes(track, [{ right: 0, up: -1.15, radius: 0.3 }]), steel);

  const each = 6; // ties for each day
  const ties = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6), steel, track.last * each * 3);
  const s = {};
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let n = 0;
  for (let i = 0; i < track.last * each; i++) {
    seat(track.at(i / each), whole, s);
    a.copy(s.at).addScaledVector(s.right, -1.05);
    b.copy(s.at).addScaledVector(s.right, 1.05);
    c.copy(s.at).addScaledVector(s.up, -1.15);
    beam(ties, n++, a, b, 0.08);
    beam(ties, n++, a, c, 0.07);
    beam(ties, n++, b, c, 0.07);
  }

  const every = 2; // days between legs
  const stands = Math.floor(track.last / every) + 1;
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 7), legs, stands * 3);
  n = 0;
  for (let i = 0; i < stands; i++) {
    seat(track.at(i * every), whole, s);
    c.copy(s.at).addScaledVector(s.up, -1.3);
    const height = c.y - FLOOR;
    const foot = 1.2 + height * 0.075;
    a.set(c.x, FLOOR, c.z - foot);
    b.set(c.x, FLOOR, c.z + foot);
    beam(posts, n++, a, c, 0.2);
    beam(posts, n++, b, c, 0.2);
    a.lerp(c, 0.45);
    b.lerp(c, 0.45);
    beam(posts, n++, a, b, 0.12);
  }
  for (const mesh of [rails, spine, ties, posts]) mesh.frustumCulled = false;
  group.add(rails, spine, ties, posts);
  return {
    group,
    /** Fade the metal in as you get close. From far away the track is a drawn line instead. */
    show(amount) {
      group.visible = amount > 0.01;
      for (const m of [paint, steel, legs]) {
        m.opacity = amount;
        m.depthWrite = amount > 0.9;
      }
    },
  };
}
