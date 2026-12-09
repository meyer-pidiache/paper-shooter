type Branch = readonly [direction: '+x' | '-x' | '+z' | '-z', y: number, length: number];
export type Tree = {
  x: number;
  z: number;
  canopyY: number;
  radius: number;
  trunkRadius: number;
  branches?: readonly Branch[];
  vines?: readonly (readonly [angle: number, length: number])[];
  fruit?: number;
};

export const trees: readonly Tree[] = [
  {
    x: -46,
    z: -46,
    canopyY: 22,
    radius: 7,
    trunkRadius: 1.7,
    branches: [
      ['+x', 8, 7],
      ['-z', 13, 6],
    ],
    vines: [
      [0.8, 10],
      [3.6, 12],
    ],
    fruit: 3,
  },
  {
    x: -14,
    z: -46,
    canopyY: 22,
    radius: 6,
    trunkRadius: 1.5,
    branches: [['+x', 7, 6]],
    vines: [[2.2, 9]],
    fruit: 2,
  },
  {
    x: 18,
    z: -30,
    canopyY: 28,
    radius: 7.5,
    trunkRadius: 1.9,
    branches: [
      ['-x', 10, 8],
      ['+z', 17, 7],
    ],
    vines: [
      [0.5, 12],
      [4.2, 14],
    ],
    fruit: 4,
  },
  {
    x: 18,
    z: 26,
    canopyY: 28,
    radius: 6.5,
    trunkRadius: 1.7,
    branches: [
      ['+x', 9, 7],
      ['-x', 16, 6],
    ],
    vines: [[1.6, 11]],
    fruit: 3,
  },
  {
    x: -28,
    z: 54,
    canopyY: 25,
    radius: 7,
    trunkRadius: 1.7,
    branches: [
      ['-x', 9, 7],
      ['-z', 15, 7],
    ],
    vines: [
      [5.2, 11],
      [2.6, 13],
    ],
    fruit: 3,
  },
  {
    x: 32,
    z: 54,
    canopyY: 25,
    radius: 6,
    trunkRadius: 1.5,
    branches: [
      ['+x', 8, 6],
      ['-z', 14, 6],
    ],
    vines: [[1.2, 12]],
    fruit: 2,
  },
  {
    x: -30,
    z: -14,
    canopyY: 34,
    radius: 8.5,
    trunkRadius: 2.2,
    branches: [
      ['+x', 11, 9],
      ['-z', 19, 8],
      ['+z', 26, 7],
    ],
    vines: [
      [0.2, 14],
      [2.4, 16],
      [4.4, 12],
    ],
    fruit: 5,
  },
  {
    x: 48,
    z: -44,
    canopyY: 30,
    radius: 7.5,
    trunkRadius: 1.9,
    branches: [
      ['-x', 10, 8],
      ['+z', 19, 7],
    ],
    vines: [
      [2.9, 14],
      [5.5, 11],
    ],
    fruit: 3,
  },
  {
    x: -56,
    z: 12,
    canopyY: 17,
    radius: 6,
    trunkRadius: 1.5,
    branches: [
      ['+x', 7, 7],
      ['-z', 11, 6],
    ],
    vines: [[0.4, 9]],
    fruit: 2,
  },
  {
    x: 56,
    z: 8,
    canopyY: 18,
    radius: 6.5,
    trunkRadius: 1.6,
    branches: [
      ['-x', 8, 7],
      ['+z', 12, 6],
    ],
    vines: [[3.3, 10]],
    fruit: 3,
  },
  {
    x: -62,
    z: -20,
    canopyY: 26,
    radius: 6.5,
    trunkRadius: 1.7,
    branches: [
      ['+x', 9, 8],
      ['+z', 16, 7],
    ],
    vines: [[0, 13]],
    fruit: 2,
  },
  {
    x: 62,
    z: 44,
    canopyY: 32,
    radius: 7,
    trunkRadius: 1.9,
    branches: [
      ['-x', 11, 9],
      ['-z', 19, 7],
      ['-x', 25, 6],
    ],
    vines: [
      [3, 15],
      [4.6, 12],
    ],
    fruit: 4,
  },
];
