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
export async function saveDraft(payload: Payload) {
  const snapshot = JSON.stringify(payload);
  await run(draft, 'readwrite', (store) => store.put(snapshot, 'current'));
}

export async function loadDraft(): Promise<Payload | null> {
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

export async function saveLabel(name: string, payload: Payload) {
  const entry = { name, device: payload.device, snapshot: JSON.stringify(payload) };
  await run(labels, 'readwrite', (store) => store.add(entry));
}

export async function listLabels() {
  const entries = await run<Entry[]>(labels, 'readonly', (store) => store.getAll());
  return entries.reverse().map(({ id, name, device }) => ({ id, name, device }));
}

export async function loadLabel(id: number): Promise<Payload> {
  const entry = await run<Entry>(labels, 'readonly', (store) => store.get(id));
  return JSON.parse(entry.snapshot);
}

export function deleteLabel(id: number) {
  return run(labels, 'readwrite', (store) => store.delete(id));
}
