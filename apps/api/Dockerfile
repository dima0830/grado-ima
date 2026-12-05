# Se construye desde la raíz del monorepo:
#   docker build -f apps/api/Dockerfile -t grado-ima-api .
FROM node:24-slim AS base
RUN npm install -g pnpm@12.18.0
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/

FROM base AS build
RUN pnpm install --frozen-lockfile --filter api
COPY apps/api apps/api
RUN pnpm --filter api build

FROM base AS runtime
ENV NODE_ENV=production
RUN pnpm install --frozen-lockfile --prod --filter api && pnpm store prune
COPY --from=build /repo/apps/api/dist apps/api/dist

# fotos y base de datos SQLite: montar aquí un volumen para que sobrevivan a cada despliegue
ENV STORAGE_DIR=/data PORT=3000
RUN mkdir -p /data && chown node:node /data
VOLUME ["/data"]

USER node
WORKDIR /repo/apps/api
EXPOSE 3000
CMD ["node", "dist/index.js"]
