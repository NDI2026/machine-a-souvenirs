# Image Heroku (heroku.yml). Même principe que infra/Dockerfile :
# on installe et on construit dans une étape "build", puis l'image finale
# ne reprend que /app, sans copier tout le contexte, et tourne sans root.
# Le contexte est filtré par une liste blanche (.dockerignore) et chaque COPY
# nomme explicitement ce qu'il prend : aucun fichier sensible ne peut entrer.

# ---- Build : dépendances (sans scripts d'installation) + front ----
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
ENV NODE_ENV=production
COPY --from=build /app /app
USER node
CMD ["npm", "start"]
