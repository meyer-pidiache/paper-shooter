import * as THREE from 'three';
import type { Collider, MovableProp, World } from '../engine/physics.js';
import { clampMovableAngularVelocity } from '../shared/movable-props.js';

const EPS = 1e-4;
const _matrix = new THREE.Matrix4();
const _extents = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _spin = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _supportMin = new THREE.Vector3();
const _supportMax = new THREE.Vector3();
const _supportBoxes: Collider[] = [];
const _rotationBefore = new THREE.Quaternion();
const _rotationCollisions: Collider[] = [];

function clampAngularVelocity(prop: MovableProp) {
  clampMovableAngularVelocity(prop.angularVelocity);
}

function rotatedExtents(prop: MovableProp, target: THREE.Vector3) {
  const m = _matrix.makeRotationFromQuaternion(prop.rotation).elements;
  return target.set(
    Math.abs(m[0]) * prop.halfWidth +
      Math.abs(m[4]) * prop.halfHeight +
      Math.abs(m[8]) * prop.halfDepth,
    Math.abs(m[1]) * prop.halfWidth +
      Math.abs(m[5]) * prop.halfHeight +
      Math.abs(m[9]) * prop.halfDepth,
    Math.abs(m[2]) * prop.halfWidth +
      Math.abs(m[6]) * prop.halfHeight +
      Math.abs(m[10]) * prop.halfDepth,
  );
}

function updateCollider(world: World, prop: MovableProp) {
  const extent = rotatedExtents(prop, _extents);
  world.moveBox(
    prop.box,
    {
      x: prop.position.x - extent.x,
      y: prop.position.y,
      z: prop.position.z - extent.z,
    },
    {
      x: prop.position.x + extent.x,
      y: prop.position.y + extent.y * 2,
      z: prop.position.z + extent.z,
    },
  );
}

function retainRotationIfClear(world: World, prop: MovableProp, previous: THREE.Quaternion) {
  updateCollider(world, prop);
  const collision = world
    .query(prop.box.min, prop.box.max, _rotationCollisions)
    .some((box) => box !== prop.box);
  if (!collision) return;
  prop.rotation.copy(previous);
  updateCollider(world, prop);
}

export function applyMovablePropState(world: World, prop: MovableProp, state: readonly number[]) {
  prop.position.set(state[1], state[2], state[3]);
  prop.rotation.set(state[4], state[5], state[6], state[7]).normalize();
  prop.velocity.set(state[8], state[9], state[10]);
  prop.angularVelocity.set(state[11], state[12], state[13]);
  prop.onGround = (state[14] & 1) !== 0;
  prop.rest = (state[14] & 2) !== 0;
  prop.restTimer = 0;
  prop.lostTimer = 0;
  prop.snapRotation = null;
  syncMesh(prop);
  updateCollider(world, prop);
}

function syncMesh(prop: MovableProp) {
  const extent = rotatedExtents(prop, _extents);
  prop.mesh.position.set(prop.position.x, prop.position.y + extent.y, prop.position.z);
  prop.mesh.quaternion.copy(prop.rotation);
}

function moveAxis(world: World, prop: MovableProp, axis: 'x' | 'y' | 'z', distance: number) {
  if (distance === 0) return false;
  const start = prop.position[axis];
  prop.position[axis] += distance;
  updateCollider(world, prop);
  const collisions = world.query(prop.box.min, prop.box.max).filter((box) => box !== prop.box);
  if (collisions.length === 0) return false;

  let correction: number | null = null;
  for (const box of collisions) {
    const candidate =
      distance > 0
        ? box.min[axis] - prop.box.max[axis] - EPS
        : box.max[axis] - prop.box.min[axis] + EPS;
    if (correction === null || (distance > 0 ? candidate < correction : candidate > correction))
      correction = candidate;
  }
  prop.position[axis] = start + distance + (correction ?? 0);
  updateCollider(world, prop);

  if (axis === 'y' && distance < 0) {
    const impact = Math.abs(prop.velocity.y);
    if (impact > 4.5) {
      prop.velocity.y = impact * 0.3;
      prop.onGround = false;
      if (prop.snap !== 'free') {
        prop.angularVelocity.x += Math.random() * 4 - 2;
        prop.angularVelocity.z += Math.random() * 4 - 2;
      }
    } else {
      prop.velocity.y = 0;
      prop.onGround = true;
    }
  } else if (axis === 'y') prop.velocity.y *= -0.25;
  else {
    prop.velocity[axis] *= -0.35;
    prop.angularVelocity.multiplyScalar(0.7);
  }
  clampAngularVelocity(prop);
  return true;
}

function snapTarget(prop: MovableProp) {
  if (prop.snap === 'free') return;
  _euler.setFromQuaternion(prop.rotation, prop.snap === 'cube' ? 'XYZ' : 'YXZ');
  if (prop.snap === 'cube') {
    const quarter = Math.PI / 2;
    _euler.set(
      Math.round(_euler.x / quarter) * quarter,
      Math.round(_euler.y / quarter) * quarter,
      Math.round(_euler.z / quarter) * quarter,
      'XYZ',
    );
  } else {
    _euler.x = 0;
    _euler.z = 0;
    _euler.y = Math.round(_euler.y / (Math.PI / 2)) * (Math.PI / 2);
  }
  prop.snapRotation = new THREE.Quaternion().setFromEuler(_euler);
}

