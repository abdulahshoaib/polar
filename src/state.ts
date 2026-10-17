import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createLogger } from './logger.ts';
import { errorMessage } from './util.ts';

const log = createLogger('state');

export interface PollerState {
  version: 1;
  /** Deployments created before this moment are never announced. */
  initializedAt: string;
  /** Pages: project -> deployment id -> last announced status. */
  pages: Record<string, Record<string, string>>;
  /** Workers: script -> ids of deployments already announced. */
  workers: Record<string, string[]>;
}

export function createEmptyState(): PollerState {
  return { version: 1, initializedAt: new Date().toISOString(), pages: {}, workers: {} };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isState(value: unknown): value is PollerState {
  return (
    isRecord(value) &&
    value.version === 1 &&
    typeof value.initializedAt === 'string' &&
    !Number.isNaN(Date.parse(value.initializedAt)) &&
    isRecord(value.pages) &&
    isRecord(value.workers)
  );
}

/** Keeps the poller state in a small JSON file so a restart does not re-announce deployments. */
export class StateStore {
  private readonly path: string;
  private lastWritten = '';

  constructor(path: string) {
    this.path = path;
  }

  load(): PollerState | null {
    let raw: string;
    try {
      raw = readFileSync(this.path, 'utf8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') log.warn(`could not read ${this.path}`, err);
      return null;
    }

    try {
      const parsed: unknown = JSON.parse(raw);
      if (!isState(parsed)) throw new Error('unexpected file contents');
      this.lastWritten = JSON.stringify(parsed, null, 2);
      log.info(`restored state from ${this.path}`);
      return parsed;
    } catch (err) {
      log.warn(`ignoring unreadable state file ${this.path}: ${errorMessage(err)}`);
      return null;
    }
  }

  save(state: PollerState): void {
    const serialized = JSON.stringify(state, null, 2);
    if (serialized === this.lastWritten) return;
    try {
      mkdirSync(dirname(this.path), { recursive: true });
      const tmp = `${this.path}.tmp`;
      writeFileSync(tmp, serialized);
      renameSync(tmp, this.path);
      this.lastWritten = serialized;
    } catch (err) {
      log.warn(`could not write ${this.path}`, err);
    }
  }
}
