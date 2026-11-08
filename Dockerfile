FROM oven/bun:1-alpine

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

COPY tsconfig.json ./
COPY src ./src

ENV NODE_ENV=production \
    STATE_FILE=/data/state.json

RUN mkdir -p /data && chown bun:bun /data
VOLUME /data
USER bun

CMD ["bun", "run", "src/index.ts"]
