import * as THREE from 'three';
import { INK } from '../../shared/ink.js';
import { makeInkMaterial } from '../ink/materials.js';

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// The mask stores the outline in red and the interior in green, so the fragment can
// ink each part with a different color and clip the fill to the current health.
const fragmentShader = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uMask;
uniform float uInk;
uniform float uOutline;
uniform float uFill;
uniform vec2 uFillBounds;
void main() {
  vec4 mask = texture2D(uMask, vUv);
  if (mask.a < 0.5) discard;
  if (mask.r > 0.5) {
    gl_FragColor = vec4(-1.0, uOutline, 0.0, 0.0);
    return;
  }
  if (mask.g < 0.5 || uFill <= 0.0) discard;
  if (uFill < 1.0 && vUv.y > mix(uFillBounds.x, uFillBounds.y, uFill)) discard;
  gl_FragColor = vec4(-1.0, uInk, 0.0, 0.0);
}`;

// Find the rows that can render as fill after the stroke covers the edges of the shape.
function fillBounds(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
): THREE.Vector2 {
  const bounds = new THREE.Vector2(0, 1);
  if (typeof context.getImageData !== 'function') return bounds;
  const { data } = context.getImageData(0, 0, width, height);
  let top = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x);
      if (data[i + 3] >= 128 && data[i] < 128 && data[i + 1] >= 128) {
        if (top === -1) top = y;
        bottom = y;
        break;
      }
    }
  }
  // Canvas rows run in the opposite direction to texture UVs; use texel centers.
  if (top !== -1) bounds.set(1 - (bottom + 0.5) / height, 1 - (top + 0.5) / height);
  return bounds;
}

function heartMask(): { canvas: HTMLCanvasElement; bounds: THREE.Vector2 } | null {
  const canvas =
    typeof CanvasRenderingContext2D === 'undefined' ? null : document.createElement('canvas');
  if (!canvas) return null;
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context || typeof context.beginPath !== 'function') return null;
  const path = () => {
    context.beginPath();
    context.moveTo(64, 112);
    context.bezierCurveTo(10, 76, 10, 26, 40, 26);
    context.bezierCurveTo(56, 26, 64, 42, 64, 42);
    context.bezierCurveTo(64, 42, 72, 26, 88, 26);
    context.bezierCurveTo(118, 26, 118, 76, 64, 112);
    context.closePath();
  };
  path();
  context.fillStyle = '#00ff00';
  context.fill();
  path();
  context.strokeStyle = '#ff0000';
  context.lineWidth = 10;
  context.lineJoin = 'round';
  context.stroke();
  return { canvas, bounds: fillBounds(context, canvas.width, canvas.height) };
}

export interface HeartStamp {
  readonly mesh: THREE.Mesh;
  setHealth(hp: number, maxHp: number): void;
  setInk(ink: number): void;
}

/** Flat chest stamp whose fill follows health and whose color follows the bandana. */
export function buildHeartStamp(ink: number): HeartStamp {
  const mask = heartMask();
  const material = makeInkMaterial({ ink: INK.BLACK });
  material.vertexShader = vertexShader;
  material.fragmentShader = fragmentShader;
  const texture = mask ? new THREE.CanvasTexture(mask.canvas) : null;
  material.uniforms.uMask = { value: texture };
  material.uniforms.uInk = { value: ink };
  material.uniforms.uOutline = { value: INK.BLACK };
  material.uniforms.uFill = { value: 1 };
  material.uniforms.uFillBounds = { value: mask?.bounds ?? new THREE.Vector2(0, 1) };
  if (texture) material.addEventListener('dispose', () => texture.dispose());
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.15), material);
  return {
    mesh,
    setHealth(hp, maxHp) {
      material.uniforms.uFill.value = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
    },
    setInk(next) {
      material.uniforms.uInk.value = next;
    },
  };
}
