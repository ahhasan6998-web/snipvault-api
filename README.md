# SnipVault

A full-stack code-snippet manager: create, search, tag, edit and delete snippets through a clean REST API (Cloudflare Workers + Hono + D1/SQLite) and a small dependency-free web UI with syntax highlighting. Built to demonstrate REST design, SQL, input validation, error handling, testing and CI.

Live demo: <LIVE_URL>

## Features

- Full CRUD on snippets with tags (many-to-many), search across title / description / code
- Filter by language and tag; keyset (cursor) pagination
- `GET /api/tags` with usage counts, `GET /api/stats` with per-language counts
- Zod validation on every input and one consistent JSON error shape
- OpenAPI 3 document at `/api/openapi.json`
- Responsive vanilla JS UI: light/dark, copy to clipboard, confirm-before-delete, highlight.js 11.9.0, friendly empty/error states
- Tests run against a real local D1 database (Vitest + Cloudflare Workers Vitest plugin); GitHub Actions CI

## Architecture

```mermaid
flowchart LR
  B[Browser UI<br/>public/] -->|static assets| W
  B -->|fetch /api/*| W[Worker: Hono routes<br/>src/app.ts]
  W --> S[Service<br/>src/service.ts]
  S --> R[Repository<br/>src/repository.ts<br/>all SQL]
  R --> D[(Cloudflare D1<br/>SQLite)]
  W -.validates.-> Z[Zod schemas<br/>src/schemas.ts]
```

| Layer | File | Responsibility |
| --- | --- | --- |
| Routes | `src/app.ts` | HTTP, validation, error handler |
| Service | `src/service.ts` | cursors, not-found rules |
| Repository | `src/repository.ts` | every SQL statement (`prepare().bind()`) |
| Schemas / errors | `src/schemas.ts`, `src/errors.ts` | Zod schemas, `AppError` |

## Data model

```
snippets(id TEXT PK uuid, title, language, code, description, created_at, updated_at)
tags(id INTEGER PK, name TEXT UNIQUE)
snippet_tags(snippet_id -> snippets.id ON DELETE CASCADE, tag_id -> tags.id ON DELETE CASCADE, PK(snippet_id, tag_id))
indexes: snippets(language), snippets(created_at DESC, id DESC), snippet_tags(tag_id)
```

## API reference

Base URL: `http://localhost:8787` locally, or the live URL above. Snippet JSON:
`{ id, title, language, code, description, tags[], createdAt, updatedAt }`. Languages and tags are normalized to lowercase.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/snippets?q=&language=&tag=&limit=&cursor=` | Search/list, `limit` 1-50 (default 20), returns `{ items, nextCursor }` |
| POST | `/api/snippets` | Create (201) |
| GET | `/api/snippets/:id` | Fetch one |
| PATCH | `/api/snippets/:id` | Partial update; `tags`, if present, replaces the tag set |
| DELETE | `/api/snippets/:id` | Delete (204) |
| GET | `/api/tags` | `{ items: [{ name, count }] }` |
| GET | `/api/stats` | `{ items: [{ language, count }] }` |
| GET | `/api/health` | Liveness check |
| GET | `/api/openapi.json` | OpenAPI 3 document |

Reads are public. `POST`, `PATCH` and `DELETE` need `-H "Authorization: Bearer $ADMIN_TOKEN"` and return 401 without it; if the `ADMIN_TOKEN` secret is unset the API is read-only.

```bash
# create
curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" $BASE/api/snippets -H 'Content-Type: application/json' -d '{
  "title": "Reverse a string", "language": "python",
  "code": "s[::-1]", "description": "Slice trick", "tags": ["strings", "idioms"]
}'

# search + filter, then follow the cursor
curl "$BASE/api/snippets?q=reverse&language=python&limit=5"
curl "$BASE/api/snippets?limit=5&cursor=<nextCursor>"

# get / update / delete
curl $BASE/api/snippets/<id>
curl -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" $BASE/api/snippets/<id> -H 'Content-Type: application/json' -d '{"title":"Reverse string"}'
curl -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" $BASE/api/snippets/<id>

curl $BASE/api/tags
curl $BASE/api/stats
```

Errors always look like this:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Request validation failed",
             "details": [{ "path": "title", "message": "Title is required" }] } }
```

| Status | Codes |
| --- | --- |
| 400 | `VALIDATION_ERROR`, `INVALID_JSON`, `INVALID_CURSOR` |
| 404 | `NOT_FOUND` (missing snippet or unknown API route) |
| 500 | `INTERNAL_ERROR` (global handler; details are logged, never returned) |

## Design decisions

- **Parameterized SQL only.** Every value goes through `prepare().bind()`. Dynamic parts of a query (optional `WHERE` clauses, `IN (?,?,...)` placeholders, updated column names) come from fixed, code-defined fragments, never from user input. `LIKE` wildcards in search text are escaped.
- **Keyset pagination.** Ordering is `(created_at DESC, id DESC)`; the cursor is an opaque base64url of the last row's key. Unlike `OFFSET`, pages stay stable while rows are inserted and cost the same on page 1 and page 1000. The API fetches `limit + 1` rows to know whether a next page exists.
- **Validation at the edge.** Zod schemas parse and normalize (trim, lowercase, de-duplicate tags) before anything reaches the service layer; failures become a 400 with per-field details.
- **One error shape.** An `AppError` class plus Hono's `onError` / `notFound` guarantee every failure is `{ error: { code, message, details? } }`.
- **Atomic writes.** Snippet and tag changes run in a single `db.batch()` (one transaction in D1). Tag usage counts use an inner join, so unused tags never show up.
- **Layering.** Routes know HTTP, the service knows rules, and the repository is the only file that knows SQL.

## Local setup

```bash
npm install
echo 'ADMIN_TOKEN=dev-token' > .dev.vars   # password for writes
npm run db:migrate:local   # creates the local D1 and applies schema + seed data
npm run dev                # http://localhost:8787
```

## Testing

```bash
npm run typecheck
npm test
```

Tests use `@cloudflare/vitest-plugin` (the renamed `@cloudflare/vitest-pool-workers`), which runs them inside the Workers runtime against a real local D1. The setup file applies everything in `migrations/` first. Covered: CRUD flow, validation 400s, 404s, SQL-metacharacter safety, search/filter, tags, stats, pagination.

## Deploy

```bash
npx wrangler login
npx wrangler d1 create snipvault-db        # copy the printed database_id into wrangler.jsonc
npm run db:migrate:remote
npm run deploy
npx wrangler secret put ADMIN_TOKEN        # password for writes
```

## Tech stack

TypeScript (strict), Cloudflare Workers, Hono, Cloudflare D1, Zod, Workers static assets, Vitest, GitHub Actions, highlight.js 11.9.0.

## License

MIT
