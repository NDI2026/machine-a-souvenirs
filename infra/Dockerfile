# Image du VPS (infra/docker-compose.yml, contexte = racine du dépôt).
# Comme le Dockerfile racine : contexte filtré par liste blanche (.dockerignore)
# et COPY explicites, jamais de « COPY . . ».

# ---- Build : installe tout et construit le front ----
FROM node:24-alpine AS build
WORKDIR /app

# 1. Manifestes seuls : la couche npm ci reste en cache tant qu'ils ne changent pas
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/content/package.json packages/content/tsconfig.json packages/content/
COPY packages/core/package.json packages/core/tsconfig.json packages/core/
COPY apps/server/package.json apps/server/tsconfig.json apps/server/
COPY MCP/package.json MCP/tsconfig.json MCP/
COPY apps/web/package.json apps/web/tsconfig.json apps/web/index.html apps/web/salle.html apps/web/hub-lite.html apps/web/salle-lite.html apps/web/vite.config.ts apps/web/vite.lite.config.ts apps/web/
COPY scripts/eroom-manifest.mjs scripts/
RUN npm ci --ignore-scripts

# 2. Sources et contenu, dossier par dossier
COPY packages/content/src packages/content/src
COPY packages/content/data packages/content/data
COPY packages/core/src packages/core/src
COPY MCP/src MCP/src
COPY apps/server/src apps/server/src
COPY apps/web/src apps/web/src
COPY apps/web/public apps/web/public
RUN npm run build

# ---- Runtime ----
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=build /app /app
USER node
EXPOSE 3000
CMD ["npm", "start"]
