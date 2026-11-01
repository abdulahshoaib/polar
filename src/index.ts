import { Client, Events, GatewayIntentBits, MessageFlags } from 'discord.js';
import type { ChatInputCommandInteraction } from 'discord.js';
import { CloudflareClient } from './cloudflare/client.ts';
import { loadConfig } from './config.ts';
import { loadCommands } from './loader.ts';
import { createLogger } from './logger.ts';
import { Poller } from './poller.ts';
import type { Notifier } from './poller.ts';
import { StateStore } from './state.ts';
import type { AppContext } from './types.ts';

const log = createLogger('bot');

function createNotifier(client: Client, channelId: string): Notifier {
  return {
    async send(embed) {
      const channel = await client.channels.fetch(channelId);
      if (!channel?.isSendable()) throw new Error(`channel ${channelId} is missing or the bot cannot send messages there`);
      await channel.send({ embeds: [embed] });
    },
  };
}

async function replyWithError(interaction: ChatInputCommandInteraction): Promise<void> {
  const content = 'Something went wrong while running that command.';
  if (interaction.deferred && !interaction.replied) await interaction.editReply({ content });
  else if (interaction.replied) await interaction.followUp({ content, flags: MessageFlags.Ephemeral });
  else await interaction.reply({ content, flags: MessageFlags.Ephemeral });
}

async function main(): Promise<void> {
  const config = loadConfig();
  const commands = await loadCommands();
  log.info(`loaded ${commands.size} command(s)`);

  const client = new Client({ intents: [GatewayIntentBits.Guilds] });
  const cloudflare = new CloudflareClient({ apiToken: config.cloudflareToken, accountId: config.accountId });
  const poller = new Poller({
    cloudflare,
    notifier: createNotifier(client, config.channelId),
    intervalSeconds: config.pollIntervalSeconds,
    store: config.stateFile ? new StateStore(config.stateFile) : undefined,
  });
  const ctx: AppContext = { startedAt: new Date(), cloudflare, poller };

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
    poller.start();
  });

  client.on(Events.Error, (err) => log.error('discord client error', err));
  client.on(Events.Warn, (message) => log.warn(message));

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    log.info(`received ${signal}, shutting down`);
    poller.stop();
    await client.destroy();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => log.error('unhandled promise rejection', reason));

  await client.login(config.token);
}

main().catch((err) => {
  log.error('fatal error', err);
  process.exit(1);
});
