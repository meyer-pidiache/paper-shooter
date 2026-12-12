import { expect, it } from 'vitest';
import { shieldBlocks } from '../../../../src/domain/shield.js';

it('blocks only an active shield inside the horizontal 120-degree front cone', () => {
  const target = { x: 0, z: 0 };
  const point = (angle: number): [number, number, number] => [
    Math.sin(angle),
    100,
    -Math.cos(angle),
  ];
  expect(shieldBlocks(true, 25, 0, target, point((59 * Math.PI) / 180))).toBe(true);
  expect(shieldBlocks(true, 25, 0, target, point((-59 * Math.PI) / 180))).toBe(true);
  expect(shieldBlocks(true, 25, 0, target, point((61 * Math.PI) / 180))).toBe(false);
  expect(shieldBlocks(true, 25, 0, target, [0, 0, 1])).toBe(false);
  expect(shieldBlocks(true, 25, Math.PI / 2, target, [-1, 0, 0])).toBe(true);
  expect(shieldBlocks(false, 25, 0, target, [0, 0, -1])).toBe(false);
  expect(shieldBlocks(true, 0, 0, target, [0, 0, -1])).toBe(false);
  expect(shieldBlocks(true, 25, 0, target, null)).toBe(false);
  expect(shieldBlocks(true, 25, 0, target, [0, 0, 0])).toBe(false);
});
