import type { EmbedBuilder } from 'discord.js';
import type { CloudflareClient } from './cloudflare/client.ts';
import { fetchPagesDeployments } from './cloudflare/pages.ts';
import type { PagesDeploymentInfo } from './cloudflare/pages.ts';
import { fetchWorkerDeployments } from './cloudflare/workers.ts';
import type { WorkerDeploymentInfo } from './cloudflare/workers.ts';
import { pagesEmbed, workersEmbed } from './embeds.ts';
import { createLogger } from './logger.ts';
import { createEmptyState } from './state.ts';
import type { PollerState, StateStore } from './state.ts';
import { errorMessage, mapLimit } from './util.ts';

const log = createLogger('poller');

/** How many deployments per project or script we remember and compare against. */
const WINDOW = 10;

/** Parallel requests per poll; keeps us well inside the Cloudflare API rate limit. */
const CONCURRENCY = 4;

export interface Notifier {
  send(embed: EmbedBuilder): Promise<void>;
}

export interface PollSnapshot {
  intervalSeconds: number;
  polls: number;
  announced: number;
  lastPollAt: Date | null;
  lastSuccessAt: Date | null;
  lastError: string | null;
  pagesProjects: string[];
  workerScripts: string[];
}

export interface PollerOptions {
  cloudflare: CloudflareClient;
  notifier: Notifier;
  intervalSeconds: number;
  store?: StateStore;
}

export class Poller {
  private readonly cloudflare: CloudflareClient;
  private readonly notifier: Notifier;
  private readonly intervalMs: number;
  private readonly store: StateStore | undefined;
  private readonly state: PollerState;
  private readonly stats: PollSnapshot;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running = false;
  private stopped = true;

  constructor(options: PollerOptions) {
    this.cloudflare = options.cloudflare;
    this.notifier = options.notifier;
    this.intervalMs = options.intervalSeconds * 1000;
    this.store = options.store;
    this.state = options.store?.load() ?? createEmptyState();
    this.stats = {
      intervalSeconds: options.intervalSeconds,
      polls: 0,
      announced: 0,
      lastPollAt: null,
      lastSuccessAt: null,
      lastError: null,
      pagesProjects: [],
      workerScripts: [],
    };
  }

  snapshot(): PollSnapshot {
    return { ...this.stats, pagesProjects: [...this.stats.pagesProjects], workerScripts: [...this.stats.workerScripts] };
  }

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    log.info(`polling Cloudflare every ${this.stats.intervalSeconds}s`);
    this.schedule(0);
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    this.store?.save(this.state);
  }

  private schedule(delayMs: number): void {
    this.timer = setTimeout(async () => {
      await this.pollOnce();
      if (!this.stopped) this.schedule(this.intervalMs);
    }, delayMs);
  }

  /** Runs one polling cycle. Never throws: failures are logged and shown in /status. */
  async pollOnce(): Promise<void> {
    if (this.running) return;
    this.running = true;
    const errors: string[] = [];

    try {
      const [projects, scripts] = await Promise.allSettled([this.cloudflare.listPagesProjects(), this.cloudflare.listWorkerScripts()]);

      if (projects.status === 'fulfilled') {
        this.stats.pagesProjects = projects.value.map((p) => p.name);
        errors.push(...(await this.pollPages(this.stats.pagesProjects)));
      } else {
        errors.push(`pages: ${errorMessage(projects.reason)}`);
      }

      if (scripts.status === 'fulfilled') {
        this.stats.workerScripts = scripts.value.map((s) => s.id);
        errors.push(...(await this.pollWorkers(this.stats.workerScripts)));
      } else {
        errors.push(`workers: ${errorMessage(scripts.reason)}`);
      }
    } catch (err) {
      errors.push(errorMessage(err));
    } finally {
      this.stats.polls += 1;
      this.store?.save(this.state);
      this.stats.lastPollAt = new Date();
      if (errors.length === 0) this.stats.lastSuccessAt = this.stats.lastPollAt;
      const summary = errors.length > 0 ? errors.join(' | ') : null;
      if (summary !== null && summary !== this.stats.lastError) log.warn(`poll finished with errors: ${summary}`);
      this.stats.lastError = summary;
      this.running = false;
    }
  }

  private async pollPages(projects: string[]): Promise<string[]> {
    const errors: string[] = [];
    await mapLimit(projects, CONCURRENCY, async (project) => {
      try {
        await this.handlePages(project, await fetchPagesDeployments(this.cloudflare, project, WINDOW));
      } catch (err) {
        errors.push(`pages/${project}: ${errorMessage(err)}`);
      }
    });
    return errors;
  }

  private async pollWorkers(scripts: string[]): Promise<string[]> {
    const errors: string[] = [];
    await mapLimit(scripts, CONCURRENCY, async (script) => {
      try {
        await this.handleWorkers(script, await fetchWorkerDeployments(this.cloudflare, script, WINDOW));
      } catch (err) {
        errors.push(`workers/${script}: ${errorMessage(err)}`);
      }
    });
    return errors;
  }

  /** Announce deployments we have not seen, and ones whose status changed since the last poll. */
  private async handlePages(project: string, deployments: PagesDeploymentInfo[]): Promise<void> {
    const known = this.state.pages[project] ?? {};
    const next: Record<string, string> = {};

    for (const d of [...deployments].reverse()) {
      const previous = known[d.id];
      if (previous === d.status || (previous === undefined && !this.isNew(d.createdOn))) {
        next[d.id] = d.status;
        continue;
      }
      const sent = await this.announce(pagesEmbed(d, this.cloudflare.accountId));
      if (sent) next[d.id] = d.status;
      else if (previous !== undefined) next[d.id] = previous;
    }
    this.state.pages[project] = next;
  }

  private async handleWorkers(script: string, deployments: WorkerDeploymentInfo[]): Promise<void> {
    const known = new Set(this.state.workers[script] ?? []);
    const next: string[] = [];

    for (const d of [...deployments].reverse()) {
      if (known.has(d.id) || !this.isNew(d.createdOn)) {
        next.push(d.id);
        continue;
      }
      if (await this.announce(workersEmbed(d, this.cloudflare.accountId))) next.push(d.id);
    }
    this.state.workers[script] = next.slice(-WINDOW);
  }

  /**
   * The first poll would otherwise announce every historical deployment. Anything created
   * before the poller was initialised is recorded silently instead.
   */
  private isNew(createdOn: Date): boolean {
    return createdOn.getTime() > Date.parse(this.state.initializedAt);
  }

  private async announce(embed: EmbedBuilder): Promise<boolean> {
    try {
      await this.notifier.send(embed);
      this.stats.announced += 1;
      return true;
    } catch (err) {
      log.error('could not post to Discord, will retry on the next poll', err);
      return false;
    }
  }
}
