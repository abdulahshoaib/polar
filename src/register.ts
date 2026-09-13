import { REST, Routes } from 'discord.js';
import { loadDiscordConfig } from './config.ts';
import { loadCommands } from './loader.ts';
import { createLogger } from './logger.ts';

const log = createLogger('register');

async function main(): Promise<void> {
  const config = loadDiscordConfig();
  const commands = await loadCommands();
  const body = [...commands.values()].map((command) => command.data.toJSON());

  const rest = new REST({ version: '10' }).setToken(config.token);
  const route = config.guildId
    ? Routes.applicationGuildCommands(config.clientId, config.guildId)
    : Routes.applicationCommands(config.clientId);

  await rest.put(route, { body });
  const where = config.guildId ? `guild ${config.guildId}` : 'all servers (global)';
  log.info(`registered ${body.length} command(s) for ${where}: ${body.map((c) => '/' + c.name).join(', ')}`);
}

main().catch((err) => {
  log.error('could not register commands', err);
  process.exit(1);
});
