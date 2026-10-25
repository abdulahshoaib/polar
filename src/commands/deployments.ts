import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import type { CloudflareClient } from '../cloudflare/client.ts';
import { fetchPagesDeployments } from '../cloudflare/pages.ts';
import { fetchWorkerDeployments } from '../cloudflare/workers.ts';
import { BRAND_COLOR, deploymentLine } from '../embeds.ts';
import type { DeploymentInfo } from '../embeds.ts';
import type { Command } from '../types.ts';
import { errorMessage, mapLimit } from '../util.ts';

const MAX_LINES = 10;
const PER_PROJECT = 5;
const CONCURRENCY = 4;

async function collect(cloudflare: CloudflareClient, pages: string[], scripts: string[], perTarget: number): Promise<DeploymentInfo[]> {
  const [pageResults, scriptResults] = await Promise.all([
    mapLimit(pages, CONCURRENCY, (name) => fetchPagesDeployments(cloudflare, name, perTarget)),
    mapLimit(scripts, CONCURRENCY, (name) => fetchWorkerDeployments(cloudflare, name, perTarget)),
  ]);
  return [...pageResults.flat(), ...scriptResults.flat()];
}

const command: Command = {
  data: new SlashCommandBuilder()
    .setName('deployments')
    .setDescription('Show the latest Cloudflare deployments')
    .addStringOption((option) =>
      option.setName('project').setDescription('Pages project or Worker name (default: everything)').setRequired(false),
    ),

  async execute(interaction, ctx) {
    await interaction.deferReply();
    const filter = interaction.options.getString('project')?.trim().toLowerCase() || null;
    const matches = (name: string): boolean => filter === null || name.toLowerCase() === filter;

    try {
      const [projects, scripts] = await Promise.allSettled([ctx.cloudflare.listPagesProjects(), ctx.cloudflare.listWorkerScripts()]);
      if (projects.status === 'rejected' && scripts.status === 'rejected') throw projects.reason;

      const pages = projects.status === 'fulfilled' ? projects.value.map((p) => p.name).filter(matches) : [];
      const workers = scripts.status === 'fulfilled' ? scripts.value.map((s) => s.id).filter(matches) : [];
      if (pages.length + workers.length === 0) {
        await interaction.editReply(filter ? 'No Pages project or Worker with that name was found.' : 'There are no Pages projects or Workers in this account.');
        return;
      }

      const deployments = (await collect(ctx.cloudflare, pages, workers, filter ? PER_PROJECT : 1))
        .sort((a, b) => b.createdOn.getTime() - a.createdOn.getTime())
        .slice(0, MAX_LINES);
      if (deployments.length === 0) {
        await interaction.editReply('Nothing has been deployed yet.');
        return;
      }

      const embed = new EmbedBuilder()
        .setColor(BRAND_COLOR)
        .setTitle('Latest deployments')
        .setDescription(deployments.map(deploymentLine).join('\n'))
        .setFooter({ text: `${pages.length} Pages project(s) · ${workers.length} Worker(s)` });
      await interaction.editReply({ embeds: [embed] });
    } catch (err) {
      await interaction.editReply(`Could not fetch deployments from Cloudflare: ${errorMessage(err)}`);
    }
  },
};

export default command;
