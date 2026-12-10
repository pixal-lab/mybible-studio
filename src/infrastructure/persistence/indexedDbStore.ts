import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export interface RegistrySnapshotRecord {
  id: string;
  registryPath: string;
  savedAt: number;
  rev: string | null;
  content: string;
}

export interface DraftRecord {
  id: string;
  moduleType: string;
  title: string;
  updatedAt: number;
  payload: unknown;
}

interface MyBibleStudioDbSchema extends DBSchema {
  registrySnapshots: {
    key: string;
    value: RegistrySnapshotRecord;
    indexes: { 'by-path': string };
  };
  drafts: {
    key: string;
    value: DraftRecord;
    indexes: { 'by-type': string };
  };
  kvMeta: {
    key: string;
    value: { key: string; value: unknown; updatedAt: number };
  };
}

const DB_NAME = 'mybible-studio-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<MyBibleStudioDbSchema>> | null = null;

export function getStudioDb(): Promise<IDBPDatabase<MyBibleStudioDbSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<MyBibleStudioDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('registrySnapshots')) {
          const snapStore = db.createObjectStore('registrySnapshots', { keyPath: 'id' });
          snapStore.createIndex('by-path', 'registryPath');
        }
        if (!db.objectStoreNames.contains('drafts')) {
          const draftStore = db.createObjectStore('drafts', { keyPath: 'id' });
          draftStore.createIndex('by-type', 'moduleType');
        }
        if (!db.objectStoreNames.contains('kvMeta')) {
          db.createObjectStore('kvMeta', { keyPath: 'key' });
        }
      },
      terminated() {
        dbPromise = null;
      },
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

export async function pingStudioDb(): Promise<boolean> {
  const db = await getStudioDb();
  const now = Date.now();
  await db.put('kvMeta', { key: '__diagnostic_ping__', value: true, updatedAt: now });
  const record = await db.get('kvMeta', '__diagnostic_ping__');
  return Boolean(record?.value);
}
