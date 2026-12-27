import assert from 'node:assert/strict';
import { it } from 'node:test';
import { inflateSync } from 'node:zlib';
import { addCode } from '../codes.ts';
import { design, serialize, parseLabel } from '../generated/core/index.ts';
for (const [format, value] of [
  ['QR', 'https://example.org'],
  ['CODE128', 'TEST'],
  ['UPC', '12345678901'],
  ['EAN13', '123456789012'],
])
  it(format + ' creates a printable PNG without a browser', () => {
    const p = design({ icon: '', title: '', subtitle: '' });
    addCode(p, format, value);
    const o = parseLabel(JSON.parse(serialize(p))).doc.items[0];
    assert.ok('src' in o);
    assert.equal(o.code?.value, value);
    const bytes = Buffer.from(o.src.split(',')[1], 'base64');
    const rows = inflateSync(bytes.subarray(41, 41 + bytes.readUInt32BE(33)));
    assert.equal(rows.length, (o.size + 1) * bytes.readUInt32BE(20));
    assert.ok(rows.includes(255));
  });
