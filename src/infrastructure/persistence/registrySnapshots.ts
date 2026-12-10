import {
  getStudioDb,
  type RegistrySnapshotRecord,
} from '@/infrastructure/persistence/indexedDbStore';

const MAX_SNAPSHOTS_PER_PATH = 10;

export async function saveRegistrySnapshot(
  registryPath: string,
  rev: string | null,
  content: string,
  minIntervalMs = 0,
): Promise<RegistrySnapshotRecord | null> {
  const db = await getStudioDb();
  const savedAt = Date.now();
  const tx = db.transaction('registrySnapshots', 'readwrite');
  const store = tx.store;

  const existing = await store.index('by-path').getAll(registryPath);
  if (minIntervalMs > 0 && existing.length > 0) {
    const latest = existing.reduce((a, b) => (a.savedAt > b.savedAt ? a : b));
    if (savedAt - latest.savedAt < minIntervalMs) {
      await tx.done;
      return null;
    }
  }

  const record: RegistrySnapshotRecord = {
    id: `${registryPath}::${savedAt}::${crypto.randomUUID().slice(0, 8)}`,
    registryPath,
    savedAt,
    rev,
    content,
  };

  await store.put(record);

  const updatedList = [...existing, record];
  if (updatedList.length > MAX_SNAPSHOTS_PER_PATH) {
    const sorted = updatedList.sort((a, b) => b.savedAt - a.savedAt);
    const toDelete = sorted.slice(MAX_SNAPSHOTS_PER_PATH);
    for (const stale of toDelete) {
      await store.delete(stale.id);
    }
  }

  await tx.done;
  return record;
}

export async function listRegistrySnapshots(
  registryPath: string,
): Promise<RegistrySnapshotRecord[]> {
  const db = await getStudioDb();
  const records = await db.getAllFromIndex('registrySnapshots', 'by-path', registryPath);
  return records.sort((a, b) => b.savedAt - a.savedAt);
}
