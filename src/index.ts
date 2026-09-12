import { Client, Events, GatewayIntentBits, MessageFlags } from 'discord.js';
import type { ChatInputCommandInteraction } from 'discord.js';
import { loadDiscordConfig } from './config.ts';
import { loadCommands } from './loader.ts';
import { createLogger } from './logger.ts';
import type { AppContext } from './types.ts';

const log = createLogger('bot');

async function replyWithError(interaction: ChatInputCommandInteraction): Promise<void> {
  const content = 'Something went wrong while running that command.';
  if (interaction.deferred && !interaction.replied) await interaction.editReply({ content });
  else if (interaction.replied) await interaction.followUp({ content, flags: MessageFlags.Ephemeral });
  else await interaction.reply({ content, flags: MessageFlags.Ephemeral });
}

async function main(): Promise<void> {
  const config = loadDiscordConfig();
  const commands = await loadCommands();
  log.info(`loaded ${commands.size} command(s)`);

  const ctx: AppContext = { startedAt: new Date() };
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });

  client.on(Events.InteractionCreate, async (interaction) => {
    if (!interaction.isChatInputCommand()) return;
    const command = commands.get(interaction.commandName);
    if (!command) {
      log.warn(`unknown command: /${interaction.commandName}`);
      return;
    }
    try {
      await command.execute(interaction, ctx);
    } catch (err) {
      log.error(`command /${interaction.commandName} failed`, err);
      await replyWithError(interaction).catch((replyErr) => log.warn('could not report the failure to the user', replyErr));
    }
  });

  client.once(Events.ClientReady, (ready) => {
    log.info(`logged in as ${ready.user.tag}`);
  });

  await client.login(config.token);
}

main().catch((err) => {
  log.error('fatal error', err);
  process.exit(1);
});
