import { Client, Events, GatewayIntentBits } from 'discord.js';
import { loadDiscordConfig } from './config.ts';
import { createLogger } from './logger.ts';

const log = createLogger('bot');

async function main(): Promise<void> {
  const config = loadDiscordConfig();
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });

  client.once(Events.ClientReady, (ready) => {
    log.info(`logged in as ${ready.user.tag}`);
  });

  await client.login(config.token);
}

main().catch((err) => {
  log.error('fatal error', err);
  process.exit(1);
});
