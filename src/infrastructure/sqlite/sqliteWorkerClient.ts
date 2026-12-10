import * as Comlink from 'comlink';
import type { SqliteWorkerApi } from './sqlite.worker';

export type { SqliteWorkerApi };

let workerInstance: Worker | null = null;
let proxyInstance: Comlink.Remote<SqliteWorkerApi> | null = null;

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
  return getSqliteWorker();
}

export function disposeSqliteWorker(): void {
  if (workerInstance) {
    workerInstance.terminate();
    workerInstance = null;
    proxyInstance = null;
  }
}
