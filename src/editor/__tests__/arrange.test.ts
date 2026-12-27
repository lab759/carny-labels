import { expect, it } from 'vitest';
import { layerOrder, rotatedBox, align } from '../arrange';
const boxes = [
  { x: 20, y: 10, width: 20, height: 10 },
  rotatedBox({ x: 48, y: 54, width: 30, height: 14 }, 90),
];
it('aligns rotated edges and centers relative to selection', () => {
  expect(align(boxes, 'y', -1)).toEqual([10, 20]);
  expect(align(boxes, 'x', 0)).toEqual([32.5, 32.5]);
  expect(align(boxes, 'x', 1)).toEqual([45, 48]);
});
it('centers a group without collapsing its spacing', () => {
  expect(align(boxes, 'y', 0, { x: 142, y: 48, width: 284, height: 96 })).toEqual([21, 65]);
});
it('moves runs one level while preserving order and pinned layers', () => {
  expect(layerOrder(6, [1, 2, 5], 1)).toEqual([0, 3, 1, 2, 4, 5]);
  expect(layerOrder(6, [1, 2, 5], -1)).toEqual([1, 2, 0, 3, 5, 4]);
  expect(layerOrder(6, [5, 1, 2], 1, true)).toEqual([0, 3, 4, 1, 2, 5]);
  expect(layerOrder(6, [5, 1, 2], -1, true)).toEqual([1, 2, 5, 0, 3, 4]);
});
