FROM oven/bun:1
# yt-dlp (needs python3) and ffmpeg: the server uses them to fetch and convert audio
RUN apt-get update && apt-get install -y --no-install-recommends python3 ffmpeg curl ca-certificates \
 && curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp \
 && chmod +x /usr/local/bin/yt-dlp && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production
COPY . .
ENV MUSIC_PORT=2010
EXPOSE 2010
CMD ["bun", "run", "index.ts"]
