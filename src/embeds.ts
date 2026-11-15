import { EmbedBuilder, escapeMarkdown } from 'discord.js';
import type { PagesDeploymentInfo, PagesStatus } from './cloudflare/pages.ts';
import type { WorkerDeploymentInfo } from './cloudflare/workers.ts';
import { clip, code, discordTime, firstLine, formatDuration } from './util.ts';

export const BRAND_COLOR = 0xf6821f;

const STATUS_COLORS: Record<PagesStatus, number> = {
  queued: 0x95a5a6,
  building: 0xf1c40f,
  success: 0x2ecc71,
  failure: 0xe74c3c,
  canceled: 0xe67e22,
  skipped: 0x7f8c8d,
};

const STATUS_EMOJI: Record<PagesStatus, string> = {
  queued: '⏳',
  building: '🔨',
  success: '✅',
  failure: '❌',
  canceled: '🚫',
  skipped: '⏭️',
};

const STATUS_LABEL: Record<PagesStatus, string> = {
  queued: 'Queued',
  building: 'Building',
  success: 'Deployed',
  failure: 'Failed',
  canceled: 'Canceled',
  skipped: 'Skipped',
};

function pagesUrl(accountId: string, d: PagesDeploymentInfo): string {
  return `https://dash.cloudflare.com/${accountId}/pages/view/${d.project}/${d.id}`;
}

function workersUrl(accountId: string, d: WorkerDeploymentInfo): string {
  return `https://dash.cloudflare.com/${accountId}/workers/services/view/${encodeURIComponent(d.script)}/production/deployments`;
}

export function pagesEmbed(d: PagesDeploymentInfo, accountId: string): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setColor(STATUS_COLORS[d.status])
    .setTitle(`${STATUS_EMOJI[d.status]} ${d.project} — ${STATUS_LABEL[d.status]}`)
    .setURL(pagesUrl(accountId, d))
    .setFooter({ text: `Cloudflare Pages · ${d.shortId}` })
    .setTimestamp(d.createdOn);

  if (d.commitMessage) embed.setDescription(escapeMarkdown(clip(firstLine(d.commitMessage), 200)));

  embed.addFields(
    { name: 'Environment', value: d.environment, inline: true },
    { name: 'Branch', value: d.branch ? code(d.branch) : 'n/a', inline: true },
    { name: 'Commit', value: d.commitHash ? code(d.commitHash.slice(0, 7)) : 'n/a', inline: true },
  );
  if (d.durationMs !== null) embed.addFields({ name: 'Duration', value: formatDuration(d.durationMs), inline: true });
  if (d.url) embed.addFields({ name: 'URL', value: d.url });
  return embed;
}

export function workersEmbed(d: WorkerDeploymentInfo, accountId: string): EmbedBuilder {
  const versions = d.versions.map((v) => `${code(v.versionId.slice(0, 8))} (${v.percentage}%)`).join('\n');
  const embed = new EmbedBuilder()
    .setColor(BRAND_COLOR)
    .setTitle(`🚀 ${d.script} — new deployment`)
    .setURL(workersUrl(accountId, d))
    .setFooter({ text: `Cloudflare Workers · ${d.id.slice(0, 8)}` })
    .setTimestamp(d.createdOn);

  if (d.message) embed.setDescription(escapeMarkdown(clip(firstLine(d.message), 200)));

  embed.addFields(
    { name: 'Version', value: versions || 'n/a', inline: true },
    { name: 'Source', value: escapeMarkdown(d.source), inline: true },
    { name: 'Author', value: escapeMarkdown(d.author ?? 'n/a'), inline: true },
    { name: 'Deployed', value: discordTime(d.createdOn), inline: true },
  );
  return embed;
}

export type DeploymentInfo = PagesDeploymentInfo | WorkerDeploymentInfo;

/** One-line summary used by /deployments. */
export function deploymentLine(d: DeploymentInfo): string {
  if (d.kind === 'pages') {
    const commit = d.commitMessage ? ` ${escapeMarkdown(clip(firstLine(d.commitMessage), 60))}` : '';
    const hash = d.commitHash ? code(d.commitHash.slice(0, 7)) : 'n/a';
    return `${STATUS_EMOJI[d.status]} **${d.project}** · ${escapeMarkdown(d.branch ?? 'n/a')} · ${hash}${commit} · ${discordTime(d.createdOn)}`;
  }
  const version = code((d.versions[0]?.versionId ?? d.id).slice(0, 8));
  return `🚀 **${d.script}** · ${version} · ${escapeMarkdown(d.author ?? d.source)} · ${discordTime(d.createdOn)}`;
}
