import { expect, it, vi } from 'vitest';
import { profiles, decodeJob, encodeJob, statusQuery, type Device } from '../pipeline';
import { sendBatch } from '../batch';
import { parseConfig, parsePrinterStatus } from '../../core/PrinterStatus';
import { ditherWithAtkinson } from '../../utils/image';

function paper(device: Device = 'P21') {
  const { width, height } = profiles[device];
  return { width, height, data: new Uint8ClampedArray(width * height * 4).fill(255) };
}
const text = new TextDecoder('latin1');
it.each(['P21', 'PM220'] as const)(
  'packs %s corners MSB-first with no shifted columns',
  (device) => {
    const image = paper(device);
    const { width, height, data } = image;
    for (const [x, y] of [
      [0, 0],
      [width - 1, 0],
      [width - 1, 7],
      [width - 1, height - 1],
      [0, height - 1],
    ] as const) {
      const start = (x + y * width) * 4;
      data.fill(0, start, start + 3);
    }
    const bytes = encodeJob(device, image);
    const prefix = `\x1b!o\r\nSIZE ${device === 'P21' ? '14 mm,40' : '40 mm,30'} mm\r\nGAP ${device === 'P21' ? 5 : 6} mm, 0 mm\r\nDIRECTION 1,${device === 'P21' ? 1 : 0}\r\nDENSITY 10\r\nCLS\r\nBITMAP 0,0,${height / 8},${width},1,`;
    expect(text.decode(bytes.slice(0, prefix.length))).toBe(prefix);
    const bits = bytes.slice(prefix.length, prefix.length + (width * height) / 8);
    expect(bits[0]).toBe(0x7e);
    expect(bits[height / 8 - 1]).toBe(0xfe);
    expect(bits.at(-height / 8)).toBe(0x7f);
    expect(bits.at(-1)).toBe(0xfe);
    expect(text.decode(bytes.slice(prefix.length + bits.length))).toBe('\r\nPRINT 1\r\n');
    expect(decodeJob(bytes).data.every((v, i) => v === data[i])).toBe(true);
  },
);
it('flattens on white, uses luminance, preserves original', () => {
  const image = paper();
  image.data.set([0, 0, 0, 0, 0, 0, 0, 40, 255, 0, 0, 255, 0, 255, 0, 255]);
  const { data } = decodeJob(encodeJob('P21', image, { threshold: 128 }));
  expect([data[0], data[4], data[8], data[12]]).toEqual([255, 255, 0, 255]);
  expect(image.data[3]).toBe(0);
});
it('bounds error diffusion to valid neighbors and leaves alpha alone', () => {
  const data = new Uint8ClampedArray([
    0, 0, 0, 255, 120, 120, 120, 255, 120, 120, 120, 255, 0, 0, 0, 255,
  ]);
  ditherWithAtkinson(data, 2);
  expect(data[8]).toBe(255);
  expect(data[11]).toBe(255);
  const single = new Uint8ClampedArray([120, 120, 120, 255, 105, 105, 105, 255]);
  expect(ditherWithAtkinson(single, 1)[4]).toBe(0);
});
it('rejects invalid parameters and damaged jobs', () => {
  const image = paper();
  expect(() => encodeJob('PM220', image)).toThrow();
  expect(() => encodeJob('P21', image, { density: 16 })).toThrow();
  expect(() => decodeJob(encodeJob('P21', image).slice(0, -1))).toThrow();
});
it('parses device replies defensively', () => {
  expect(parsePrinterStatus(new Uint8Array(14))).toBeNull();
  expect(parseConfig(new Uint8Array(17))).toBeNull();
  const data = new Uint8Array(17);
  data.set(new TextEncoder().encode('CONFIG'));
  data.set([203, 1, 2, 3], 8);
  expect(parseConfig(data)).toMatchObject({ dpi: 203, hardware: '1.2.3' });
});
it('preflights the entire run, then stops at no paper', async () => {
  const job = encodeJob('P21', paper());
  const ready = new Uint8Array(15),
    noPaper = new Uint8Array(15);
  noPaper[0] = 4;
  const printer = {
    query: vi.fn().mockResolvedValueOnce(ready).mockResolvedValue(noPaper),
    write: vi.fn().mockResolvedValue(undefined),
  };
  const signal = new AbortController().signal;
  const progress = vi.fn();
  await expect(sendBatch(printer, [job, job.slice(0, -2)], 1, signal, progress)).rejects.toThrow();
  await expect(sendBatch(printer, [job], 101, signal, progress)).rejects.toThrow();
  expect(printer.query).not.toHaveBeenCalled();
  await expect(sendBatch(printer, [job], 2, signal, progress)).rejects.toThrow('no paper');
  expect(printer.query).toHaveBeenCalledWith(statusQuery, 15);
  expect(printer.write).toHaveBeenCalledTimes(1);
  expect(progress).toHaveBeenCalledWith(1);
});

it('cancels between labels and does not retry failed writes', async () => {
  const job = encodeJob('P21', paper());
  const controller = new AbortController();
  const printer = {
    query: vi.fn().mockResolvedValue(new Uint8Array(15)),
    write: vi.fn().mockResolvedValue(undefined),
  };
  await expect(
    sendBatch(printer, [job], 3, controller.signal, () => controller.abort()),
  ).rejects.toThrow();
  expect(printer.write).toHaveBeenCalledTimes(1);
  printer.write.mockRejectedValueOnce(new Error('Gone'));
  await expect(sendBatch(printer, [job], 3, new AbortController().signal, vi.fn())).rejects.toThrow(
    'Gone',
  );
  expect(printer.write).toHaveBeenCalledTimes(2);
});
