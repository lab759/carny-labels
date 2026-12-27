import { templates, make, borders } from './catalog.ts';
import { parseLabel, version, type Payload, type Item } from './document.ts';
import { profiles, type Device } from './profiles.ts';
import { resizePanel, panel, type Split } from './split.ts';
import { rotatedBox } from './arrange.ts';
import { fields, fill, parseCSV } from './fields.ts';

export type Design = {
  device?: string;
  template?: string;
  title?: string;
  subtitle?: string;
  icon?: string;
  border?: string;
  split?: string;
  csv?: string;
};
function index(names: string[], name: string) {
  const n = names.findIndex((v) => v.toLowerCase() === name.toLowerCase());
  if (n < 0) throw Error(`Unknown choice: ${name}`);
  return n;
}
export function batch(payload: Payload, csv: string) {
  const names = fields(payload.doc.items.map((o) => ('text' in o ? o.text : '')));
  if (!names.length && csv) throw Error('Use {{column}} in a text layer first.');
  return parseLabel({ ...payload, version, rows: csv ? parseCSV(csv, names) : [] });
}
export function design(input: Design = {}): Payload {
  const device = (input.device ?? 'P21') as Device;
  if (!Object.hasOwn(profiles, device)) throw Error('Choose P21 or PM220');
  const n = index(
    templates.map((t) => t[0]),
    input.template ?? 'Equipment',
  );
  const { items, border } = make(n, device === 'PM220');
  const split = input.split as Split | undefined;
  const { width, height } = profiles[device];
  const layers: Item[] = [];
  for (const [i, entry] of items.entries()) {
    const role = ['icon', 'title', 'subtitle'][i]!;
    const value = [input.icon, input.title, input.subtitle][i];
    if (value === '') continue;
    const o = { ...entry, role } as Item;
    if ('icon' in o) o.icon = value ?? o.icon;
    if ('text' in o) {
      o.text = value ?? o.text;
      if (input.icon === '' && device === 'P21') o.x = width / 2;
      if (input.subtitle === '' && device === 'P21') o.y = height / 2;
    }
    layers.push(o);
  }
  resizePanel(layers, width, height, undefined, split);
  const payload = parseLabel({
    version,
    device,
    doc: {
      split,
      items: layers,
      border: input.border === undefined ? border : index(borders, input.border),
    },
  });
  if (input.csv) payload.rows = batch(payload, input.csv).rows;
  fit(payload);
  return payload;
}
// Conservative estimates only. The actual fonts are available in the browser proof.
function extent(o: Item, p: Payload) {
  if (!('text' in o)) return o.size;
  const variants = p.rows?.length ? p.rows.map((row) => fill(o.text, row)) : [o.text];
  return Math.max(
    ...variants.map(
      (s) =>
        Array.from(s).reduce(
          (w, c) => w + (/[il., !:]/.test(c) ? 0.33 : /[MW@]|[^\x00-\x7f]/.test(c) ? 1 : 0.72),
          0,
        ) * o.size,
    ),
  );
}
function bounds(p: Payload) {
  const { width, height } = profiles[p.device];
  return panel(width, height, p.doc.split);
}
export function fit(p: Payload) {
  const { width } = bounds(p);
  for (const o of p.doc.items) {
    if (!('text' in o) || o.locked) continue;
    const space = 2 * Math.min(o.x, width - o.x) - 18;
    o.size = Math.max(1, Math.floor(o.size * Math.min(1, space / Math.max(1, extent(o, p)))));
  }
}
function layerBox(o: Item, p: Payload) {
  return rotatedBox(
    { x: o.x, y: o.y, width: extent(o, p), height: 'aspect' in o ? o.size / o.aspect : o.size },
    o.angle,
  );
}
export function smallTextHint(device: Device, o: Item) {
  if (!('text' in o) || !o.text.trim()) return '';
  const min = device === 'P21' ? (o.bold ? 16 : 14) : 9;
  return o.size < min
    ? `Small text: try at least ${min} dots for ${o.bold ? 'bold' : 'regular'} text.`
    : '';
}
export function warnings(p: Payload) {
  const { width, height } = bounds(p);
  const issues: string[] = [];
  if (!p.doc.items.length) issues.push('Empty design');
  if (!p.rows?.length && fields(p.doc.items.map((o) => ('text' in o ? o.text : ''))).length)
    issues.push('Batch data required');
  for (const o of p.doc.items) {
    const key = o.role ?? o.id;
    const b = layerBox(o, p);
    if (b.width / 2 > Math.min(o.x, width - o.x) || b.height / 2 > Math.min(o.y, height - o.y))
      issues.push(`${key}: possible clipping`);
    const hint = smallTextHint(p.device, o);
    if (hint) issues.push(`${key}: ${hint}`);
  }
  return issues;
}
export interface Edit {
  target: string;
  remove?: boolean;
  add?: boolean;
  text?: string;
  icon?: string;
  size?: number;
  x?: number;
  y?: number;
  angle?: number;
  bold?: boolean;
}
export function edit(source: Payload, changes: Edit[], border?: string, autoFit = false) {
  const p = parseLabel({ ...source, version });
  if (border !== undefined) p.doc.border = index(borders, border);
  for (const { target, remove, add, ...patch } of changes) {
    const matches = p.doc.items.filter((o) => o.id === target || o.role === target);
    if (add) {
      if (matches.length || remove || (patch.text === undefined) === (patch.icon === undefined))
        throw Error('Use a new role and exactly one of text or icon');
      const { width, height } = bounds(p);
      const layer = { role: target, x: width / 2, y: height / 2, angle: 0, size: 18, ...patch };
      p.doc.items.push(
        patch.text !== undefined
          ? { ...layer, font: 'Arial', text: patch.text }
          : { ...layer, icon: patch.icon! },
      );
      continue;
    }
    const o = matches[0];
    if (matches.length !== 1 || !o || o.locked)
      throw Error(`Expected one unlocked layer: ${target}`);
    if (remove) {
      p.doc.items.splice(p.doc.items.indexOf(o), 1);
      continue;
    }
    if (
      ((patch.text !== undefined || patch.bold !== undefined) && !('text' in o)) ||
      (patch.icon !== undefined && !('icon' in o))
    )
      throw Error('Wrong layer type');
    Object.assign(o, patch);
  }
  if (autoFit) fit(p);
  return parseLabel({ ...p, version });
}

// A Roam thing is one design, unlike the independent local drafts per printer.
// Keep layout and aspect ratios, centering the previous panel on the new stock.
export function retarget(source: Payload, device: string) {
  if (!Object.hasOwn(profiles, device)) throw Error('Choose P21 or PM220');
  const p = parseLabel({ ...source, version, device });
  const before = bounds(source),
    after = bounds(p);
  // Preserve the fraction of stock occupied by the artwork, not the blank
  // space around it. Fitting the entire old sheet compounds shrinkage each trip.
  let width = 0,
    height = 0;
  for (const item of source.doc.items) {
    const b = layerBox(item, source);
    width = Math.max(width, 2 * Math.abs(b.x - before.width / 2) + b.width);
    height = Math.max(height, 2 * Math.abs(b.y - before.height / 2) + b.height);
  }
  const coverage = (side: typeof before) => Math.max(width / side.width, height / side.height);
  const scale = width ? coverage(before) / coverage(after) : 1;
  for (const o of p.doc.items) {
    o.x = after.width / 2 + (o.x - before.width / 2) * scale;
    o.y = after.height / 2 + (o.y - before.height / 2) * scale;
    o.size *= scale;
  }
  return p;
}
