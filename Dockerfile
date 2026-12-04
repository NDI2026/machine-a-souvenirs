# Image Heroku (heroku.yml). Même principe que infra/Dockerfile :
# on installe et on construit dans une étape "build", puis l'image finale
# ne reprend que /app, sans copier tout le contexte, et tourne sans root.

# ---- Build : dépendances (sans scripts d'installation) + front ----
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps
RUN npm ci --ignore-scripts && npm run build

# ---- Runtime ----
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app /app
USER node
CMD ["npm", "start"]
