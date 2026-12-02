import * as Comlink from 'comlink';
import type { SqliteWorkerApi } from './sqlite.worker';

export type { SqliteWorkerApi };

let workerInstance: Worker | null = null;
let proxyInstance: Comlink.Remote<SqliteWorkerApi> | null = null;
let initializedBase = false;

export function getSqliteWorker(): Comlink.Remote<SqliteWorkerApi> {
  if (!workerInstance || !proxyInstance) {
    workerInstance = new Worker(new URL('./sqlite.worker.ts', import.meta.url), {
      type: 'module',
    });
    proxyInstance = Comlink.wrap<SqliteWorkerApi>(workerInstance);
  }
  return proxyInstance;
}

export async function ensureSqliteWorkerReady(): Promise<Comlink.Remote<SqliteWorkerApi>> {
  const api = getSqliteWorker();
  if (!initializedBase) {
    await api.setBaseUrl(import.meta.env.BASE_URL || '/');
    initializedBase = true;
  }
  return api;
}

export function disposeSqliteWorker(): void {
  if (workerInstance) {
    workerInstance.terminate();
    workerInstance = null;
    proxyInstance = null;
    initializedBase = false;
  }
}
