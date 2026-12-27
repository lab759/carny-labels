import type { NamedLabel } from './storage';
import { parseLabel, serialize, type Payload } from '../../packages/core/document';
export type { Payload };
export async function importLabel(file: File): Promise<Payload> {
  if (file.size > 16 * 1024 * 1024) throw Error('Label files must be 16 MB or smaller.');
  const data: unknown = JSON.parse(await file.text());
  return decode(data);
}

async function decode(data: unknown) {
  const result = parseLabel(data);
  for (const entry of result.doc.items) {
    if (!('src' in entry)) continue;
    const image = new Image();
    image.src = entry.src;
    await image.decode();
  }
  return result;
}

export function exportLabel({ device, doc }: Payload, name: string) {
  download(serialize({ device, doc }), name || `label-${device}`);
}

function download(json: string, name: string) {
  const blob = new Blob([json], {
    type: 'application/json',
  });
  const link = document.createElement('a');
  link.download = `${name}.json`;
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

export function backup(labels: NamedLabel[]) {
  const copies = labels.map(({ name, payload }) => ({
    name,
    label: JSON.parse(serialize(payload)),
  }));
  download(JSON.stringify({ library: 'carny-1', copies }), 'carny-library');
}

export async function readBackup(file: File) {
  const data = JSON.parse(await file.text());
  if (data?.library !== 'carny-1' || !Array.isArray(data.copies) || !data.copies.length)
    throw Error('Not a Carny library backup.');
  const copies: NamedLabel[] = [];
  for (const copy of data.copies) {
    if (typeof copy?.name !== 'string' || !copy.name.trim() || copy.name.length > 80)
      throw Error('Invalid label name in backup.');
    copies.push({ name: copy.name, payload: await decode(copy.label) });
  }
  return copies;
}
