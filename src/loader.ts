import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createLogger } from './logger.ts';
import type { Command } from './types.ts';

const log = createLogger('loader');
const COMMANDS_DIR = join(import.meta.dir, 'commands');

function isCommand(value: unknown): value is Command {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<Command>;
  return typeof candidate.execute === 'function' && typeof candidate.data?.toJSON === 'function' && typeof candidate.data?.name === 'string';
}

/** Imports every module in src/commands that default-exports a command. */
export async function loadCommands(dir = COMMANDS_DIR): Promise<Map<string, Command>> {
  const commands = new Map<string, Command>();
  const files = (await readdir(dir)).filter((file) => /\.(ts|js)$/.test(file) && !file.endsWith('.d.ts') && !file.startsWith('_'));

  for (const file of files.sort()) {
    const mod = (await import(join(dir, file))) as { default?: unknown };
    if (!isCommand(mod.default)) {
      log.warn(`skipping ${file}: it does not export a command (data + execute)`);
      continue;
    }
    commands.set(mod.default.data.name, mod.default);
  }
  return commands;
}
