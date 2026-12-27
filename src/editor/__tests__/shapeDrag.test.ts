import { expect, it } from 'vitest';
import { dragShape } from '../shapeDrag';

const rect = { shape: 'rect', x: 50, y: 60, size: 40, aspect: 2, angle: 90 };

it('stretches a rotated side along its own axis, ignoring sideways motion', () => {
  const result = dragShape(rect, [1, 0], 15, 20);
  expect(result).toMatchObject({ x: 50, y: 70, size: 60, aspect: 3 });
});

it('keeps the opposite corner anchored when dragging a rotated top-left corner', () => {
  const result = dragShape(rect, [-1, -1], 10, -5);
  expect(result).toMatchObject({ x: 55, y: 57.5, size: 45, aspect: 1.5 });
});

it('can drag a line end past the other end without flipping its width', () => {
  const line = { ...rect, shape: 'line', aspect: 20, angle: 0 };
  const result = dragShape(line, [-1, 0], 50, 0);
  expect(result).toMatchObject({ x: 75, y: 60, size: 10, aspect: 5, angle: 180 });
});
