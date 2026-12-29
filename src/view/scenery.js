import * as THREE from '../../vendor/three/three.module.min.js';
import { DAY, FLOOR } from '../core/track.js';
import { COLORS } from './colors.js';
import { month, date } from './format.js';
import { seat } from './rails.js';

const whole = { x: 1, y: 1, z: 1 };

/** Words painted on a small canvas, as a texture. */
export function sign(lines, { width, height, back = null }) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d');
  if (back) {
    pen.fillStyle = back;
    pen.beginPath();
    pen.roundRect(0, 0, width, height, height * 0.16);
    pen.fill();
  }
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  for (const { text, size, y, color, weight = 800 } of lines) {
    let px = size;
    do pen.font = `${weight} ${px}px Manrope, system-ui, sans-serif`;
    while (pen.measureText(text).width > width * 0.88 && (px -= 2) > 10);
    pen.fillStyle = color;
    pen.fillText(text, width / 2, y);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Turn a sign so whoever is riding toward it can read it. */
function face(object, s) {
  object.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(s.right, new THREE.Vector3(0, 1, 0), new THREE.Vector3().crossVectors(s.right, new THREE.Vector3(0, 1, 0))));
}

/** Keep words level and square to whoever is looking, from wherever they look. */
export const upright = (words, camera) => words.quaternion.copy(words.parent.quaternion).invert().multiply(camera.quaternion);

/** An arch over a track for every new month. */
export function buildGates(track, days) {
  const group = new THREE.Group();
  const paint = new THREE.MeshBasicMaterial({ color: COLORS[track.kind], transparent: true });
  const shape = new THREE.TorusGeometry(5.4, 0.13, 10, 48, Math.PI);
  const leg = new THREE.CylinderGeometry(0.13, 0.13, 2.6, 8);
  const plate = new THREE.PlaneGeometry(9.6, 2.1);
  const s = {};
  days.forEach((iso, day) => {
    const end = day === days.length - 1;
    if (!day || (!end && iso.slice(5, 7) === days[day - 1].slice(5, 7))) return;
    seat(track.at(day), whole, s);
    const gate = new THREE.Group();
    const arch = new THREE.Mesh(shape, paint);
    arch.position.y = 1.4;
    gate.add(arch);
    for (const x of [-5.4, 5.4]) {
      const post = new THREE.Mesh(leg, paint);
      post.position.set(x, 0.1, 0);
      gate.add(post);
    }
    if (!end) {
      const map = sign([{ text: month(iso), size: 150, y: 116, color: '#ffffff' }], { width: 1024, height: 224 });
      const words = new THREE.Mesh(plate, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, depthTest: false }));
      words.position.y = 8.3;
      gate.add(words);
      gate.userData = { words, top: 9.4 };
    }
    face(gate, s);
    gate.position.copy(s.at);
    group.add(gate);
  });
  return group;
}

/** A board beside the track for each piece of news. */
export function buildBoards(track, events) {
  const group = new THREE.Group();
  const plate = new THREE.PlaneGeometry(9.2, 3.45);
  const pole = new THREE.CylinderGeometry(0.1, 0.1, 6, 8);
  const metal = new THREE.MeshBasicMaterial({ color: '#6b7280', transparent: true });
  const s = {};
  for (const event of events) {
    seat(track.at(event.index), whole, s);
    const board = new THREE.Group();
    const map = sign([
      { text: date(event.day), size: 58, y: 82, color: '#6e6e73', weight: 700 },
      { text: event.sign, size: 124, y: 218, color: '#1d1d1f' },
    ], { width: 1024, height: 384, back: '#f5f5f7' });
    const words = new THREE.Mesh(plate, new THREE.MeshBasicMaterial({ map, transparent: true }));
    words.position.y = 4.6;
    const post = new THREE.Mesh(pole, metal.clone());
    post.position.set(0, 0.2, -0.1);
    board.add(post, words);
    face(board, s);
    Object.assign(board.userData, { day: event.index, words, top: 6.4 });
    board.position.copy(s.at).addScaledVector(s.right, track.kind === 'size' ? 7.6 : -7.6);
    group.add(board);
  }
  return group;
}

/** Fade everything in a group together. With a day, each thing also fades as you reach it, so it never covers the view. */
export function fade(group, amount, rig, day = null) {
  group.visible = amount > 0.01;
  if (!group.visible) return;
  for (const thing of group.children) {
    const near = day === null ? 1 : Math.min(1, Math.max(0, (Math.abs(thing.userData.day - day) - 0.35) / 0.55));
    thing.visible = near > 0;
    if (near) thing.traverse((o) => { if (o.material) o.material.opacity = amount * near; });
    if (near) level(thing, rig);
  }
}

