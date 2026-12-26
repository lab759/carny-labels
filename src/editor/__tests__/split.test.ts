import { it, expect } from 'vitest';
import { encodeJob, decodeJob, profiles } from '../../printing/pipeline';
import { panel, resizePanel, toLocal, viewSplit } from '../split';
import { distribute, units } from '../arrange';
for (const device of ['P21', 'PM220'] as const)
  for (const split of ['horizontal', 'vertical'] as const) {
    it(`${device} ${split}: second panel is a half-turn, not a reflection`, () => {
      const { width, height } = profiles[device],
        side = panel(width, height, split);
      const data = new Uint8ClampedArray(width * height * 4).fill(255);
      const dot = width * 3 + 7;
      data.fill(0, dot * 4, dot * 4 + 3);
      const proof = decodeJob(encodeJob(device, { width, height, data }, { split, dither: true }));
      const ink = [];
      for (let i = 0; i < width * height; i++) if (proof.data[i * 4] === 0) ink.push(i);
      expect(ink).toEqual([dot, width * height - dot - 1]);
      expect(side.width * side.height).toBe((width * height) / 2);
    });
  }
it('layout roundtrip and view direction', () => {
  const items = [{ x: 36, y: 40, size: 24 }];
  resizePanel(items, 284, 96, undefined, 'horizontal');
  expect(items).toEqual([{ x: 89, y: 20, size: 12 }]);
  resizePanel(items, 284, 96, 'horizontal');
  expect(items).toEqual([{ x: 36, y: 40, size: 24 }]);
  expect(toLocal(0, 5, 1)[0]).toBe(5);
  expect(viewSplit('horizontal', 1)).toBe('vertical');
});
it('distributes unequal widths in spatial order, preserving layer groups', () => {
  const boxes = [
    { x: 16, width: 4 },
    { x: 2, width: 4 },
    { x: 5, width: 2 },
  ].map((o) => ({ ...o, y: 0, height: 1 }));
  expect(distribute(boxes, 'x')).toEqual([16, 2, 9]);
  expect(units([{}, { group: 1 }, { group: 1 }, {}])).toEqual([[0], [1, 2], [3]]);
});
