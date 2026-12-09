import * as THREE from 'three';
import { INK } from '../../shared/ink.js';
import { makeInkMaterial } from '../ink/materials.js';

const vertexShader = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalV;
void main() {
  vUv = uv;
  vNormalV = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// Write the same shade, ink and normal channels as the scene's other ink materials.
const fragmentShader = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalV;
uniform sampler2D uNameMask;
uniform bool uHasNameMask;
uniform float uInk;
uniform float uHealthInk;
uniform float uHealth;
void main() {
  vec2 margin = min(vUv, 1.0 - vUv);
  if (margin.x < 0.015 || margin.y < 0.055) discard;
  bool border = margin.x < 0.035 || margin.y < 0.1;
  bool filled = vUv.x < mix(0.035, 0.965, uHealth);
  float shade = (border || filled) ? -1.0 : 1.0;
  float ink = uHealthInk;
  if (uHasNameMask) {
    vec4 mask = texture2D(uNameMask, vUv);
    if (mask.a > 0.5) {
      // Shade markers keep the black glyph and light outline legible in either theme.
      shade = mask.g > 0.5 ? -2.0 : -3.0;
      ink = uInk;
    }
  }
  gl_FragColor = vec4(shade, ink, normalize(vNormalV).xy);
}`;

export function buildRemoteNameTag(ink: number) {
  const canvas =
    typeof CanvasRenderingContext2D === 'undefined' ? null : document.createElement('canvas');
  if (canvas) {
    canvas.width = 512;
    canvas.height = 106;
  }
  const context = canvas?.getContext('2d');
  const texture = canvas && context ? new THREE.CanvasTexture(canvas) : null;
  const material = makeInkMaterial({ ink: INK.BLACK });
  material.vertexShader = vertexShader;
  material.fragmentShader = fragmentShader;
  const healthInk = { value: ink };
  const health = { value: 1 };
  material.uniforms.uNameMask = { value: texture };
  material.uniforms.uHasNameMask = { value: texture !== null };
  material.uniforms.uHealthInk = healthInk;
  material.uniforms.uHealth = health;
  if (texture) material.addEventListener('dispose', () => texture.dispose());
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 0.34), material);
  return {
    mesh,
    setName(name: string) {
      if (!canvas || !context || !texture) return;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.font = '700 64px system-ui, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.lineWidth = 14;
      context.lineJoin = 'round';
      context.strokeStyle = '#f00';
      context.fillStyle = '#fff';
      context.strokeText(name, canvas.width / 2, canvas.height / 2, canvas.width - 48);
      context.fillText(name, canvas.width / 2, canvas.height / 2, canvas.width - 48);
      texture.needsUpdate = true;
    },
    setHealth(hp: number, maxHp: number) {
      health.value = maxHp > 0 ? THREE.MathUtils.clamp(hp / maxHp, 0, 1) : 0;
    },
    setHealthInk(next: number) {
      healthInk.value = next;
    },
  };
}
