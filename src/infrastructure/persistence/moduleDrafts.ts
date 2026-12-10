import { getStudioDb, type DraftRecord } from '@/infrastructure/persistence/indexedDbStore';

export function buildDraftId(moduleType: string, key: string): string {
  return `${moduleType}:${key}`;
}

export async function saveModuleDraft<T>(
  moduleType: string,
  key: string,
  title: string,
  payload: T,
): Promise<DraftRecord> {
  const db = await getStudioDb();
  const record: DraftRecord = {
    id: buildDraftId(moduleType, key),
    moduleType,
    title,
    updatedAt: Date.now(),
    payload,
  };
  await db.put('drafts', record);
  return record;
}

export async function loadModuleDraft<T>(
  moduleType: string,
  key: string,
): Promise<(Omit<DraftRecord, 'payload'> & { payload: T }) | null> {
  const db = await getStudioDb();
  const record = await db.get('drafts', buildDraftId(moduleType, key));
  if (!record) return null;
  return record as Omit<DraftRecord, 'payload'> & { payload: T };
}

export async function listModuleDraftsByType(moduleType: string): Promise<DraftRecord[]> {
  const db = await getStudioDb();
  const records = await db.getAllFromIndex('drafts', 'by-type', moduleType);
  return records.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteModuleDraft(moduleType: string, key: string): Promise<void> {
  const db = await getStudioDb();
  await db.delete('drafts', buildDraftId(moduleType, key));
}
