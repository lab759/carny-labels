import { borders, iconNames } from './catalog.ts';
import type { Row } from './fields.ts';
import { fields, validate, MAX_ROWS } from './fields.ts';
import type { Split } from './split.ts';
export type Item = {
  id?: string;
  type?: string;
  role?: string;
  group?: number;
  locked?: boolean;
  x: number;
  y: number;
  angle: number;
  size: number;
} & (
  | { text: string; font: string; bold?: boolean }
  | { icon: string }
  | {
      shape: 'line' | 'rect' | 'circle' | 'triangle' | 'diamond';
      aspect: number;
      filled?: boolean;
      stroke?: number;
      lockAspect?: boolean;
      corner?: 'sharp' | 'round' | 'bevel';
    }
  | { src: string; name: string; code?: { format: string; value: string }; aspect: number }
);
export interface Payload {
  rows?: Row[];
  device: 'P21' | 'PM220';
  doc: { perHalf?: boolean; split?: Split; border: number; items: Item[] };
}

export const version = 2;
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
    check(iconNames.includes(icon), 'Unknown label icon.');
    return { ...base, icon };
  }
  const aspect = number(value.aspect);
  check(aspect >= 0.0001 && base.size / aspect <= 10000);
  if (
    shape === 'line' ||
    shape === 'rect' ||
    shape === 'circle' ||
    shape === 'triangle' ||
    shape === 'diamond'
  ) {
    const { filled, stroke, lockAspect, corner } = value;
    check(lockAspect === undefined || (shape !== 'line' && typeof lockAspect === 'boolean'));
    check(
      corner === undefined ||
        ((shape === 'rect' || shape === 'line') &&
          (corner === 'sharp' || corner === 'round' || corner === 'bevel')),
    );
    check(filled === undefined || typeof filled === 'boolean');
    check(stroke === undefined || (typeof stroke === 'number' && stroke >= 1 && stroke <= 64));
    return { ...base, shape, aspect, filled, stroke, lockAspect, corner };
  }
  check(typeof name === 'string' && name.length <= 1024 && typeof src === 'string');
  check(
    /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(src),
    'Expected a PNG image.',
  );
  const code = value.code;
  if (code !== undefined) {
    record(code);
    const { format, value } = code;
    check(
      typeof format === 'string' &&
        ['QR', 'CODE128', 'EAN13', 'UPC'].includes(format) &&
        typeof value === 'string' &&
        value.length <= 4096,
    );
    return { ...base, src, name, aspect, code: { format, value } };
  }
  return { ...base, src, name, aspect };
}

export function identify(items: Item[]) {
  const ids = new Set<string>();
  for (const entry of items) {
    if (!entry.id || ids.has(entry.id))
      entry.id = crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-');
    ids.add(entry.id);
    entry.type =
      'text' in entry ? 'text' : 'icon' in entry ? 'icon' : 'shape' in entry ? 'shape' : 'image';
  }
}
export function parseLabel(data: unknown): Payload {
  record(data);
  check(data.version === 1 || data.version === version, 'Unsupported label file version.');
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
  const items = doc.items.map((raw: unknown) => {
    const entry = item(raw);
    record(raw);
    for (const key of ['id', 'role'] as const) {
      const val = raw[key];
      if (val !== undefined) {
        check(typeof val === 'string' && /^[\w-]{1,80}$/.test(val));
        entry[key] = val;
      }
    }
    return entry;
  });
  identify(items);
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
  }
  const result: Payload = { device, doc: { border, items, split, perHalf } };
  if (data.rows !== undefined) {
    check(Array.isArray(data.rows) && data.rows.length <= MAX_ROWS);
    const names = fields(items.map((o) => ('text' in o ? o.text : '')));
    for (const row of data.rows) {
      record(row);
      check(Object.values(row).every((v) => typeof v === 'string' && v.length <= 512));
    }
    result.rows = validate(data.rows, names);
  }
  return result;
}
export function serialize(payload: Payload) {
  return JSON.stringify({ version, ...parseLabel({ ...payload, version }) });
}
