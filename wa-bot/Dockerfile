# Build context = poora repo (root). Dockerfile path = wa-bot/Dockerfile
FROM node:20-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY wa-bot/package.json ./wa-bot/package.json
RUN cd wa-bot && npm install --omit=dev
COPY lib ./lib
COPY wa-bot ./wa-bot
ENV AUTH_DIR=/data/auth
VOLUME /data
WORKDIR /app/wa-bot
CMD ["node", "server.js"]
