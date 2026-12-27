import { parseLabel, serialize, type Payload } from '../../packages/core/document';
export type { Payload };
export async function importLabel(file: File): Promise<Payload> {
  if (file.size > 16 * 1024 * 1024) throw Error('Label files must be 16 MB or smaller.');
  const data: unknown = JSON.parse(await file.text());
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
  const blob = new Blob([serialize({ device, doc })], {
    type: 'application/json',
  });
  const link = document.createElement('a');
  link.download = `${name || `label-${device}`}.json`;
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