function updateRestingProp(world: World, prop: MovableProp, dt: number) {
  if (!prop.snapRotation) return;
  _rotationBefore.copy(prop.rotation);
  prop.rotation.slerp(prop.snapRotation, 1 - Math.exp(-14 * dt));
  if (prop.rotation.angleTo(prop.snapRotation) < 0.01) {
    prop.rotation.copy(prop.snapRotation);
    prop.snapRotation = null;
  }
  retainRotationIfClear(world, prop, _rotationBefore);
  syncMesh(prop);
  updateCollider(world, prop);
}

function hasSupport(world: World, prop: MovableProp) {
  _supportMin.set(prop.box.min.x, prop.box.min.y - EPS * 4, prop.box.min.z);
  _supportMax.set(prop.box.max.x, prop.box.min.y + EPS, prop.box.max.z);
  return world
    .query(_supportMin, _supportMax, _supportBoxes)
    .some((box) => box !== prop.box && Math.abs(box.max.y - prop.box.min.y) <= EPS * 4);
}

function integrateRotation(prop: MovableProp, dt: number) {
  if (prop.snap === 'free' && prop.onGround) {
    const speed = Math.hypot(prop.velocity.x, prop.velocity.z);
    if (speed > 0.05) {
      _axis.set(-prop.velocity.z, 0, prop.velocity.x).divideScalar(speed);
      _spin.setFromAxisAngle(_axis, (speed * dt) / Math.max(prop.halfWidth, prop.halfDepth));
      prop.rotation.premultiply(_spin);
    }
    return;
  }
  if (prop.snap === 'yaw') {
    prop.angularVelocity.x = 0;
    prop.angularVelocity.z = 0;
  }
  const speed = prop.angularVelocity.length();
  if (speed > 1e-4) {
    _spin.setFromAxisAngle(_axis.copy(prop.angularVelocity).divideScalar(speed), speed * dt);
    prop.rotation.premultiply(_spin);
  }
  if (prop.onGround) prop.angularVelocity.multiplyScalar(Math.max(0, 1 - 5 * dt));
}

function settle(prop: MovableProp) {
  prop.rest = true;
  prop.restTimer = 0;
  prop.velocity.set(0, 0, 0);
  prop.angularVelocity.set(0, 0, 0);
  snapTarget(prop);
}

function resetLostProp(world: World, prop: MovableProp, dt: number) {
  if (prop.position.y >= -30) {
    prop.lostTimer = 0;
    return false;
  }
  prop.lostTimer += dt;
  if (prop.lostTimer <= 1.5) return false;
  prop.position.copy(prop.start.position);
  prop.rotation.copy(prop.start.rotation);
  prop.velocity.set(0, 0, 0);
  prop.angularVelocity.set(0, 0, 0);
  prop.rest = true;
  prop.restTimer = 0;
  prop.lostTimer = 0;
  prop.onGround = true;
  prop.snapRotation = null;
  syncMesh(prop);
  updateCollider(world, prop);
  return true;
}

export function updateMovableProps(world: World, props: readonly MovableProp[], dt: number) {
  if (dt <= 0) return;
  for (const prop of props) {
    if (prop.rest) {
      if (hasSupport(world, prop)) {
        updateRestingProp(world, prop, dt);
        continue;
      }
      prop.rest = false;
      prop.onGround = false;
      prop.restTimer = 0;
      prop.snapRotation = null;
    }
    prop.velocity.y -= 20 * dt;
    prop.velocity.multiplyScalar(Math.max(0, 1 - 0.15 * dt));
    prop.onGround = false;
    moveAxis(world, prop, 'x', prop.velocity.x * dt);
    moveAxis(world, prop, 'z', prop.velocity.z * dt);
    moveAxis(world, prop, 'y', prop.velocity.y * dt);
    if (resetLostProp(world, prop, dt)) continue;

    if (prop.onGround) {
      const drag = Math.max(0, 1 - (prop.snap === 'free' ? 1.6 : 6) * dt);
      prop.velocity.x *= drag;
      prop.velocity.z *= drag;
    }
    _rotationBefore.copy(prop.rotation);
    integrateRotation(prop, dt);
    retainRotationIfClear(world, prop, _rotationBefore);
    syncMesh(prop);
    updateCollider(world, prop);

    const velocitySq = prop.velocity.lengthSq();
    const angularSq = prop.angularVelocity.lengthSq();
    const canSettle =
      prop.onGround &&
      velocitySq < 0.09 &&
      (prop.snap === 'free'
        ? Math.hypot(prop.velocity.x, prop.velocity.z) < 0.15
        : angularSq < 0.6);
    prop.restTimer = canSettle ? prop.restTimer + dt : 0;
    if (prop.restTimer > 0.3) settle(prop);
  }
}
