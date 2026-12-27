import { it, expect } from 'vitest';
import {
  retarget,
  design,
  serialize,
  parseLabel,
  edit,
  warnings,
  batch,
} from '../../../packages/core';
it('migrates V1 and keeps unique layer ids across edits', () => {
  const p = design();
  const legacy = {
    version: 1,
    device: p.device,
    doc: { border: 0, items: [p.doc.items[1], p.doc.items[1]] },
  };
  const migrated = parseLabel(legacy);
  const ids = migrated.doc.items.map((o) => o.id);
  expect(new Set(ids).size).toBe(2);
  const q = edit(migrated, [{ target: ids[1]!, text: 'Hello' }]);
  expect(parseLabel(JSON.parse(serialize(q))).doc.items.map((o) => o.id)).toEqual(ids);
  expect(() => edit(q, [{ target: 'title', remove: true }])).toThrow();
});
it('fits batches, reports clipping and rejects malformed data', () => {
  const p = design({ template: 'Numbered boxes', csv: 'id\n01\n02', split: 'vertical' });
  expect(p.rows).toHaveLength(2);
  expect(() => batch(p, 'other\n3')).toThrow();
  expect(warnings(edit(p, [{ target: 'icon', x: 0 }]))).toContain('icon: possible clipping');
  expect(() => design({ icon: 'unknown' })).toThrow();
});
it('adds addressable layers and maintains identities across stock changes', () => {
  const p = design({ template: 'Numbered boxes', csv: 'id\n01' });
  const q = edit(p, [{ target: 'note', add: true, text: 'A', x: 142, y: 48 }]);
  const r = retarget(q, 'PM220');
  expect(r.rows).toEqual(p.rows);
  expect(r.doc.items.at(-1)).toMatchObject({
    id: q.doc.items.at(-1)?.id,
    x: 120,
    y: 160,
    role: 'note',
  });
  expect(() => edit(q, [{ target: 'note', add: true, text: 'B' }])).toThrow();
});
