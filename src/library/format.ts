import { borders, icons } from '../editor/labels.js';

import type { Split } from '../editor/split';
type Item = {
  group?: number;
  locked?: boolean;
  x: number;
  y: number;
  angle: number;
  size: number;
} & (
  | { text: string; font: string; bold?: boolean }
  | { icon: string }
  | { shape: 'line' | 'rect' | 'circle'; aspect: number }
  | { src: string; name: string; aspect: number }
);
export interface Payload {
  device: 'P21' | 'PM220';
  doc: { perHalf?: boolean; split?: Split; border: number; items: Item[] };
}

const version = 1;
function check(ok: unknown, message = 'Invalid label file.'): asserts ok {
  if (!ok) throw new Error(message);
}
function record(value: unknown): asserts value is Record<string, unknown> {
  check(value && typeof value === 'object' && !Array.isArray(value));
}
function number(value: unknown) {
  check(typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 10000);
  return value;
}
function item(value: unknown): Item {
  record(value);
  const { text, font, bold, icon, shape, src, name } = value;
  const { group, locked } = value;
  check(
    group === undefined ||
      (typeof group === 'number' && Number.isSafeInteger(group) && group > 0 && group < 100000000),
  );
  check(locked === undefined || typeof locked === 'boolean');
  const base = {
    group,
    locked,
    x: number(value.x),
    y: number(value.y),
    size: number(value.size),
    angle: number(value.angle),
  };
  check(base.size > 0 && base.size <= 1024);
  check(['text', 'icon', 'src', 'shape'].filter((key) => key in value).length === 1);
  if (typeof text === 'string') {
    check(text.length <= 10000 && typeof font === 'string' && /^[\w -]{1,80}$/.test(font));
    check(bold === undefined || typeof bold === 'boolean');
    return { ...base, text, font, bold };
  }
  if (typeof icon === 'string') {
    check(Object.hasOwn(icons, icon), 'Unknown label icon.');
    return { ...base, icon };
  }
  const aspect = number(value.aspect);
  check(aspect >= 0.0001 && base.size / aspect <= 10000);
  if (shape === 'line' || shape === 'rect' || shape === 'circle') return { ...base, shape, aspect };
  check(typeof name === 'string' && name.length <= 1024 && typeof src === 'string');
  check(
    /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(src),
    'Expected a PNG image.',
  );
  return { ...base, src, name, aspect };
}

export async function importLabel(file: File): Promise<Payload> {
  check(file.size <= 16 * 1024 * 1024, 'Label files must be 16 MB or smaller.');
  const data: unknown = JSON.parse(await file.text());
  record(data);
  check(data.version === version, 'Unsupported label file version.');
  const { device, doc } = data;
  check(device === 'P21' || device === 'PM220', 'Unknown printer.');
  record(doc);
  const border = number(doc.border);
  check(Number.isInteger(border) && border >= 0 && border < borders.length);
  check(Array.isArray(doc.items) && doc.items.length <= 500);
  const perHalf = doc.perHalf;
  check(perHalf === undefined || typeof perHalf === 'boolean');
  const split = doc.split;
  check(split === undefined || split === 'horizontal' || split === 'vertical');
  const items = doc.items.map(item);
  const seen = new Set<number>();
  items.forEach((o, i) => {
    if (!o.group) return;
    if (seen.has(o.group))
      check(
        items[i - 1]?.group === o.group && !!items[i - 1]?.locked === !!o.locked,
        'Invalid layer group',
      );
    seen.add(o.group);
  });
  let pixels = 0;
  for (const entry of items) {
    if (!('src' in entry)) continue;
    const bytes = Uint8Array.from(atob(entry.src.slice(22, 54)), (c) => c.charCodeAt(0));
    check(bytes.length === 24);
    const header = new DataView(bytes.buffer);
    pixels += header.getUint32(16) * header.getUint32(20);
    check(pixels <= 16000000, 'Images exceed the 16 megapixel limit.');
    const image = new Image();
    image.src = entry.src;
    await image.decode();
  }
  return { device, doc: { border, items, split, perHalf } };
}

export function exportLabel({ device, doc }: Payload, name: string) {
  const blob = new Blob([JSON.stringify({ version, device, doc }, null, 2)], {
    type: 'application/json',
  });
  const link = document.createElement('a');
  link.download = `${name || `label-${device}`}.json`;
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
