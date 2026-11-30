# Image de production (Render, ADR 0009) : le front construit et l'API dans
# une seule image. L'API sert le front (WEB_DIR) et /api, à la même adresse.
# Configuration donnée par l'hébergeur au démarrage (DATABASE_URL, PORT) :
# aucun secret dans l'image, ni .env (exclu par .dockerignore).
# La démo locale complète reste `docker compose up` (api/ et web/ séparés).
FROM node:24-trixie-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY web/package.json web/
# --ignore-scripts : le « prepare » de la racine lance husky, inutile ici
RUN npm ci --workspace=api --workspace=web --ignore-scripts
COPY api/tsconfig.json api/
COPY api/src api/src
COPY web web
RUN npm run build --workspace=api && npm run build --workspace=web

FROM node:24-trixie-slim
ENV NODE_ENV=production WEB_DIR=/app/web/dist PORT=3000
WORKDIR /app
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY web/package.json web/
RUN npm ci --workspace=api --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/api/dist api/dist
COPY --from=build /app/web/dist web/dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=60s --start-interval=2s \
  CMD node -e "fetch('http://localhost:'+process.env.PORT+'/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "api/dist/index.js"]
