# syntax=docker/dockerfile:1

FROM node:26-alpine AS install
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN npm install --global "$(node -p 'require("./package.json").packageManager')"
COPY packages ./packages
COPY apps/api ./apps/api
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --prod --filter "@popcue/api..."

FROM node:26-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000
COPY --from=install /app ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --start-interval=2s \
    CMD wget --quiet --spider "http://127.0.0.1:${PORT}/api/health" || exit 1
CMD ["node", "apps/api/src/main.ts"]
