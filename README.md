# polar

![polar-bear](polar.jpeg)

Polar is a Discord bot that keeps an eye on your Cloudflare account and posts an update to a channel whenever something is deployed. It watches both **Cloudflare Pages** and **Cloudflare Workers**, and it is written in TypeScript on [Bun](https://bun.sh) with [discord.js](https://discord.js.org) v14.

## Features

- Posts a colour-coded embed for every new Pages deployment and for each status change (queued, building, deployed, failed, canceled), with branch, commit, URL and build duration.
- Posts an embed for every new Workers deployment with the version id, source, author and time.
- Remembers what it has already announced in a small JSON file, so a restart does not repeat old updates.
- Slash commands: `/deployments [project]`, `/status` and `/ping`.
- Retries Cloudflare requests on rate limits and server errors, and keeps running when a single request fails.

## Setup

### 1. Discord

1. Create an application in the [Discord developer portal](https://discord.com/developers/applications) and add a bot to it.
2. Copy the bot token (`DISCORD_TOKEN`) and the application id (`DISCORD_CLIENT_ID`).
3. Invite the bot with the `bot` and `applications.commands` scopes. It needs *View Channel*, *Send Messages* and *Embed Links* in the channel that will receive updates.
4. Enable developer mode in Discord, then copy the channel id (`DISCORD_CHANNEL_ID`) and, optionally, the server id (`DISCORD_GUILD_ID`).

### 2. Cloudflare

Create an API token at *My Profile → API Tokens → Create Token → Create Custom Token* with:

- Account → Cloudflare Pages → **Read**
- Account → Workers Scripts → **Read**

Your account id is shown in the dashboard sidebar of any zone or in the URL after `dash.cloudflare.com/`.

### 3. Configure and run

```sh
bun install
cp .env.example .env   # then fill in the values
bun run register       # register the slash commands
bun run start
```

Bun loads `.env` automatically. Set `DISCORD_GUILD_ID` to register the commands for one server instantly; leave it empty to register them globally (global commands can take a while to appear).

### Docker

```sh
docker build -t polar .
docker run -d --name polar --restart unless-stopped \
  --env-file .env \
  -v polar-data:/data \
  polar
```

The image keeps its state in `/data/state.json`, so mount a volume there. Run `bun run register` once from your machine (or `docker run --rm --env-file .env polar bun run src/register.ts`) before the first start.

### As a systemd service

```ini
# /etc/systemd/system/polar.service
[Unit]
Description=Polar Discord bot
After=network-online.target
Wants=network-online.target

[Service]
WorkingDirectory=/opt/polar
EnvironmentFile=/opt/polar/.env
ExecStart=/usr/local/bin/bun run src/index.ts
Restart=on-failure
RestartSec=5
User=polar

[Install]
WantedBy=multi-user.target
```

Then `systemctl enable --now polar`.

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `DISCORD_TOKEN` | yes | Bot token. |
| `DISCORD_CLIENT_ID` | yes | Discord application id. |
| `DISCORD_GUILD_ID` | no | Register slash commands for this server only. |
| `DISCORD_CHANNEL_ID` | yes | Channel that receives deployment updates. |
| `CLOUDFLARE_API_TOKEN` | yes | Token with Pages:Read and Workers Scripts:Read. |
| `CLOUDFLARE_ACCOUNT_ID` | yes | Cloudflare account id. |
| `POLL_INTERVAL_SECONDS` | no | How often to check Cloudflare. Default 60, minimum 10. |
| `STATE_FILE` | no | Where announced deployments are stored. Default `.polar-state.json`; set it empty to keep state in memory only. |
| `LOG_LEVEL` | no | `debug`, `info`, `warn` or `error`. Default `info`. |

## Commands

| Command | What it does |
| --- | --- |
| `/deployments [project]` | Latest deployments across Pages and Workers, or the last few for one project or Worker. |
| `/status` | Uptime, gateway ping, last poll, errors, and the projects and Workers being watched. |
| `/ping` | Checks that the bot is responding. |

New commands are modules in `src/commands` that default-export `{ data, execute }`. Run `bun run register` again after adding or changing one.

## How it works

Every poll the bot lists your Pages projects and Worker scripts, fetches the latest deployments of each and compares them with what it has already announced. Deployments that existed before the bot first started are recorded silently, so only new activity is posted. Cloudflare has no push API for deployments, which is why Polar polls. Each poll makes one request per project or Worker (four at a time), so keep the interval reasonable on large accounts.

## Troubleshooting

- **Slash commands do not show up:** run `bun run register` again. Global commands can take up to an hour; set `DISCORD_GUILD_ID` for instant updates in one server.
- **Nothing is posted:** check `/status` for the last error. The bot needs permission to view the channel, send messages and embed links, and the channel id must be correct.
- **`Cloudflare API 403` in the log:** the token is missing a permission. It needs Pages:Read and Workers Scripts:Read for the right account.
- **Old deployments were not announced:** this is intended. Only deployments created after the bot first started are posted; delete the state file to start fresh.
- **Debugging:** set `LOG_LEVEL=debug` for more detail.

## Development

```sh
bun run typecheck
bun run lint
```
