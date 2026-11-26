FROM node:22-alpine AS builder
WORKDIR /app
RUN apk add --no-cache openssl libc6-compat
COPY package*.json ./
COPY prisma ./prisma
RUN npm install --no-audit --no-fund
COPY . .
RUN ./node_modules/.bin/prisma generate && npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache openssl libc6-compat \
    && addgroup -S dms && adduser -S dms -G dms
COPY --from=builder --chown=dms:dms /app/package*.json ./
COPY --from=builder --chown=dms:dms /app/node_modules ./node_modules
COPY --from=builder --chown=dms:dms /app/dist ./dist
COPY --from=builder --chown=dms:dms /app/prisma ./prisma
USER dms
EXPOSE 3000
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && node dist/src/main.js"]
