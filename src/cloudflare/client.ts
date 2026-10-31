import { createLogger } from '../logger.ts';
import { errorMessage } from '../util.ts';
import type {
  CloudflareEnvelope,
  CloudflareMessage,
  RawPagesDeployment,
  RawPagesProject,
  RawWorkerDeployment,
  RawWorkerDeploymentList,
  RawWorkerScript,
} from './types.ts';

const log = createLogger('cloudflare');

const DEFAULT_BASE_URL = 'https://api.cloudflare.com/client/v4';
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_LIST_PAGES = 20;

const MAX_RETRIES = 3;

function isRetryable(status: number): boolean {
  return status === 429 || status >= 500;
}

function backoff(attempt: number): number {
  return 500 * 2 ** attempt;
}

function retryDelay(res: Response, attempt: number): number {
  const retryAfter = Number(res.headers.get('retry-after'));
  return Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 30_000) : backoff(attempt);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class CloudflareApiError extends Error {
  override name = 'CloudflareApiError';
  readonly status: number;
  readonly apiErrors: CloudflareMessage[];

  constructor(message: string, status: number, apiErrors: CloudflareMessage[] = []) {
    super(message);
    this.status = status;
    this.apiErrors = apiErrors;
  }
}

export interface CloudflareClientOptions {
  apiToken: string;
  accountId: string;
  baseUrl?: string;
  timeoutMs?: number;
}

export class CloudflareClient {
  readonly accountId: string;
  private readonly apiToken: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(options: CloudflareClientOptions) {
    this.accountId = options.accountId;
    this.apiToken = options.apiToken;
    this.baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  private accountPath(path: string): string {
    return `/accounts/${encodeURIComponent(this.accountId)}${path}`;
  }

  async request<T>(path: string, params: Record<string, string | number> = {}): Promise<CloudflareEnvelope<T>> {
    const url = new URL(`${this.baseUrl}${path}`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));

    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${this.apiToken}`, 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        if (isRetryable(res.status) && attempt < MAX_RETRIES) {
          const delay = retryDelay(res, attempt);
          log.warn(`${path} returned ${res.status}, retrying in ${delay}ms`);
          await sleep(delay);
          continue;
        }
        return await this.parse<T>(res);
      } catch (err) {
        if (err instanceof CloudflareApiError || attempt >= MAX_RETRIES) throw err;
        const delay = backoff(attempt);
        log.warn(`request to ${path} failed (${errorMessage(err)}), retrying in ${delay}ms`);
        await sleep(delay);
      }
    }
  }

  private async parse<T>(res: Response): Promise<CloudflareEnvelope<T>> {
    const body = (await res.json().catch(() => null)) as CloudflareEnvelope<T> | null;
    if (!res.ok || !body || !body.success) {
      const errors = body?.errors ?? [];
      const detail = errors.map((e) => e.message).join('; ') || res.statusText;
      throw new CloudflareApiError(`Cloudflare API ${res.status}: ${detail}`, res.status, errors);
    }
    return body;
  }

  /** All Pages projects in the account (the API pages results 10 at a time). */
  async listPagesProjects(): Promise<RawPagesProject[]> {
    const projects: RawPagesProject[] = [];
    for (let page = 1; page <= MAX_LIST_PAGES; page++) {
      const body = await this.request<RawPagesProject[]>(this.accountPath('/pages/projects'), { page, per_page: 10 });
      projects.push(...body.result);
      const totalPages = body.result_info?.total_pages ?? page;
      if (page >= totalPages || body.result.length === 0) break;
    }
    return projects;
  }

  /** Deployments of one Pages project, newest first. */
  async listPagesDeployments(project: string, perPage = 10): Promise<RawPagesDeployment[]> {
    const path = this.accountPath(`/pages/projects/${encodeURIComponent(project)}/deployments`);
    const body = await this.request<RawPagesDeployment[]>(path, { page: 1, per_page: perPage });
    return body.result;
  }

  /** Worker scripts in the account. */
  async listWorkerScripts(): Promise<RawWorkerScript[]> {
    const body = await this.request<RawWorkerScript[]>(this.accountPath('/workers/scripts'));
    return body.result;
  }

  /** Deployments of one Worker script; the API lists the active one first. */
  async listWorkerDeployments(script: string): Promise<RawWorkerDeployment[]> {
    const path = this.accountPath(`/workers/scripts/${encodeURIComponent(script)}/deployments`);
    const body = await this.request<RawWorkerDeploymentList>(path);
    return body.result.deployments ?? [];
  }
}
