import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { BRAND_COLOR } from '../embeds.ts';
import type { Command } from '../types.ts';
import { clip, code, discordTime, formatDuration } from '../util.ts';

function names(list: string[]): string {
  return list.length === 0 ? 'none' : clip(list.join(', '), 900);
}

const command: Command = {
  data: new SlashCommandBuilder().setName('status').setDescription('Show uptime and what the bot is watching'),

  async execute(interaction, ctx) {
    const snapshot = ctx.poller.snapshot();
    const embed = new EmbedBuilder()
      .setColor(snapshot.lastError ? 0xe74c3c : BRAND_COLOR)
      .setTitle('Polar status')
      .addFields(
        { name: 'Uptime', value: formatDuration(Date.now() - ctx.startedAt.getTime()), inline: true },
        { name: 'Gateway ping', value: `${Math.round(interaction.client.ws.ping)}ms`, inline: true },
        { name: 'Poll interval', value: `${snapshot.intervalSeconds}s`, inline: true },
        { name: 'Last poll', value: snapshot.lastPollAt ? discordTime(snapshot.lastPollAt) : 'not yet', inline: true },
        { name: 'Last successful poll', value: snapshot.lastSuccessAt ? discordTime(snapshot.lastSuccessAt) : 'not yet', inline: true },
        { name: 'Updates posted', value: String(snapshot.announced), inline: true },
        { name: `Pages projects (${snapshot.pagesProjects.length})`, value: names(snapshot.pagesProjects) },
        { name: `Workers (${snapshot.workerScripts.length})`, value: names(snapshot.workerScripts) },
      );

    if (snapshot.lastError) {
      embed.addFields({ name: 'Last error', value: code(clip(snapshot.lastError.replaceAll('`', "'"), 500)) });
    }
    await interaction.reply({ embeds: [embed] });
  },
};

export default command;
