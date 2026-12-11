# wow-sim

Self-hosted WoW simulator on [SimulationCraft](https://github.com/simulationcraft/simc).
Fastify server (also runs `simc`) + React web app + MongoDB.

## Run locally

```sh
docker compose up --build
```

Open http://localhost:3000. The footer shows the SimC and game version.
Health check: `curl localhost:3000/api/health`.

## Develop the web app

With the stack running, start Vite with hot reload (proxies `/api` to port 3000):

```sh
npm install
npm run dev -w web
```

## Production (behind nginx-proxy + Let's Encrypt)

Create `.env` next to the compose files:

```sh
DOMAIN=sim.example.com
PROXY_NETWORK=nginx-proxy   # docker network ls
```

```sh
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

## Environment

| Var                      | Default                 | Used by                                         |
| ------------------------ | ----------------------- | ----------------------------------------------- |
| `SIMC_REF`               | see `Dockerfile`        | Build: SimC commit to compile (branch midnight) |
| `DOMAIN`                 | none (required in prod) | nginx-proxy host + certificate                  |
| `PROXY_NETWORK`          | `nginx-proxy`           | Docker network of the host's nginx-proxy        |
| `BLIZZARD_CLIENT_ID`     | none                    | Droptimizer: Blizzard Game Data API             |
| `BLIZZARD_CLIENT_SECRET` | none                    | Droptimizer: Blizzard Game Data API             |
| `BLIZZARD_REGION`        | `us`                    | API host: `us`, `eu`, `kr` or `tw`              |
| `RESULTS_TTL_DAYS`       | `30`                    | Finished sims and reports older than this go    |
| `ACCESS_TOKEN`           | none (open)             | Guild token, also enables Advanced mode         |

Blizzard keys: create a client at develop.battle.net (API Access). The app
uses the client credentials flow, so the redirect URL is never called; any
URL of your site will do.

Update SimC: set `SIMC_REF` in `.env` to a newer commit from
github.com/simulationcraft/simc (branch `midnight`), then rebuild with
`docker compose up -d --build`. Compiling takes about 10 minutes.
