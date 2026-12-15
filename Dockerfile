FROM node:26-alpine AS base
RUN npm install -g pnpm
WORKDIR /app

# finalwisp, the Wisp server (x86_64 only). The site process runs one instance
# per region itself; see FINALWISP.md.
FROM node:26-alpine AS finalwisp
ARG FINALWISP_VERSION=v1.5.0
WORKDIR /tmp
RUN apk add --no-cache curl \
 && case "$(uname -m)" in x86_64) ;; *) echo "finalwisp supports x86_64 only (this build is $(uname -m)); see FINALWISP.md" >&2; exit 1 ;; esac \
 && curl -sLO "https://github.com/theogbob/finalwisp/releases/download/${FINALWISP_VERSION}/finalwisp-${FINALWISP_VERSION}-x86_64-linux.tar.gz" \
 && curl -sLO "https://github.com/theogbob/finalwisp/releases/download/${FINALWISP_VERSION}/SHA256SUMS" \
 && tar -xzf "finalwisp-${FINALWISP_VERSION}-x86_64-linux.tar.gz" \
 && sha256sum -c SHA256SUMS \
 && install -m 0755 "finalwisp-${FINALWISP_VERSION}-x86_64-linux/finalwisp" /usr/local/bin/finalwisp \
 && finalwisp --version

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --prod

FROM base AS build
# The site build (vite + obfuscation + font encoding) is memory hungry and can
# run for several minutes on small builders; give Node room and keep pnpm quiet.
ENV CI=true NODE_OPTIONS=--max-old-space-size=2048
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm exec vite build --configLoader native

# The Music page's server (x8rr/music, runs on Bun): its packages are installed here, Aurora starts it itself
FROM oven/bun:alpine AS music-deps
WORKDIR /music
COPY music-server/package.json music-server/bun.lock ./
RUN bun install --frozen-lockfile --production

FROM node:26-alpine
LABEL org.opencontainers.image.title="InvisiProxy LTS" \
      org.opencontainers.image.description="An effective, privacy-focused web proxy service" \
      org.opencontainers.image.version="8.4.2" \
      org.opencontainers.image.authors="InvisiProxy Team" \
      org.opencontainers.image.source="https://github.com/InvisiProxy/InvisiProxyLTS"
RUN apk add --no-cache tor python3 ffmpeg curl libstdc++ libgcc \
 && curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp \
 && chmod 755 /usr/local/bin/yt-dlp
WORKDIR /app
COPY --from=finalwisp /usr/local/bin/finalwisp /usr/local/bin/finalwisp
COPY --from=build /app/dist ./dist
COPY --from=build /app/views/dist ./views/dist
COPY --from=deps /app/node_modules ./node_modules
# Roblox's browser client (webblox), downloaded on your own computer before deploying:
#   node blox/fetch-webblox.mjs
# (Roblox's CDN refuses downloads from the build servers, so it is not fetched here.)
COPY --from=music-deps /usr/local/bin/bun /usr/local/bin/bun
COPY music-server ./music-server
COPY --from=music-deps /music/node_modules ./music-server/node_modules
# Where the music server finds songs (change with `fly secrets set YTM_BASE=...`)
ENV YTM_BASE=https://music.youtube.com
COPY vendor ./vendor
COPY blox ./blox
COPY config.json package.json ./
COPY private ./private
# Accounts + chat live in a SQLite file here. On Fly.io mount a volume at /data (see ACCOUNTS.md).
ENV AURORA_DATA_DIR=/data
RUN mkdir -p /data/uploads
EXPOSE 8080 9050 9051
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -q -O /dev/null "http://127.0.0.1:${PORT:-8080}/" || exit 1
# Start Tor in the background (it may take a while to bootstrap), then the server
CMD ["sh", "-c", "tor & exec node dist/server.js"]
