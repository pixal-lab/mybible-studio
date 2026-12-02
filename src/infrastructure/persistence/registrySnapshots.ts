import {
  getStudioDb,
  type RegistrySnapshotRecord,
} from '@/infrastructure/persistence/indexedDbStore';

const MAX_SNAPSHOTS_PER_PATH = 10;

export async function saveRegistrySnapshot(
  registryPath: string,
  rev: string | null,
  content: string,
): Promise<RegistrySnapshotRecord> {
  const db = await getStudioDb();
  const savedAt = Date.now();
  const record: RegistrySnapshotRecord = {
    id: `${registryPath}::${savedAt}::${crypto.randomUUID().slice(0, 8)}`,
    registryPath,
    savedAt,
    rev,
    content,
  };

  await db.put('registrySnapshots', record);

  const existing = await db.getAllFromIndex('registrySnapshots', 'by-path', registryPath);
  if (existing.length > MAX_SNAPSHOTS_PER_PATH) {
    const sorted = [...existing].sort((a, b) => b.savedAt - a.savedAt);
    const toDelete = sorted.slice(MAX_SNAPSHOTS_PER_PATH);
    for (const stale of toDelete) {
      await db.delete('registrySnapshots', stale.id);
    }
  }

  return record;
}

export async function listRegistrySnapshots(
  registryPath: string,
): Promise<RegistrySnapshotRecord[]> {
  const db = await getStudioDb();
  const records = await db.getAllFromIndex('registrySnapshots', 'by-path', registryPath);
  return records.sort((a, b) => b.savedAt - a.savedAt);
}
