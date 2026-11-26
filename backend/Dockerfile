FROM node:22-bookworm-slim AS builder
WORKDIR /app
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
COPY prisma ./prisma
RUN npm install --no-audit --no-fund
COPY . .
RUN ./node_modules/.bin/prisma generate && npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd -r dms && useradd -r -g dms -m dms
COPY --from=builder --chown=dms:dms /app/package*.json ./
COPY --from=builder --chown=dms:dms /app/node_modules ./node_modules
COPY --from=builder --chown=dms:dms /app/dist ./dist
COPY --from=builder --chown=dms:dms /app/prisma ./prisma
USER dms
EXPOSE 3000
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && node dist/src/main.js"]
