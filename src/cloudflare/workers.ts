import type { CloudflareClient } from './client.ts';
import type { RawWorkerDeployment } from './types.ts';
import { parseCfDate } from '../util.ts';

export interface WorkerDeploymentInfo {
  kind: 'workers';
  script: string;
  id: string;
  createdOn: Date;
  source: string;
  author: string | null;
  message: string | null;
  triggeredBy: string | null;
  versions: { versionId: string; percentage: number }[];
}

export function normalizeWorkerDeployment(script: string, raw: RawWorkerDeployment): WorkerDeploymentInfo {
  return {
    kind: 'workers',
    script,
    id: raw.id,
    createdOn: parseCfDate(raw.created_on) ?? new Date(),
    source: raw.source ?? 'unknown',
    author: raw.author_email ?? null,
    message: raw.annotations?.['workers/message'] ?? null,
    triggeredBy: raw.annotations?.['workers/triggered_by'] ?? null,
    versions: (raw.versions ?? []).map((v) => ({ versionId: v.version_id, percentage: v.percentage })),
  };
}

/** Latest deployments of a Worker, newest first. */
export async function fetchWorkerDeployments(client: CloudflareClient, script: string, limit = 10): Promise<WorkerDeploymentInfo[]> {
  const raw = await client.listWorkerDeployments(script);
  return raw
    .map((deployment) => normalizeWorkerDeployment(script, deployment))
    .sort((a, b) => b.createdOn.getTime() - a.createdOn.getTime())
    .slice(0, limit);
}
