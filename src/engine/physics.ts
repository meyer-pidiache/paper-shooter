// Axis-aligned box world: static colliders, spatial hash, swept body movement with step-up, raycasts.
import * as THREE from 'three';
import { clampMovableAngularVelocity } from '../shared/movable-props.js';

const EPS = 1e-4;
const AX = ['x', 'y', 'z'] as const;
const _min = new THREE.Vector3(),
  _max = new THREE.Vector3(),
  _out: Collider[] = [];

function clampAngularVelocity(prop: MovableProp) {
  clampMovableAngularVelocity(prop.angularVelocity);
}

export interface ColliderData {
  noNav?: boolean;
  noShoot?: boolean;
  noGrapple?: boolean;
  tag?: string;
  breakable?: { id: number };
  movable?: MovableProp;
}
export interface Collider {
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
  data: ColliderData;
  id: number;
  _q: number;
}
export interface MovableProp {
  id: number;
  kind: string;
  mesh: THREE.Object3D;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  halfWidth: number;
  halfDepth: number;
  halfHeight: number;
  height: number;
  mass: number;
  snap: 'cube' | 'yaw' | 'free';
  rotation: THREE.Quaternion;
  start: { position: THREE.Vector3; rotation: THREE.Quaternion };
  snapRotation: THREE.Quaternion | null;
  angularVelocity: THREE.Vector3;
  onGround: boolean;
  rest: boolean;
  restTimer: number;
  lostTimer: number;
  hitAt: number;
  revision: number;
  box: Collider;
  push(axis: 'x' | 'z', impact: number): void;
  hit(direction: THREE.Vector3Like, damage: number): void;
}

export function pushMovableProp(prop: MovableProp, axis: 'x' | 'z', impact: number) {
  prop.revision++;
  prop.velocity[axis] += (impact * 0.35) / prop.mass;
  prop.angularVelocity[axis === 'x' ? 'z' : 'x'] += impact * 0.04;
  clampAngularVelocity(prop);
  prop.onGround = false;
  prop.rest = false;
  prop.snapRotation = null;
}

export function hitMovableProp(prop: MovableProp, direction: THREE.Vector3Like, damage: number) {
  prop.revision++;
  const now = performance.now();
  const repeated = now - prop.hitAt < 60;
  prop.hitAt = now;
  const inverseMass = Math.pow(prop.mass, 0.6);
  const impulse = ((3 + damage * 0.12) / inverseMass) * (repeated ? 0.25 : 1);
  const horizontal = new THREE.Vector3(direction.x, 0, direction.z);
  if (horizontal.length() > 0.05) prop.velocity.add(horizontal.normalize().multiplyScalar(impulse));
  prop.velocity.y += impulse * 0.4 + (repeated ? 0.15 : 1) / inverseMass;
  const spin = (impulse * 1.6) / (0.6 + prop.mass);
  if (prop.snap === 'yaw') prop.angularVelocity.y += (Math.random() * 2 - 1) * spin;
  else
    prop.angularVelocity.set(
      prop.angularVelocity.x + (Math.random() * 2 - 1) * spin,
      prop.angularVelocity.y + (Math.random() * 2 - 1) * spin,
      prop.angularVelocity.z + (Math.random() * 2 - 1) * spin,
    );
  clampAngularVelocity(prop);
  prop.position.y += 0.03;
  prop.onGround = false;
  prop.rest = false;
  prop.snapRotation = null;
}
export interface Body {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  halfW: number;
  height: number;
  stepHeight: number;
  onGround: boolean;
  hitWall: boolean;
  hitCeiling: boolean;
  wallNormal: THREE.Vector3;
  landVel: number;
  noSnap: boolean;
  alwaysStep: boolean;
  pushProps?: boolean;
  _bx: number;
  _bz: number;
}
export class World {
  boxes: Collider[];
  cell: number;
  grid: Map<number, Collider[]>;
  _qid: number;
  bounds: { min: THREE.Vector3; max: THREE.Vector3 };
  private raycastGridCell: number | null = null;

