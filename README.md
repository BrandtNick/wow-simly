# Simly

A self-hosted World of Warcraft simulator for you and your guild, built on
[SimulationCraft](https://github.com/simulationcraft/simc). Paste your `/simc`
export or import a character from the armory, pick a sim, and get a full
breakdown of your DPS.

![Top Gear results](docs/screenshots/results.png)

## Features

- **Top Gear**: tries your equipped, bag and vault items, weapons included,
  with gems and enchants. Each item can also be tried upgraded, with an extra
  socket, or turned into tier through the Catalyst. Above 1,000 combinations,
  **Smart Top Gear** checks each change on its own first, then sims the best
  ones together.
- **Quick Sim**, **Droptimizer** (every drop from a raid or dungeon at the
  chosen difficulty), **Stat Weights** (with a Pawn string) and **Advanced**
  (your own SimC input, checked against a denylist).
- **Results**: DPS over time, damage breakdown with pets, buffs and procs,
  resources, a character sheet, stats in combat, the opener with spell icons,
  and the full SimC report. Share any result as an image.
- **History and compare**: every sim from your browser, and any two side by
  side.
- **Live progress**: queue position, time left, cancel, and a notification
  when a background tab finishes.
- **Wowhead tooltips** on every item and spell, with in-game quality frames.
- **Two themes**: Fel (green) and Void (blue).

## Screenshots

| | |
| --- | --- |
| ![New sim](docs/screenshots/setup.png) **New sim**: paste or import, pick a sim | ![Running](docs/screenshots/running.png) **Running**: progress and what is being simmed |
| ![Top Gear](docs/screenshots/top-gear.png) **Top Gear**: each set as icons, every swap spelled out | ![Character](docs/screenshots/character.png) **Character sheet**: your gear around your character |
| ![Opener](docs/screenshots/opener.png) **Opener**: casts in order with the resource after each | |

## Run locally

```sh
docker compose up --build
```

Open http://localhost:3000. The first build compiles SimC from source, which
takes about 10 minutes. The footer and the light on the logo show the SimC and
game version. Health check: `curl localhost:3000/api/health`.

## Develop the web app

With the stack running, start Vite with hot reload (proxies `/api` to port 3000):

```sh
npm install
npm run dev -w client
```

Checks: `npm test` and `npm run typecheck`.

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
| `BLIZZARD_CLIENT_ID`     | none                    | Armory import and Droptimizer                   |
| `BLIZZARD_CLIENT_SECRET` | none                    | Armory import and Droptimizer                   |
| `BLIZZARD_REGION`        | `us`                    | API host: `us`, `eu`, `kr` or `tw`              |
| `RESULTS_TTL_DAYS`       | `30`                    | Finished sims and reports older than this go    |
| `ACCESS_TOKEN`           | none (open)             | Guild token, also enables Advanced mode         |

Blizzard keys: create a client at develop.battle.net (API Access). The app
uses the client credentials flow, so the redirect URL is never called; any
URL of your site will do.

Update SimC: set `SIMC_REF` in `.env` to a newer commit from
github.com/simulationcraft/simc (branch `midnight`), then rebuild with
`docker compose up -d --build`.

## Project layout

| Path              | What                                                              |
| ----------------- | ----------------------------------------------------------------- |
| `apps/server`     | Fastify API; runs `simc`, parses its JSON, keeps jobs in MongoDB  |
| `apps/client`     | React 19 app: TanStack Router and Query, Tailwind 4, Recharts     |
| `packages/shared` | Types, Zod schemas and the Top Gear math both sides use           |
| `Dockerfile`      | Builds SimC from source, then the server and the web app          |

## Credits

Simulation by [SimulationCraft](https://github.com/simulationcraft/simc).
Item and spell tooltips by [Wowhead](https://www.wowhead.com). Simly is not
affiliated with or endorsed by Blizzard Entertainment. World of Warcraft is a
trademark of Blizzard Entertainment, Inc.
