import { deflateSync, crc32 } from 'node:zlib';
import { matrix } from './generated/matrix.js';
import { panel, profiles, type Payload } from './generated/core/index.ts';
// A grayscale PNG at an integer number of dots per module, including the quiet zone.
function word(n: number) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(tag: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(tag), data]);
  return Buffer.concat([word(data.length), body, word(crc32(body))]);
}
export function addCode(p: Payload, format: string, value: string) {
  const m = matrix(format, value);
  const profile = profiles[p.device];
  const side = panel(profile.width, profile.height, p.doc.split);
  const scale = Math.floor(Math.min((side.width - 16) / m.width, (side.height - 16) / m.height));
  if (scale < 1) throw Error('Code will not fit this stock. Use shorter data or larger stock.');
  const width = m.width * scale,
    height = m.height * scale;
  const scan = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (!m.black(Math.floor(x / scale), Math.floor(y / scale)))
        scan[y * (width + 1) + x + 1] = 255;
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([word(width), word(height), Buffer.from([8, 0, 0, 0, 0])])),
    chunk('IDAT', deflateSync(scan)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  p.doc.items.push({
    role: 'code',
    name: format === 'QR' ? 'QR code' : 'Barcode',
    code: { format, value },
    src: 'data:image/png;base64,' + png.toString('base64'),
    aspect: width / height,
    x: Math.floor((side.width - width) / 2) + width / 2,
    y: Math.floor((side.height - height) / 2) + height / 2,
    size: width,
    angle: 0,
  });
  return scale;
}