/** The words on a thing stay upright, and nothing shows through the date and the numbers at the top. */
function level({ position: { x, y, z }, userData: { words, top }, children }, rig) {
  if (!words) return;
  upright(words, rig.camera);
  const clear = rig.clear(x, y + top, z);
  words.material.opacity *= clear;
  if (children[0] !== words && children.length === 2) children[0].material.opacity *= clear; // the pole goes with its board
}

/** Dark ground with a line for every five days, and a sky with stars. */
export function buildWorld(last) {
  const width = last * DAY + 6000;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(width, 6000),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uAlpha: { value: 1 } },
      vertexShader: 'varying vec3 vEye; varying vec2 vAt; void main() { vAt = position.xy; vec4 eye = modelViewMatrix * vec4(position, 1.0); vEye = eye.xyz; gl_Position = projectionMatrix * eye; }',
      fragmentShader: /* glsl */ `
        uniform float uAlpha; varying vec3 vEye; varying vec2 vAt;
        float grid(float v, float gap) { float g = v / gap; float w = fwidth(g); float d = abs(fract(g - 0.5) - 0.5); return (1.0 - smoothstep(0.0, w * 1.4, d)) * (1.0 - smoothstep(0.2, 0.6, w)); }
        void main() {
          float line = max(grid(vAt.x, ${DAY * 5}.0), grid(vAt.y, ${DAY * 5}.0));
          float away = exp(-length(vEye) * 0.0016);
          vec3 color = mix(vec3(0.0012, 0.0022, 0.005), vec3(0.016, 0.034, 0.068), line);
          gl_FragColor = vec4(color, away * uAlpha);
          #include <colorspace_fragment>
        }`,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((last * DAY) / 2, FLOOR, 0);
  ground.renderOrder = -2;

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(4000, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: { uAlpha: { value: 0 } },
      vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uAlpha; varying vec3 vAt;
        void main() {
          float h = normalize(vAt).y;
          vec3 color = mix(vec3(0.012, 0.030, 0.072), vec3(0.0006, 0.0012, 0.0045), smoothstep(-0.02, 0.34, h));
          color += vec3(0.018, 0.020, 0.034) * exp(-abs(h) * 13.0);
          gl_FragColor = vec4(color * uAlpha, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  sky.renderOrder = -3;
  sky.frustumCulled = false;

  const count = 1400;
  const spots = new Float32Array(count * 3);
  let seed = 11;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < count; i++) {
    const a = random() * Math.PI * 2;
    const y = 0.05 + random() * 0.95;
    const r = Math.sqrt(1 - y * y);
    spots.set([Math.cos(a) * r * 3500, y * 3500, Math.sin(a) * r * 3500], i * 3);
  }
  const stars = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(spots, 3)),
    new THREE.PointsMaterial({ color: '#cfe0ff', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, depthTest: false }),
  );
  stars.renderOrder = -2.5;
  stars.frustumCulled = false;
  return {
    ground, sky, stars,
    show(night, eye) {
      sky.material.uniforms.uAlpha.value = night;
      stars.material.opacity = night * 0.8;
      stars.visible = ground.visible = night > 0.01;
      ground.material.uniforms.uAlpha.value = night;
      sky.position.copy(eye);
      stars.position.copy(eye);
    },
  };
}

/** Specks that hang still in the air around the track, so you can feel yourself pass them. */
export function buildDust(track) {
  const each = 14; // for each day
  const spots = new Float32Array(track.last * each * 3);
  let seed = 23;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < track.last * each; i++) {
    const p = track.at(i / each);
    const side = random() < 0.5 ? -1 : 1;
    spots.set([p.x, p.y - 26 + random() * 60, p.z + side * (5 + 46 * random() ** 1.6)], i * 3);
  }
  const paint = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uAlpha: { value: 0 }, uTall: { value: 1 } },
    vertexShader: 'uniform float uTall; varying float vShow; void main() { vec4 eye = modelViewMatrix * vec4(position, 1.0); float far = -eye.z; vShow = smoothstep(2.0, 7.0, far) * (1.0 - smoothstep(70.0, 150.0, far)); gl_PointSize = clamp(uTall * 0.11 / max(far, 1.0), 1.0, 9.0); gl_Position = projectionMatrix * eye; }',
    fragmentShader: 'uniform float uAlpha; varying float vShow; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(0.72, 0.82, 1.0, (1.0 - smoothstep(0.35, 1.0, r)) * vShow * uAlpha); }',
  });
  const points = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(spots, 3)), paint);
  points.frustumCulled = false;
  return {
    points,
    show(amount, height) {
      points.visible = amount > 0.5;
      paint.uniforms.uAlpha.value = (amount - 0.5) * 1.1;
      paint.uniforms.uTall.value = height * Math.min(2, devicePixelRatio);
    },
  };
}
