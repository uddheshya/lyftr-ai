<div align="center">

# Lyftr AI

### A calm, full-stack AI chat prototype with resilient model access.

![CI](https://github.com/uddheshya/lyftr-ai/actions/workflows/ci.yml/badge.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-8b7cf6)

</div>

Lyftr is an independently built portfolio prototype. It pairs a minimal React chat experience with a typed Node API, OpenAI-compatible model-key failover, short-lived Redis response caching, and an honest demo mode when no provider key is configured.

## What it demonstrates

- **End-to-end product work:** responsive React/TypeScript chat UI, Fastify API, validation, health checks, error handling, tests, and container setup.
- **Resilient model calls:** configure multiple API keys in order; a throttled, invalid, or unhealthy key is cooled down and the next available key is tried. Secrets never go to the browser or logs.
- **Caching with fallback:** normalized prompt hashes are cached in Redis for a short TTL. If Redis is unavailable, the API continues without cache. Local development uses in-memory caching.
- **Honest demo mode:** with no keys, the UI labels its response as a demo and does not claim a live model generated it.
- **Accessible details:** keyboard submit, responsive navigation, copy answer, visible states, and reduced-motion support.

## Run locally

Requirements: Node.js 22+ and pnpm 11.

```bash
cp .env.example .env
pnpm install
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173). The API runs on port `3001`. Leave `OPENAI_API_KEYS` empty to use demo mode; for live model calls, set one or more comma-separated keys in `.env` and restart the API.

```dotenv
OPENAI_API_KEYS=key-one,key-two
LLM_BASE_URL=https://api.openai.com/v1/chat/completions
LLM_MODEL=gpt-4o-mini
REDIS_URL=redis://localhost:6379
CACHE_TTL_SECONDS=300
```

`pnpm dev` uses in-memory caching by default unless `REDIS_URL` is set. For a Redis-backed local run, start Redis separately or use Docker Compose.

## Run with Docker

```bash
docker compose up --build
```

Open [http://localhost:8080](http://localhost:8080). To enable live model calls, set `OPENAI_API_KEYS` in a local `.env` file first. Redis is available only on the internal Compose network; it is not published on the host.

## API

### `GET /healthz`

```json
{ "status": "ok" }
```

### `POST /api/chat`

Request:

```json
{ "message": "Explain caching in simple terms" }
```

Live response:

```json
{ "answer": "...", "attempts": 1, "mode": "live", "cached": false }
```

The endpoint accepts 1–4,000 characters and returns a generic `503` message when the provider cannot answer. The API never sends provider keys to the client. `attempts` reports attempted keys, not hidden provider details.

## Quality checks

```bash
pnpm typecheck
pnpm test
pnpm build
```

GitHub Actions runs the same checks on pushes to `main` and pull requests.

## Project structure

```text
apps/
  api/   Fastify API, provider failover, Redis/in-memory cache, tests
  web/   Vite + React chat interface
Dockerfile.api
Dockerfile.web
docker-compose.yml
```

## Prototype boundaries

This repository is a learning/portfolio prototype; it is not a deployed Lyftr product. It has no authentication, persistent conversation history, or production rate limiting. A live provider key may incur provider charges. Keep secrets in environment variables, never commit `.env`, and use a dedicated key with a low spend limit.

## License

MIT
