export type Row = Record<string, string>;
export const MAX_ROWS = 100;
export const MAX_VALUE = 512;
export const MAX_FILE = 1_000_000;
const token = /\{\{([^{}\r\n]+)\}\}/g;

export function fields(texts: string[]) {
  const names = new Set<string>();
  for (const text of texts) {
    for (const match of text.matchAll(token)) {
      const name = match[1]!.trim();
      if (name) names.add(name);
    }
  }
  return [...names];
}

export function fill(text: string, row: Row): string {
  return text.replace(token, (original, key: string) => {
    const name = key.trim();
    return name && Object.hasOwn(row, name) ? row[name]! : original;
  });
}

export function sequence(
  field: string,
  values: Row,
  start: number,
  step: number,
  count: number,
  digits: number,
): Row[] {
  if (!Number.isInteger(count) || count < 1 || count > MAX_ROWS)
    throw Error(`Count must be 1–${MAX_ROWS}.`);
  if (!Number.isInteger(digits) || digits < 1 || digits > 16) throw Error('Use 1–16 digits.');
  if (
    ![start, step, step * (count - 1), start + step * (count - 1)].every(Number.isSafeInteger) ||
    !step
  )
    throw Error('Use safe whole numbers and a nonzero step.');
  return Array.from({ length: count }, (_, i) => {
    const n = start + step * i;
    return { ...values, [field]: (n < 0 ? '-' : '') + String(Math.abs(n)).padStart(digits, '0') };
  });
}

export function toCSV(rows: Row[], names: string[]) {
  const quote = (s: string) => (/[,"\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s);
  return [names, ...rows.map((row) => names.map((k) => (Object.hasOwn(row, k) ? row[k]! : '')))]
    .map((line) => line.map(quote).join(','))
    .join('\n');
}

export function parseCSV(source: string, names: string[]): Row[] {
  if (source.length > MAX_FILE) throw Error('CSV exceeds 1 MB.');
  const csv = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  // Match a complete cell at the current cursor, including its delimiter.
  const cell = /(?:"((?:[^"]|"")*)"|([^,"\n]*))(,|\n|$)/y;
  const rows: Row[] = [];
  let header: string[] | undefined;
  let line: string[] = [];
  while (cell.lastIndex < csv.length || line.length) {
    if (!line.length && csv[cell.lastIndex] === '\n') {
      cell.lastIndex++;
      continue;
    }
    const match = cell.exec(csv);
    if (!match) throw Error(`Invalid CSV quoting in record ${rows.length + (header ? 2 : 1)}.`);
    line.push(match[2] ?? match[1]!.replaceAll('""', '"'));
    if (line.length > 100) throw Error('Limit CSV to 100 columns.');
    if (match[3] === ',') continue;
    if (!header) {
      header = line.map((k) => k.trim());
      if (header.includes('') || new Set(header).size !== header.length)
        throw Error('Use unique, nonempty column names.');
      const missing = names.filter((k) => !header!.includes(k));
      if (missing.length) throw Error(`Missing columns: ${missing.join(', ')}`);
    } else {
      if (line.length !== header.length)
        throw Error(`Expected ${header.length} columns in data row ${rows.length + 1}.`);
      if (rows.length >= MAX_ROWS) throw Error(`Limit CSV to ${MAX_ROWS} data rows.`);
      rows.push(Object.fromEntries(names.map((k) => [k, line[header!.indexOf(k)]!])));
    }
    line = [];
  }
  if (!rows.length) throw Error('Include a header and at least one data row.');
  return rows;
}

export function validate(rows: Row[], names: string[]) {
  rows.forEach((row, i) => {
    for (const k of names) {
      if (!row[k]?.trim()) throw Error(`Enter ${k} for row ${i + 1}.`);
      if (row[k]!.length > MAX_VALUE) throw Error(`Limit ${k} to ${MAX_VALUE} characters.`);
    }
  });
  return rows;
}
