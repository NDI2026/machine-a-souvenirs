# Généré par setup-heroku-cicd.sh
FROM node:24-alpine
WORKDIR /app
COPY . .
RUN npm ci && npm run build
CMD npm start
