import { convertToGreyscaleByLuminance, ditherWithAtkinson } from '../utils/image';

import { profiles, type Device } from '../../packages/core/profiles';
export { profiles, type Device };
export interface Raster {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}
export interface PrintOptions {
  split?: import('../editor/split').Split;
  density: number;
  threshold: number;
  dither: boolean;
}
const encoder = new TextEncoder();
export const statusQuery = encoder.encode('\x1b!o\r\n');
export const configQuery = encoder.encode('CONFIG?\r\n');
const trailer = encoder.encode('\r\nPRINT 1\r\n');

function header(device: Device, density: number) {
  if (!Number.isInteger(density) || density < 0 || density > 15)
    throw new Error('Density must be 0–15');
  const p = profiles[device];
  return encoder.encode(
    `\x1b!o\r\nSIZE ${p.stockWidth} mm,${p.stockLength} mm\r\nGAP ${p.gap} mm, 0 mm\r\nDIRECTION ${p.direction},${p.mirror}\r\nDENSITY ${density}\r\nCLS\r\nBITMAP 0,0,${Math.ceil(p.height / 8)},${p.width},${p.mode},`,
  );
}

export const defaultThreshold = (device: Device) => (device === 'P21' ? 150 : 200);

export function encodeJob(
  device: Device,
  image: Raster,
  {
    density = 10,
    dither = false,
    threshold = dither ? 128 : defaultThreshold(device),
    split,
  }: Partial<PrintOptions> = {},
) {
  const { width, height } = profiles[device];
  if (image.width !== width || image.height !== height || image.data.length !== width * height * 4)
    throw new Error(`${device} requires ${width} × ${height} pixels`);
  if (!Number.isInteger(threshold) || threshold < 1 || threshold > 255)
    throw new Error('Threshold must be 1–255');
  const prefix = header(device, density);
  const data = convertToGreyscaleByLuminance(new Uint8ClampedArray(image.data));
  if (dither) ditherWithAtkinson(data, width, false, threshold);
  const stride = Math.ceil(height / 8);
  const result = new Uint8Array(prefix.length + stride * width + trailer.length).fill(255);
  result.set(prefix);
  // Rotate counter-clockwise. Paper is one, ink zero, most significant bit first.
  for (let y = 0; y < width; y++)
    for (let x = 0; x < height; x++) {
      // Resolve the copy after dithering: every printed dot on the second
      // side is an exact half-turn of a dot on the editable side.
      const original = x * width + width - 1 - y;
      const copy =
        split === 'horizontal'
          ? x >= height / 2
          : split === 'vertical' && width - 1 - y >= width / 2;
      const source = copy ? width * height - 1 - original : original;
      if (data[4 * source]! < threshold) {
        const i = prefix.length + y * stride + (x >> 3);
        result[i] = result[i]! & ~(128 >> (x % 8));
      }
    }
  result.set(trailer, result.length - trailer.length);
  return result;
}

// Virtual printer: consume the binary command by length, never split pixel
// bytes on CRLF. Return the print in editor orientation for inspection.
export function decodeJob(bytes: Uint8Array) {
  const match =
    /^SIZE (\d+) mm,(\d+) mm\r\nGAP (\d+) mm, 0 mm\r\nDIRECTION (\d),(\d)\r\nDENSITY (\d+)\r\nCLS\r\nBITMAP 0,0,(\d+),(\d+),(\d),/.exec(
      new TextDecoder('latin1').decode(bytes.subarray(statusQuery.length, 160)),
    );
  if (!match) throw new Error('Invalid printer commands');
  const device: Device = match[1] === '14' ? 'P21' : 'PM220';
  const density = Number(match[6]);
  const prefix = header(device, density);
  const stride = Number(match[7]),
    rows = Number(match[8]);
  const end = prefix.length + stride * rows;
  if (
    bytes.length !== end + trailer.length ||
    !prefix.every((b, i) => bytes[i] === b) ||
    !trailer.every((b, i) => bytes[end + i] === b)
  )
    throw new Error('Invalid print job');
  const { width, height } = profiles[device];
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const b = bytes[prefix.length + (width - x - 1) * stride + Math.floor(y / 8)]!;
      const i = (y * width + x) * 4;
      if (!(b & (0x80 >> (y % 8)))) data[i] = data[i + 1] = data[i + 2] = 0;
    }
  return { device, density, width, height, data };
}

// Packed dot bytes only, without serial headers, status queries or PRINT commands.
export function packBitmap(job: Uint8Array) {
  const { device, density } = decodeJob(job);
  return btoa(
    String.fromCharCode(...job.subarray(header(device, density).length, -trailer.length)),
  );
}
export function unpackBitmap(device: Device, density: number, bits: string) {
  const prefix = header(device, density);
  const pixels = Uint8Array.from(atob(bits), (c) => c.charCodeAt(0));
  const p = profiles[device];
  if (pixels.length !== p.width * Math.ceil(p.height / 8)) throw Error('Incorrect bitmap size');
  const job = new Uint8Array(prefix.length + pixels.length + trailer.length);
  job.set(prefix);
  job.set(pixels, prefix.length);
  job.set(trailer, prefix.length + pixels.length);
  return job;
}
export function proofPng(job: Uint8Array) {
  const { data, width, height } = decodeJob(job);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.putImageData(new ImageData(data, width, height), 0, 0);
  return canvas.toDataURL();
}
