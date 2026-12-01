FROM node:22-alpine
WORKDIR /app
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 CI=true
RUN apk add --no-cache tor bash python3 make g++ gcompat
RUN npm install -g pnpm
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN node run-command.mjs build
EXPOSE 8080
RUN chmod +x serve.sh
CMD ["./serve.sh"]
