ARG SIMC_TAG=1215-2026-10-23-73a372b

FROM simulationcraftorg/simc:${SIMC_TAG} AS simc

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN npm ci
COPY tsconfig.base.json ./
COPY apps/web apps/web
RUN npm run build -w web

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN npm ci --omit=dev -w server

FROM node:24-alpine
ARG SIMC_TAG
ENV NODE_ENV=production SIMC_TAG=${SIMC_TAG}
RUN apk add --no-cache libcurl libstdc++
COPY --from=simc /app/SimulationCraft/simc /usr/local/bin/simc
WORKDIR /app
COPY --from=deps /app ./
COPY apps/server/src apps/server/src
COPY --from=build /app/apps/web/dist apps/web/dist
USER node
EXPOSE 3000
CMD ["node", "apps/server/src/main.ts"]
