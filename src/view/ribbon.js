import * as THREE from '../../vendor/three/three.module.min.js';

const vertex = /* glsl */ `
  attribute vec3 along;
  attribute float side;
  attribute float wide;
  attribute float row;
  attribute vec3 tint;
  uniform vec2 uWindow;
  uniform float uWide;
  uniform float uHaze;
  uniform float uPick;
  uniform float uDim;
  varying vec3 vTint;
  varying float vSide;
  varying float vAlpha;
  varying float vPixels;
  void main() {
    vec4 eye = modelViewMatrix * vec4(position, 1.0);
    vec4 a = projectionMatrix * eye;
    vec4 d = projectionMatrix * modelViewMatrix * vec4(along, 0.0);
    // The direction on screen. Written this way it still holds when a point is behind the viewer.
    vec2 dir = (d.xy * a.w - a.xy * d.w) * uWindow;
    dir = length(dir) > 0.0 ? normalize(dir) : vec2(1.0, 0.0);
    bool picked = abs(row - uPick) < 0.5;
    float px = wide * uWide;
    a.xy += vec2(-dir.y, dir.x) * side * (px + 1.5) / uWindow * a.w;
    gl_Position = a;
    vPixels = px;
    vSide = side * (px + 1.5) * 0.5;
    vTint = tint;
    // The picked company has a smoother line of its own.
    vAlpha = picked ? 0.0 : uDim * exp(-length(eye.xyz) * uHaze);
  }
`;

const fragment = /* glsl */ `
  uniform float uAlpha;
  varying vec3 vTint;
  varying float vSide;
  varying float vAlpha;
  varying float vPixels;
  void main() {
    float edge = clamp(vPixels * 0.5 + 0.5 - abs(vSide), 0.0, 1.0);
    gl_FragColor = vec4(vTint, edge * vAlpha * uAlpha);
    #include <colorspace_fragment>
  }
`;

/**
 * Lines with a width in pixels, all in one mesh.
 * @param {{points: number[][], along: number[][], tint: (i: number) => number[], wide: number, row: number}[]} lines
 */
export function ribbons(lines, { glow = false } = {}) {
  const total = lines.reduce((sum, l) => sum + l.points.length, 0);
  const position = new Float32Array(total * 6);
  const along = new Float32Array(total * 6);
  const side = new Float32Array(total * 2);
  const wide = new Float32Array(total * 2);
  const row = new Float32Array(total * 2);
  const tint = new Float32Array(total * 6);
  const index = [];
  let v = 0;
  for (const line of lines) {
    line.points.forEach((point, i) => {
      const color = line.tint(i);
      for (const s of [-1, 1]) {
        position.set(point, v * 3);
        along.set(line.along[i], v * 3);
        tint.set(color, v * 3);
        side[v] = s;
        wide[v] = line.wide;
        row[v] = line.row;
        v++;
      }
      if (i) index.push(v - 4, v - 3, v - 2, v - 3, v - 1, v - 2);
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('along', new THREE.BufferAttribute(along, 3));
  geometry.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  geometry.setAttribute('side', new THREE.BufferAttribute(side, 1));
  geometry.setAttribute('wide', new THREE.BufferAttribute(wide, 1));
  geometry.setAttribute('row', new THREE.BufferAttribute(row, 1));
  geometry.setIndex(index);
  const material = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uWindow: { value: new THREE.Vector2(1, 1) }, uWide: { value: 1 }, uAlpha: { value: 1 },
      uHaze: { value: 0 }, uPick: { value: -1 }, uDim: { value: 1 },
    },
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}