  constructor(cell = 8) {
    this.boxes = [];
    this.cell = cell;
    this.grid = new Map();
    this._qid = 0;
    this.bounds = { min: new THREE.Vector3(-60, -20, -60), max: new THREE.Vector3(60, 80, 60) };
  }
  // wipe the world so a different map can be built into the same instance
  clear() {
    this.boxes.length = 0;
    this.grid.clear();
    this._qid = 0;
    this.raycastGridCell = null;
  }
  addBox(min: THREE.Vector3Like, max: THREE.Vector3Like, data: ColliderData = {}) {
    const b = {
      min: { x: min.x, y: min.y, z: min.z },
      max: { x: max.x, y: max.y, z: max.z },
      data,
      id: this.boxes.length,
      _q: -1,
    };
    this.boxes.push(b);
    this.raycastGridCell = null;
    return b;
  }
  finalize() {
    this.grid.clear();
    this.raycastGridCell = this.cell;
    for (const b of this.boxes) this._insert(b);
  }
  removeBox(b: Collider) {
    const i = this.boxes.indexOf(b);
    if (i < 0) return;
    this.boxes.splice(i, 1);
    this.finalize();
  }
  moveBox(b: Collider, min: THREE.Vector3Like, max: THREE.Vector3Like) {
    if (!this.boxes.includes(b)) return;
    const c = this.cell;
    if (this.raycastGridCell !== c) this.raycastGridCell = null;
    const x0 = Math.floor(b.min.x / c),
      x1 = Math.floor(b.max.x / c),
      z0 = Math.floor(b.min.z / c),
      z1 = Math.floor(b.max.z / c);
    for (let ix = x0; ix <= x1; ix++)
      for (let iz = z0; iz <= z1; iz++) {
        const key = this._key(ix, iz);
        const cells = this.grid.get(key);
        if (!cells) continue;
        const index = cells.indexOf(b);
        if (index >= 0) cells.splice(index, 1);
        if (cells.length === 0) this.grid.delete(key);
      }
    b.min.x = min.x;
    b.min.y = min.y;
    b.min.z = min.z;
    b.max.x = max.x;
    b.max.y = max.y;
    b.max.z = max.z;
    b._q = -1;
    this._insert(b);
  }
  _key(ix: number, iz: number) {
    return (ix + 4096) * 8192 + (iz + 4096);
  }
  _insert(b: Collider) {
    const c = this.cell;
    const x0 = Math.floor(b.min.x / c),
      x1 = Math.floor(b.max.x / c),
      z0 = Math.floor(b.min.z / c),
      z1 = Math.floor(b.max.z / c);
    // A malformed horizontal interval can still hit in the slab scan but may not be indexed.
    if (!(x0 <= x1 && z0 <= z1)) this.raycastGridCell = null;
    for (let ix = x0; ix <= x1; ix++)
      for (let iz = z0; iz <= z1; iz++) {
        const k = this._key(ix, iz);
        let arr = this.grid.get(k);
        if (!arr) {
          arr = [];
          this.grid.set(k, arr);
        }
        arr.push(b);
      }
  }
  // Boxes overlapping the AABB [min,max]
  query(min: THREE.Vector3Like, max: THREE.Vector3Like, out: Collider[] = []) {
    out.length = 0;
    const c = this.cell;
    const q = ++this._qid;
    const x0 = Math.floor(min.x / c),
      x1 = Math.floor(max.x / c),
      z0 = Math.floor(min.z / c),
      z1 = Math.floor(max.z / c);
    for (let ix = x0; ix <= x1; ix++)
      for (let iz = z0; iz <= z1; iz++) {
        const arr = this.grid.get(this._key(ix, iz));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const b = arr[i];
          if (b._q === q) continue;
          b._q = q;
          if (
            b.min.x < max.x &&
            b.max.x > min.x &&
            b.min.y < max.y &&
            b.max.y > min.y &&
            b.min.z < max.z &&
            b.max.z > min.z
          )
            out.push(b);
        }
      }
    return out;
  }
  overlapsAABB(min: THREE.Vector3Like, max: THREE.Vector3Like) {
    return this.query(min, max, _out).length > 0;
  }

  _bodyBox(body: Body, min: THREE.Vector3, max: THREE.Vector3) {
    const p = body.pos,
      hw = body.halfW;
    min.set(p.x - hw + EPS, p.y + EPS, p.z - hw + EPS);
    max.set(p.x + hw - EPS, p.y + body.height - EPS, p.z + hw - EPS);
  }
  overlapsBody(body: Body) {
    this._bodyBox(body, _min, _max);
    return this.query(_min, _max, _out).length > 0;
  }

  // Push the body out of any overlapping boxes along one axis. Returns sign of the push (0 = none).
  _resolveAxis(body: Body, axis: 0 | 1 | 2, move: number) {
    const ax = AX[axis];
    const p = body.pos;
    let pushed = 0;
    const dir = Math.sign(move);
    const lim = Math.abs(move) + 0.03;
    for (let iter = 0; iter < 4; iter++) {
      this._bodyBox(body, _min, _max);
      this.query(_min, _max, _out);
      if (_out.length === 0) break;
      let best = 0;
      for (let i = 0; i < _out.length; i++) {
        const b = _out[i];
        if (iter === 0 && body.pushProps && axis !== 1)
          b.data.movable?.push(axis === 0 ? 'x' : 'z', body.vel[ax]);
        const cNeg = b.min[ax] - _max[ax] - EPS; // move back (negative)
        const cPos = b.max[ax] - _min[ax] + EPS; // move forward (positive)
        let corr;
        if (dir > 0 && -cNeg <= lim) corr = cNeg;
        else if (dir < 0 && cPos <= lim) corr = cPos;
        else corr = Math.abs(cNeg) < Math.abs(cPos) ? cNeg : cPos;
        if (Math.abs(corr) > Math.abs(best)) best = corr;
      }
      if (best === 0) break;
      p[ax] += best;
      pushed = Math.sign(best);
    }
    return pushed;
  }

  _moveHoriz(body: Body, dx: number, dz: number, canStep: boolean) {
    const p = body.pos;
    const ox = p.x,
      oz = p.z,
      oy = p.y;
    body._bx = 0;
    body._bz = 0;
    if (dx === 0 && dz === 0) return;
    p.x += dx;
    const rx = this._resolveAxis(body, 0, dx);
    p.z += dz;
    const rz = this._resolveAxis(body, 2, dz);
    if (rx === 0 && rz === 0) return;
    const nx = p.x,
      nz = p.z;
    let stepped = false;
    if (canStep && body.stepHeight > 0) {
      p.x = ox;
      p.z = oz;
      p.y = oy + body.stepHeight;
      if (!this.overlapsBody(body)) {
        p.x += dx;
        const rx2 = this._resolveAxis(body, 0, dx);
        p.z += dz;
        const rz2 = this._resolveAxis(body, 2, dz);
        p.y -= body.stepHeight;
        this._resolveAxis(body, 1, -body.stepHeight);
        const d1 = (nx - ox) ** 2 + (nz - oz) ** 2,
          d2 = (p.x - ox) ** 2 + (p.z - oz) ** 2;
        if (d2 > d1 + 1e-6 && p.y >= oy - 1e-3 && !this.overlapsBody(body)) {
          stepped = true;
          body._bx = rx2;
          body._bz = rz2;
          if (rx2 !== 0 || rz2 !== 0) {
            body.hitWall = true;
            body.wallNormal.set(rx2, 0, rz2).normalize();
          }
        }
      }
      if (!stepped) {
        p.x = nx;
        p.z = nz;
        p.y = oy;
      }
    }
    if (!stepped) {
      body._bx = rx;
      body._bz = rz;
      body.hitWall = true;
      body.wallNormal.set(rx, 0, rz).normalize();
    }
  }

  // Integrate movement for a body {pos, vel, halfW, height, stepHeight, onGround, ...}; sub-steps fast bodies so they never tunnel.
  moveBody(body: Body, dt: number) {
    const sp = body.vel.length();
    const maxStep = Math.max(0.2, body.halfW * 0.8);
    const n = Math.min(10, Math.max(1, Math.ceil((sp * dt) / maxStep)));
    if (n === 1) {
      this._moveBodyStep(body, dt);
      return;
    }
    let landVel = 0,
      hitWall = false,
      hitCeiling = false,
      wx = 0,
      wz = 0;
    for (let i = 0; i < n; i++) {
      this._moveBodyStep(body, dt / n);
      if (body.hitWall) {
        hitWall = true;
        wx = body.wallNormal.x;
        wz = body.wallNormal.z;
      }
      if (body.hitCeiling) hitCeiling = true;
      if (body.landVel) landVel = body.landVel;
    }
    body.hitWall = hitWall;
    body.wallNormal.set(wx, 0, wz);
    body.hitCeiling = hitCeiling;
    body.landVel = landVel;
  }
  _moveBodyStep(body: Body, dt: number) {
    const p = body.pos,
      v = body.vel;
    body.hitWall = false;
    body.hitCeiling = false;
    body.wallNormal.set(0, 0, 0);
    body.landVel = 0;
    const wasGround = body.onGround;
    this._moveHoriz(body, v.x * dt, v.z * dt, wasGround || body.alwaysStep);
    if (body._bx !== 0) v.x = 0;
    if (body._bz !== 0) v.z = 0;
    const dy = v.y * dt;
    p.y += dy;
    const r = this._resolveAxis(body, 1, dy);
    body.onGround = false;
    if (r > 0) {
      body.onGround = true;
      body.landVel = v.y;
      if (v.y < 0) v.y = 0;
    } else if (r < 0) {
      body.hitCeiling = true;
      if (v.y > 0) v.y = 0;
    }
    if (!body.onGround && wasGround && v.y <= 0 && !body.noSnap) {
      const probe = body.stepHeight;
      p.y -= probe;
      const r2 = this._resolveAxis(body, 1, -probe);
      if (r2 > 0) {
        body.onGround = true;
        v.y = 0;
      } else p.y += probe;
    }
  }

  // Ray vs all boxes (slab test). Returns {dist, point, normal, box} or null.
  raycast(
    o: THREE.Vector3Like,
    d: THREE.Vector3Like,
    maxDist = 1000,
    ignore: null | ((box: Collider) => boolean) = null,
  ) {
    return this.raycastBoxes(this.boxes, o, d, maxDist, ignore);
  }

  // Debris can use one grid bucket for short rays entirely within one horizontal cell.
  raycastShort(o: THREE.Vector3Like, d: THREE.Vector3Like, maxDist: number) {
    const c = this.cell;
    if (this.raycastGridCell !== c || !Number.isFinite(c) || !(maxDist > 0 && maxDist <= c))
      return this.raycast(o, d, maxDist);

    const x = o.x + d.x * maxDist;
    const z = o.z + d.z * maxDist;
    if (!Number.isFinite(x + z + o.y + d.y)) return this.raycast(o, d, maxDist);

    // Keep ambiguous boundary contacts on the full scan, including endpoint roundoff.
    const pad =
      EPS + 8 * Number.EPSILON * Math.max(Math.abs(x), Math.abs(z), Math.abs(o.x), Math.abs(o.z));
    const ix = Math.floor((Math.min(o.x, x) - pad) / c);
    const iz = Math.floor((Math.min(o.z, z) - pad) / c);
    if (
      ix !== Math.floor((Math.max(o.x, x) + pad) / c) ||
      iz !== Math.floor((Math.max(o.z, z) + pad) / c)
    )
      return this.raycast(o, d, maxDist);

    const bucket = this.grid.get(this._key(ix, iz));
    return bucket ? this.raycastBoxes(bucket, o, d, maxDist, null) : null;
  }

  private raycastBoxes(
    boxes: Collider[],
    o: THREE.Vector3Like,
    d: THREE.Vector3Like,
    maxDist: number,
    ignore: null | ((box: Collider) => boolean),
  ) {
    let best: Collider | null = null,
      bestT = maxDist,
      bAxis = -1,
      bSign = 0;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (ignore && ignore(b)) continue;
      let tmin = 0,
        tmax = bestT,
        nAxis = -1,
        nSign = 0,
        ok = true;
      for (let a = 0; a < 3; a++) {
        const ax = AX[a];
        const da = d[ax],
          oa = o[ax];
        if (Math.abs(da) < 1e-9) {
          if (oa < b.min[ax] || oa > b.max[ax]) {
            ok = false;
            break;
          }
          continue;
        }
        const inv = 1 / da;
        let t1 = (b.min[ax] - oa) * inv,
          t2 = (b.max[ax] - oa) * inv,
          sign = -1;
        if (t1 > t2) {
          const t = t1;
          t1 = t2;
          t2 = t;
          sign = 1;
        }
        if (t1 > tmin) {
          tmin = t1;
          nAxis = a;
          nSign = sign;
        }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) {
          ok = false;
          break;
        }
      }
      if (!ok || nAxis < 0) continue;
      // Moving a box can reorder a bucket; only exact ties need world order.
      if (
        tmin < bestT ||
        (tmin === bestT &&
          best !== null &&
          boxes !== this.boxes &&
          this.boxes.indexOf(b) < this.boxes.indexOf(best))
      ) {
        best = b;
        bestT = tmin;
        bAxis = nAxis;
        bSign = nSign;
      }
    }
    if (!best) return null;
    const point = new THREE.Vector3(o.x + d.x * bestT, o.y + d.y * bestT, o.z + d.z * bestT);
    const normal = new THREE.Vector3();
    normal[AX[bAxis]] = bSign;
    return { dist: bestT, point, normal, box: best };
  }
  // Highest walkable surface below a point
  groundBelow(x: number, y: number, z: number, maxDrop = 100) {
    const hit = this.raycast({ x, y, z }, { x: 0, y: -1, z: 0 }, maxDrop);
    return hit ? hit.point.y : y - maxDrop;
  }
  hasLineOfSight(
    a: THREE.Vector3Like,
    b: THREE.Vector3Like,
    ignore: null | ((box: Collider) => boolean) = null,
  ) {
    const d = new THREE.Vector3().subVectors(b, a);
    const len = d.length();
    if (len < 1e-4) return true;
    d.divideScalar(len);
    return this.raycast(a, d, len, ignore) === null;
  }
}

export const SEE_THROUGH = (b: Collider) => b.data.noShoot === true;

export function makeBody(
  pos: THREE.Vector3,
  halfW: number,
  height: number,
  stepHeight = 0.55,
): Body {
  return {
    pos: pos.clone(),
    vel: new THREE.Vector3(),
    halfW,
    height,
    stepHeight,
    onGround: false,
    hitWall: false,
    hitCeiling: false,
    wallNormal: new THREE.Vector3(),
    landVel: 0,
    noSnap: false,
    alwaysStep: false,
    _bx: 0,
    _bz: 0,
  };
}
