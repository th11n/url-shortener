<div align="center">

<img src="docs/landing.png" alt="Landing page with Snip the mascot peeking over the link input" width="100%" />

<h1>URL Shortener</h1>

<p>
  <b>Long links, made tiny.</b><br/>
  A friendly link shortener with live click analytics and a mascot named Snip who walks you through it.
</p>

<p>
  <a href="https://shortener.dominikkrakowiak.com"><b>Live demo</b></a> ·
  <a href="#getting-started">Run locally</a> ·
  <a href="#architecture">Architecture</a>
</p>

<p>
  <img alt="Bun" src="https://img.shields.io/badge/Bun-000?logo=bun&logoColor=fff" />
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js_16-000?logo=nextdotjs&logoColor=fff" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=fff" />
  <img alt="Hono" src="https://img.shields.io/badge/Hono-E36002?logo=hono&logoColor=fff" />
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=fff" />
  <img alt="Redis" src="https://img.shields.io/badge/Redis-DC382D?logo=redis&logoColor=fff" />
  <img alt="RabbitMQ" src="https://img.shields.io/badge/RabbitMQ-FF6600?logo=rabbitmq&logoColor=fff" />
  <img alt="Turborepo" src="https://img.shields.io/badge/Turborepo-EF4444?logo=turborepo&logoColor=fff" />
</p>

</div>

---

## Features

- **Shorten without signing up.** Paste a link, press Shorten, copy. The `https://` is optional.
- **Snip, the mascot.** An animated character peeks over the input, reacts to what you type, tells you how many characters you saved and covers its eyes when you type a password.
- **Custom endings** like `/launch` or `/summer-sale`, for signed-in users. Slugs are validated, reserved words are blocked and uniqueness is enforced by the database.
- **Claim links made before signing up.** An anonymous link comes with a one-time claim token stored only on that device. Sign up within 7 days and it moves into your account. Only a SHA-256 hash of the token is stored, so nobody else can claim your link.
- **Live click analytics.** Clicks, countries, devices and browsers per link, updated in real time via Postgres `LISTEN/NOTIFY`.
- **Dashboard** with search, quick create, auto-copy and realtime updates across tabs.
- **Event-driven tracking.** Redirects stay fast: clicks are published to RabbitMQ and stored by a separate worker.

<div align="center">
  <img src="docs/login.png" alt="Sign-up screen with Snip reacting to the form" width="100%" />
</div>

## Architecture

```mermaid
flowchart LR
    U([Browser]) --> W[web<br/>Next.js · :3001]
    W -- oRPC --> S[server<br/>Hono + oRPC · :3000]
    W -- track click --> A[analytics<br/>Hono · :3002]
    S --> PG[(Postgres)]
    S --> R[(Redis)]
    A -- publish --> MQ{{RabbitMQ}}
    MQ -- consume --> WK[worker]
    WK --> PG
    PG -. pg_notify .-> S
    PG -. pg_notify .-> A
```

| App | What it does |
| --- | --- |
| `apps/web` | Next.js 16 frontend: landing, auth, dashboard, stats and the redirect page |
| `apps/server` | Hono API with oRPC procedures (links, claiming) and Better Auth under `/rpc/v1` |
| `apps/analytics` | Click tracking endpoint (`POST /track/:slug`) and stats/summary API |
| `apps/worker` | RabbitMQ consumer that stores clicks and daily rollups, then notifies listeners |

| Package | What's inside |
| --- | --- |
| `packages/api` | oRPC routers and procedures shared by server and web |
| `packages/auth` | Better Auth config |
| `packages/db` | Drizzle schema, client and migrations |
| `packages/env` | Typed, validated env vars |
| `packages/ui` | shadcn-based components and the design tokens |
| `packages/config` | Shared TypeScript config |

## Tech stack

**Frontend:** Next.js 16 (App Router, React Compiler), Tailwind CSS v4, Framer Motion, TanStack Query, Recharts, Sonner<br/>
**Backend:** Bun, Hono, oRPC, Better Auth, Zod<br/>
**Data:** PostgreSQL + Drizzle ORM, Redis cache, RabbitMQ<br/>
**Tooling:** Turborepo, Biome, Docker, GitHub Actions → GHCR

## Getting started

### Prerequisites

- [Bun](https://bun.sh) 1.3+
- Docker, for Postgres, Redis and RabbitMQ

### 1. Install

```bash
git clone https://github.com/th11n/url-shortener.git
cd url-shortener
bun install
```

### 2. Start the infrastructure

```bash
bun db:start
```

### 3. Configure env files

```bash
cp apps/web/.env.example apps/web/.env
cp apps/server/.env.example apps/server/.env
cp apps/analytics/.env.example apps/analytics/.env
```

Set `BETTER_AUTH_SECRET` in `server` and `analytics` to the same random string of at least 32 characters, for example from `openssl rand -base64 32`.

### 4. Push the schema and run

```bash
bun db:push
bun dev
```

| Service | URL |
| --- | --- |
| Web | http://localhost:3001 |
| API | http://localhost:3000 |
| Analytics | http://localhost:3002 |

## Scripts

| Command | Description |
| --- | --- |
| `bun dev` | Run every app in watch mode |
| `bun build` | Build all apps |
| `bun check-types` | Type-check the whole monorepo |
| `bun check` | Lint and format with Biome |
| `bun db:push` | Push the Drizzle schema to the database |
| `bun db:generate` / `bun db:migrate` | Generate and run migrations |
| `bun db:studio` | Open Drizzle Studio |
| `bun db:stop` / `bun db:down` | Stop or remove the local infrastructure |

## Deployment

On every push to `master`, GitHub Actions builds four images (web, server, analytics, worker) and pushes them to GHCR as `ghcr.io/<owner>/<repo>-<app>`, tagged `latest`, with the branch name and with the commit SHA. See [`.github/workflows/docker-image.yml`](.github/workflows/docker-image.yml).

The root [`docker-compose.yml`](docker-compose.yml) pulls those images and runs the whole stack with Postgres, Redis and RabbitMQ:

```bash
docker compose pull
docker compose up -d
```

Override `GHCR_OWNER`, `GHCR_REPO` and `IMAGE_TAG` to deploy from your own fork, and change the secrets and domains in the compose file before going live.

---

<div align="center">
  Made with ♥ by <a href="https://dominikkrakowiak.com">Dominik Krakowiak</a>
</div>
