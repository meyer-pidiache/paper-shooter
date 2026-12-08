import { afterEach, describe, expect, it, vi } from 'vitest';
import baseline from '../fixtures/maps-baseline.json';
import { Mesh, Raycaster, Scene, ShaderMaterial, Vector3, type BufferGeometry } from 'three';
import { makeBody, World } from '../../src/engine/physics.js';
import { buildLevel, LEVELS } from '../../src/maps/index.js';
import { INK } from '../../src/shared/ink.js';
import { levelFingerprint, seededRandom } from '../support/level-fingerprint';

afterEach(() => vi.restoreAllMocks());

describe('recorded map output', () => {
  for (const key of ['district', 'mexico'] as const) {
    for (const arena of [false, true]) {
      it(`preserves ${key} in ${arena ? 'arena' : 'solo'}`, () => {
        vi.spyOn(Math, 'random').mockImplementation(seededRandom());
        expect(levelFingerprint(key, arena)).toEqual(baseline[`${key}-${arena}`]);
      });
    }
  }

  it('offers both existing maps', () => {
    expect(LEVELS.map((level) => level.key)).toEqual(['district', 'mexico']);
  });
});

function districtInkMeshes(arena: boolean) {
  const { meshes } = buildLevel(new Scene(), new World(), 'district', { arena });
  return meshes.filter(
    (mesh): mesh is Mesh<BufferGeometry, ShaderMaterial> =>
      mesh instanceof Mesh && mesh.material instanceof ShaderMaterial,
  );
}

function inksAtVertex(
  meshes: ReturnType<typeof districtInkMeshes>,
  x: number,
  y: number,
  z: number,
) {
  return meshes.flatMap(({ geometry, material }) => {
    const positions = geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      if (
        positions.getX(i) === Math.fround(x) &&
        positions.getY(i) === Math.fround(y) &&
        positions.getZ(i) === Math.fround(z)
      )
        return [material.uniforms.uInk.value];
    }
    return [];
  });
}

it('renders the District coffee mug body and handle in blue ink', () => {
  const meshes = districtInkMeshes(false);
  expect(inksAtVertex(meshes, 1.75 - 36.6, 1.8, 32), 'handle').toEqual([INK.BLUE]);
  expect(inksAtVertex(meshes, -40, 3.4, 34.6), 'body').toEqual([INK.BLUE]);
});

for (const arena of [false, true]) {
  const mode = arena ? 'arena' : 'solo';
  it(`renders the District sun and every cloud sphere in blue ink (${mode})`, () => {
    const meshes = districtInkMeshes(arena);
    expect.soft(inksAtVertex(meshes, -90, 122, -160), 'sun').toEqual([INK.BLUE]);
    const clouds = [
      [60, 70, -170, 1],
      [-20, 75, -190, 1.3],
      [140, 60, -80, 0.9],
      [-150, 65, 40, 1.1],
      [30, 80, 180, 1.2],
      [-90, 60, 170, 0.8],
    ];
    const nonBlueSpheres = clouds.flatMap(([cx, cy, cz, scale]) =>
      Array.from({ length: 6 }, (_, i) => {
        const x = cx + (i - 2.5) * 5 * scale;
        const y = cy + Math.sin(i * 1.7) * 2.5 * scale + Math.fround((4 + (i % 3)) * scale);
        const inks = inksAtVertex(meshes, x, y, cz);
        return inks.length === 1 && inks[0] === INK.BLUE ? null : { x, y, z: cz, inks };
      }).filter((sphere) => sphere !== null),
    );
    expect(nonBlueSpheres).toEqual([]);
  });

  it(`keeps the District ground black and the sun rays blue (${mode})`, () => {
    const meshes = districtInkMeshes(arena);
    expect(inksAtVertex(meshes, 58, -1, 58)).toEqual([INK.BLACK]);
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const origin = new Vector3(-90 + Math.cos(angle) * 19, 110 + Math.sin(angle) * 19, -150);
      const [hit] = new Raycaster(origin, new Vector3(0, 0, -1), 0, 12).intersectObjects(meshes);
      const ray = meshes.find((mesh) => mesh === hit?.object);
      expect(ray?.material.uniforms.uInk.value).toBe(INK.BLUE);
    }
  });
}

it('uses the solo District geometry and collision layout in multiplayer', () => {
  vi.spyOn(Math, 'random').mockImplementation(seededRandom());
  const solo = levelFingerprint('district', false);
  vi.spyOn(Math, 'random').mockImplementation(seededRandom());
  const multiplayer = levelFingerprint('district', true);

  expect(multiplayer.bounds).toEqual(solo.bounds);
  expect(multiplayer.spawns).toEqual(solo.spawns);
  expect(multiplayer.colliders).toBe(solo.colliders);
});

it('keeps District multiplayer spawn points clear of geometry and inside the shared bounds', () => {
  const world = new World();
  const level = buildLevel(new Scene(), world, 'district', { arena: true });
  const points = level.arenaSpawns;

  expect(points.length).toBeGreaterThan(0);
  for (const point of points) {
    const body = makeBody(point.clone(), 0.35, 1.75, 0.55);
    expect(point.x).toBeGreaterThan(level.bounds.minX);
    expect(point.x).toBeLessThan(level.bounds.maxX);
    expect(point.z).toBeGreaterThan(level.bounds.minZ);
    expect(point.z).toBeLessThan(level.bounds.maxZ);
    expect(world.overlapsBody(body)).toBe(false);
  }
});

it('keeps the central tower and giant pencil in District multiplayer', () => {
  const world = new World();
  buildLevel(new Scene(), world, 'district', { arena: true });

  expect(
    world.boxes.some(
      ({ min, max }) =>
        min.x === -7 &&
        max.x === 7 &&
        min.z === -7 &&
        max.z === 7 &&
        min.y === 15.6 &&
        max.y === 16,
    ),
  ).toBe(true);
  expect(
    world.boxes.some(
      ({ min, max }) =>
        min.x === -38 &&
        max.x === -22 &&
        min.y === 0 &&
        max.y === 1.6 &&
        min.z === 43.2 &&
        max.z === 44.8,
    ),
  ).toBe(true);
});
