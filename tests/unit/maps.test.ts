import { afterEach, describe, expect, it, vi } from 'vitest';
import baseline from '../fixtures/maps-baseline.json';
import { Mesh, Raycaster, Scene, ShaderMaterial, Vector3, type BufferGeometry } from 'three';
import { World } from '../../src/engine/physics.js';
import { buildLevel, LEVELS } from '../../src/maps/index.js';
import { INK } from '../../src/shared/ink.js';
import { levelFingerprint, seededRandom } from '../support/level-fingerprint';

afterEach(() => vi.restoreAllMocks());

describe('existing map output', () => {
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
    // Sample each sphere's top vertex even where neighboring spheres overlap.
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
    const corner = arena ? 71 : 58;
    expect(inksAtVertex(meshes, corner, -1, corner)).toEqual([INK.BLACK]);
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const origin = new Vector3(-90 + Math.cos(angle) * 19, 110 + Math.sin(angle) * 19, -150);
      const [hit] = new Raycaster(origin, new Vector3(0, 0, -1), 0, 12).intersectObjects(meshes);
      const ray = meshes.find((mesh) => mesh === hit?.object);
      expect(ray?.material.uniforms.uInk.value).toBe(INK.BLUE);
    }
  });
}

it('joins both District arena roofs with a single deck and clear railing openings', () => {
  const world = new World();
  buildLevel(new Scene(), world, 'district', { arena: true });
  const deckAt = (x: number) =>
    world.boxes.filter(
      ({ min, max }) =>
        min.x < x && max.x > x && min.z < 6 && max.z > 6 && max.y === 12 && min.y === 11.6,
    );
  const [deck] = deckAt(0);
  expect(deck).toBeDefined();
  expect(deck.min.x).toBe(-25);
  expect(deck.max.x).toBe(24);
  expect(deckAt(-24.9)).toEqual([deck]);
  expect(deckAt(23.9)).toEqual([deck]);
  expect(deckAt(-25.1)).toHaveLength(1);
  expect(deckAt(24.1)).toHaveLength(1);
  const rails = world.boxes.filter(
    ({ min, max, data }) =>
      min.y === 12 &&
      data.noShoot &&
      data.noNav &&
      min.x < 20 &&
      max.x > -20 &&
      min.z > 4.6 &&
      max.z < 7.4,
  );
  expect(rails.map(({ min, max }) => [min.x, max.x, (min.z + max.z) / 2])).toEqual([
    [-25, 24, 7.2],
    [-25, 24, 4.8],
  ]);
  for (const x of [-25, 24])
    expect(
      world.boxes.some(
        ({ min, max }) =>
          min.x < x && max.x > x && min.z < 6 && max.z > 6 && min.y === 12 && max.y > 12,
      ),
    ).toBe(false);
});
