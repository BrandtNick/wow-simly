# SimC commit to build (branch midnight). Docker Hub images stopped in Oct 2026,
# so simc is built from source, the same way as SimC's own Dockerfile.
ARG SIMC_REF=77b9685c99c9b3c6f433a383fc6e387577190d7d

# Built on the runtime's base image, so it links against the same libraries.
FROM node:24-alpine AS simc
ARG SIMC_REF
RUN apk add --no-cache clang-dev compiler-rt llvm g++ make git curl-dev
WORKDIR /simc
RUN git init -q && git fetch -q --depth 1 https://github.com/simulationcraft/simc.git ${SIMC_REF} && git checkout -q FETCH_HEAD
# Two passes: profile a sample sim, then rebuild with that profile (faster sims).
ARG MAKE_FLAGS="release CXX=clang++ LTO_THIN=1"
RUN make -C engine ${MAKE_FLAGS} LLVM_PGO_GENERATE=1 -j$(nproc) \
 && LLVM_PROFILE_FILE="code-%p.profraw" engine/simc profiles/CI.simc single_actor_batch=1 iterations=100 > /dev/null \
 && llvm-profdata merge -output=engine/code.profdata code-*.profraw \
 && make -C engine clean \
 && make -C engine ${MAKE_FLAGS} LLVM_PGO_USE=./code.profdata -j$(nproc)
# This season's gems, enchants, sockets and weapon types, from the same SimC data.
COPY apps/server/scripts/simc-catalog.ts /catalog/
RUN node /catalog/simc-catalog.ts engine/dbc/generated > /simc/catalog.json

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/
COPY apps/client/package.json apps/client/
COPY packages/shared/package.json packages/shared/
RUN npm ci
COPY tsconfig.base.json ./
COPY packages/shared/src packages/shared/src
COPY apps/client apps/client
RUN npm run build -w client

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/
COPY apps/client/package.json apps/client/
COPY packages/shared/package.json packages/shared/
RUN npm ci --omit=dev -w server

FROM node:24-alpine
ARG SIMC_REF
ENV NODE_ENV=production SIMC_REF=${SIMC_REF} REPORTS_DIR=/data/reports
RUN apk add --no-cache libcurl libstdc++ && mkdir -p /data/reports && chown node:node /data/reports
COPY --from=simc /simc/engine/simc /usr/local/bin/simc
COPY --from=simc /simc/catalog.json /app/data/catalog.json
WORKDIR /app
COPY --from=deps /app ./
COPY packages/shared/src packages/shared/src
COPY apps/server/src apps/server/src
COPY --from=build /app/apps/client/dist apps/client/dist
USER node
EXPOSE 3000
CMD ["node", "apps/server/src/main.ts"]
