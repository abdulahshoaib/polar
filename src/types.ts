import type { CloudflareClient } from './cloudflare/client.ts';
import type { ChatInputCommandInteraction, RESTPostAPIChatInputApplicationCommandsJSONBody } from 'discord.js';

/** Shared state handed to every command handler. */
export interface AppContext {
  startedAt: Date;
  cloudflare: CloudflareClient;
}

export interface Command {
  data: { name: string; toJSON(): RESTPostAPIChatInputApplicationCommandsJSONBody };
  execute(interaction: ChatInputCommandInteraction, ctx: AppContext): Promise<void>;
}
