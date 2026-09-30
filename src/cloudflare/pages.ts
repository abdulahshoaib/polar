import type { CloudflareClient } from './client.ts';
import type { RawPagesDeployment } from './types.ts';
import { parseCfDate } from '../util.ts';

export type PagesStatus = 'queued' | 'building' | 'success' | 'failure' | 'canceled' | 'skipped';

export interface PagesDeploymentInfo {
  kind: 'pages';
  project: string;
  id: string;
  shortId: string;
  environment: string;
  status: PagesStatus;
  branch: string | null;
  commitHash: string | null;
  commitMessage: string | null;
  url: string | null;
  createdOn: Date;
  /** Set once the deployment has reached a final state. */
  durationMs: number | null;
}

const FINAL_STATUSES: readonly PagesStatus[] = ['success', 'failure', 'canceled'];

/**
 * Pages reports progress per stage (queued, initialize, clone_repo, build, deploy),
 * so the overall status is derived from the stages rather than read from one field.
 */
export function derivePagesStatus(raw: RawPagesDeployment): PagesStatus {
  if (raw.is_skipped) return 'skipped';
  const stages = raw.stages ?? [];
  if (stages.some((stage) => stage.status === 'failure')) return 'failure';
  if (stages.some((stage) => stage.status === 'canceled')) return 'canceled';

  const latest = raw.latest_stage;
  if (latest?.name === 'deploy' && latest.status === 'success') return 'success';
  if (latest?.name === 'queued') return 'queued';
  return 'building';
}

export function normalizePagesDeployment(project: string, raw: RawPagesDeployment): PagesDeploymentInfo {
  const status = derivePagesStatus(raw);
  const createdOn = parseCfDate(raw.created_on) ?? new Date();
  const endedOn = FINAL_STATUSES.includes(status) ? parseCfDate(raw.latest_stage?.ended_on) : null;
  const metadata = raw.deployment_trigger?.metadata;

  return {
    kind: 'pages',
    project,
    id: raw.id,
    shortId: raw.short_id ?? raw.id.slice(0, 8),
    environment: raw.environment ?? 'unknown',
    status,
    branch: metadata?.branch ?? null,
    commitHash: metadata?.commit_hash ?? null,
    commitMessage: metadata?.commit_message ?? null,
    url: raw.url ?? null,
    createdOn,
    durationMs: endedOn ? Math.max(0, endedOn.getTime() - createdOn.getTime()) : null,
  };
}

/** Latest deployments of a project, newest first. */
export async function fetchPagesDeployments(client: CloudflareClient, project: string, limit = 10): Promise<PagesDeploymentInfo[]> {
  const raw = await client.listPagesDeployments(project, limit);
  return raw
    .map((deployment) => normalizePagesDeployment(project, deployment))
    .sort((a, b) => b.createdOn.getTime() - a.createdOn.getTime())
    .slice(0, limit);
}
