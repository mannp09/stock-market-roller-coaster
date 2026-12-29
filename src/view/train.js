import * as THREE from '../../vendor/three/three.module.min.js';
import { RoundedBoxGeometry } from '../../vendor/three/RoundedBoxGeometry.js';
import { DAY } from '../core/track.js';
import { COLORS } from './colors.js';
import { seat } from './rails.js';

const LENGTH = 3.5; // from one car to the next
const CARS = 3;

const SHIRTS = ['#f5f5f7', '#64d2ff', '#ffd60a', '#ff9f9a', '#a5e8b5', '#d8b4ff'];
const SKIN = ['#8d5a3b', '#e3b38d', '#c68a5f', '#f1cba8', '#6b4227', '#d9a27a'];
const HAIR = ['#1c1613', '#3a2618', '#121212', '#7a4b22', '#1a1a1a', '#2b1d14'];
const FACE = new THREE.MeshBasicMaterial({ color: '#1a1210' });

function rider(i) {
  const group = new THREE.Group();
  const shirt = new THREE.MeshStandardMaterial({ color: SHIRTS[i % 6], roughness: 0.8 });
  const skin = new THREE.MeshStandardMaterial({ color: SKIN[i % 6], roughness: 0.7 });
  const hair = new THREE.MeshStandardMaterial({ color: HAIR[i % 6], roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.42, 4, 10), shirt);
  body.position.y = 0.85;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), skin);
  head.position.y = 1.58;
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hair);
  top.position.set(-0.03, 1.61, 0);
  group.add(body, head, top);
  // A face, for when you look back.
  for (const z of [-0.085, 0.085]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), FACE);
    eye.position.set(0.222, 1.6, z);
    group.add(eye);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 6, 14, Math.PI), FACE);
  smile.position.set(0.222, 1.53, 0);
  smile.rotation.set(Math.PI, Math.PI / 2, 0);
  group.add(smile);
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.36, 3, 8), shirt);
    sleeve.position.y = 0.24;
    const hand = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.34, 3, 8), skin);
    hand.position.y = 0.66;
    arm.add(sleeve, hand);
    arm.position.set(0, 1.14, side * 0.29);
    arm.rotation.x = side * 0.32;
    group.add(arm);
    group.userData[side < 0 ? 'left' : 'right'] = arm;
  }
  return group;
}

/** Three cars and six riders. */
export function buildTrain(kind) {
  const color = COLORS[kind];
  const shell = new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.35, emissive: color, emissiveIntensity: 0.16 });
  const dark = new THREE.MeshStandardMaterial({ color: '#2b303a', roughness: 0.6, metalness: 0.3 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#d5d8de', roughness: 0.25, metalness: 0.9 });
  const group = new THREE.Group();
  const cars = [];
  const riders = [];
  for (let i = 0; i < CARS; i++) {
    const car = new THREE.Group();
    const add = (geometry, material, x, y, z) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      car.add(mesh);
      return mesh;
    };
    add(new RoundedBoxGeometry(2.9, 0.42, 1.85, 4, 0.18), shell, 0, 0.5, 0);
    for (const z of [-0.88, 0.88]) add(new RoundedBoxGeometry(2.3, 0.5, 0.14, 3, 0.07), shell, -0.2, 0.84, z);
    add(new RoundedBoxGeometry(0.2, 1.25, 1.7, 3, 0.09), dark, -1.02, 1.2, 0);
    add(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 10), chrome, 0.95, 0.98, 0).rotation.x = Math.PI / 2;
    if (i === 0) {
      const nose = add(new THREE.SphereGeometry(0.92, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), shell, 1.32, 0.42, 0);
      nose.scale.set(1.2, 0.5, 0.98);
      const hoop = add(new THREE.TorusGeometry(0.66, 0.055, 10, 32, Math.PI), chrome, 1.72, 0.62, 0); // you hold on to this
      hoop.rotation.y = Math.PI / 2;
    }
    for (const x of [-0.95, 0.95]) for (const z of [-1.05, 1.05]) add(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 14), dark, x, 0.24, z).rotation.x = Math.PI / 2;
    for (const z of [-0.42, 0.42]) {
      const person = rider(riders.length);
      person.position.set(-0.45, 0.35, z);
      person.scale.setScalar(0.92);
      car.add(person);
      riders.push(person);
    }
    cars.push(car);
    group.add(car);
  }

  const s = {};
  const basis = new THREE.Matrix4();
  return {
    group,
    /** The first row is you, so it goes when you sit down in it. */
    front(visible) {
      riders[0].visible = riders[1].visible = visible;
    },
    /** Put the train on a track. `size` makes it bigger, so it can be seen from far away. */
    place(track, day, scale, size) {
      cars.forEach((car, i) => {
        const back = (i * LENGTH * size) / (DAY * Math.max(scale.x, 0.001));
        const spot = day - back;
        car.visible = i === 0 || spot >= 0;
        seat(track.at(Math.max(0, spot)), scale, s);
        car.matrixAutoUpdate = false;
        car.matrix.copy(basis.makeBasis(s.ahead, s.up, s.right)).scale(middle.setScalar(size)).setPosition(s.at);
        car.matrixWorldNeedsUpdate = true;
      });
    },
    /** Arms go up on the way down. */
    cheer(amount) {
      for (const [i, person] of riders.entries()) {
        const lift = Math.min(1, Math.max(0, amount * (0.8 + ((i * 7) % 5) / 10)));
        for (const key of ['left', 'right']) person.userData[key].rotation.z = -1.45 * (1 - lift);
      }
    },
  };
}
const middle = new THREE.Vector3();
