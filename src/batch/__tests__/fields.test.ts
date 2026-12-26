import { describe, expect, it } from 'vitest';
import { fields, fill, parseCSV, sequence, toCSV, validate, MAX_ROWS, MAX_VALUE } from '../fields';

describe('batch labels', () => {
  it('deduplicates trimmed fields and substitutes literally once', () => {
    const text = '{{ A }} {{A}} {{B}} {{unknown}}';
    expect(fields([text, '{{A}}'])).toEqual(['A', 'B', 'unknown']);
    expect(fill(text, { A: '$&', B: '{{A}}' })).toBe('$& $& {{A}} {{unknown}}');
    expect(fill('{{constructor}}', {})).toBe('{{constructor}}');
  });
  it('reads quoted multiline CSV and round trips data', () => {
    const names = ['id', 'name'];
    const rows = parseCSV('\uFEFFname,id,unused\r\n"A, ""B""\r\nC",007,\r\n', names);
    expect(rows).toEqual([{ id: '007', name: 'A, "B"\nC' }]);
    expect(parseCSV(toCSV(rows, names), names)).toEqual(rows);
  });
  it.each([
    'id',
    'other\nx',
    'id,id\nx,y',
    'id\nx,y',
    'id\n"x',
    'id\nx"y',
    'id\n"x"y',
    'id\n' + 'x\n'.repeat(MAX_ROWS + 1),
  ])('rejects invalid CSV %#', (csv) => {
    expect(() => parseCSV(csv, ['id'])).toThrow();
  });
  it('validates required fields and lengths', () => {
    for (const id of ['  ', 'x'.repeat(MAX_VALUE + 1)])
      expect(() => validate([{ id }], ['id'])).toThrow();
  });
  it('numbers a single field while retaining fixed values', () => {
    expect(sequence('id', { name: 'X' }, 1, -2, 2, 3)).toEqual([
      { name: 'X', id: '001' },
      { name: 'X', id: '-001' },
    ]);
  });
  it.each([
    [1, 0, 1, 1],
    [1, 1, MAX_ROWS + 1, 1],
    [1, 1, 1, 17],
    [1, 1, 1.5, 2],
    [Number.MAX_SAFE_INTEGER, 1, 2, 2],
  ])('rejects invalid sequence %#', (a, b, c, d) => {
    expect(() => sequence('id', {}, a, b, c, d)).toThrow();
  });
});
