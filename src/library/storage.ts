import type { Payload } from './format';

const draft = 'draft',
  labels = 'labels';
let connection: Promise<IDBDatabase> | undefined;

function open() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('carny-labels', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(draft);
      request.result.createObjectStore(labels, { keyPath: 'id', autoIncrement: true });
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        connection = undefined;
      };
      resolve(db);
    };
  }).catch((error) => {
    connection = undefined;
    throw error;
  }));
}

async function run<T>(
  name: string,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(name, mode);
    const request = operation(tx.objectStore(name));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}

// Snapshot before awaiting IndexedDB: Vue proxies aren't structured-cloneable.
type Draft = Payload & {
  designs?: Record<Payload['device'], Payload['doc']>;
  savedIds?: Partial<Record<Payload['device'], number>>;
};
export async function saveDraft(payload: Draft) {
  const snapshot = JSON.stringify(payload);
  await run(draft, 'readwrite', (store) => store.put(snapshot, 'current'));
}

export async function loadDraft(): Promise<Draft | null> {
  const snapshot = await run<string | undefined>(draft, 'readonly', (store) =>
    store.get('current'),
  );
  return snapshot ? JSON.parse(snapshot) : null;
}

interface Entry {
  id: number;
  name: string;
  device: Payload['device'];
  snapshot: string;
}

export interface NamedLabel {
  name: string;
  payload: Payload;
}

function entry({ name, payload }: NamedLabel) {
  return { name, device: payload.device, snapshot: JSON.stringify(payload) };
}

// One transaction: a quota error must not leave a partially restored library.
export async function addLabels(copies: NamedLabel[]) {
  if (!copies.length) return;
  const records = copies.map(entry);
  return run<number>(labels, 'readwrite', (store) => {
    for (const record of records.slice(0, -1)) store.add(record);
    return store.add(records[records.length - 1]) as IDBRequest<number>;
  });
}

export async function getLabel(id: number) {
  const row = await run<Entry | undefined>(labels, 'readonly', (store) => store.get(id));
  if (row) return { id, name: row.name, payload: JSON.parse(row.snapshot) as Payload };
}

export async function listLabels() {
  const entries = await run<Entry[]>(labels, 'readonly', (store) => store.getAll());
  return entries
    .reverse()
    .map(({ id, name, snapshot }) => ({ id, name, payload: JSON.parse(snapshot) as Payload }));
}

export async function updateLabel(
  id: number,
  change: { name: string } | { payload: Payload; expected: string },
) {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(labels, 'readwrite');
    const store = tx.objectStore(labels);
    const request = store.get(id);
    request.onsuccess = () => {
      const current: Entry = request.result;
      if (!current || ('expected' in change && current.snapshot !== change.expected))
        return tx.abort();
      if ('name' in change) store.put({ ...current, name: change.name });
      else store.put({ id, ...entry({ name: current.name, payload: change.payload }) });
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}

export function deleteLabel(id: number) {
  return run(labels, 'readwrite', (store) => store.delete(id));
}
