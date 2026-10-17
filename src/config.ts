export class ConfigError extends Error {
  override name = 'ConfigError';
}

export interface DiscordConfig {
  token: string;
  clientId: string;
  guildId?: string;
}

export interface Config extends DiscordConfig {
  channelId: string;
  cloudflareToken: string;
  accountId: string;
  pollIntervalSeconds: number;
  /** Where poller state is kept between restarts; undefined keeps it in memory only. */
  stateFile?: string;
}

const DEFAULT_POLL_INTERVAL_SECONDS = 60;
const MIN_POLL_INTERVAL_SECONDS = 10;
const DEFAULT_STATE_FILE = '.polar-state.json';

function read(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

function need(name: string, missing: string[]): string {
  const value = read(name);
  if (value === undefined) {
    missing.push(name);
    return '';
  }
  return value;
}

function assertNoneMissing(missing: string[]): void {
  if (missing.length > 0) {
    throw new ConfigError(`Missing required environment variables: ${missing.join(', ')}. See .env.example.`);
  }
}

/** Only the settings needed to talk to Discord (used by the register script). */
export function loadDiscordConfig(): DiscordConfig {
  const missing: string[] = [];
  const token = need('DISCORD_TOKEN', missing);
  const clientId = need('DISCORD_CLIENT_ID', missing);
  assertNoneMissing(missing);
  return { token, clientId, guildId: read('DISCORD_GUILD_ID') };
}

export function loadConfig(): Config {
  const missing: string[] = [];
  const token = need('DISCORD_TOKEN', missing);
  const clientId = need('DISCORD_CLIENT_ID', missing);
  const channelId = need('DISCORD_CHANNEL_ID', missing);
  const cloudflareToken = need('CLOUDFLARE_API_TOKEN', missing);
  const accountId = need('CLOUDFLARE_ACCOUNT_ID', missing);
  assertNoneMissing(missing);

  const rawInterval = read('POLL_INTERVAL_SECONDS');
  const pollIntervalSeconds = rawInterval === undefined ? DEFAULT_POLL_INTERVAL_SECONDS : Number(rawInterval);
  if (!Number.isInteger(pollIntervalSeconds) || pollIntervalSeconds < MIN_POLL_INTERVAL_SECONDS) {
    throw new ConfigError(`POLL_INTERVAL_SECONDS must be a whole number of at least ${MIN_POLL_INTERVAL_SECONDS}, got "${rawInterval}".`);
  }

  return {
    token,
    clientId,
    guildId: read('DISCORD_GUILD_ID'),
    channelId,
    cloudflareToken,
    accountId,
    pollIntervalSeconds,
    stateFile: process.env.STATE_FILE === undefined ? DEFAULT_STATE_FILE : read('STATE_FILE'),
  };
}
