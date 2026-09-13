import { SlashCommandBuilder } from 'discord.js';
import type { Command } from '../types.ts';

const command: Command = {
  data: new SlashCommandBuilder().setName('ping').setDescription('Check that the bot is alive'),
  async execute(interaction) {
    const started = Date.now();
    await interaction.reply('Pinging…');
    await interaction.editReply(`Pong! Round trip ${Date.now() - started}ms, gateway ${Math.round(interaction.client.ws.ping)}ms.`);
  },
};

export default command;
