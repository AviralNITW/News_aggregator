# The Daily Brief

A calm, personalized news reading desk built with Next.js App Router, TypeScript, GNews, MongoDB, and optional Gemini. The UI is responsive and includes topic discovery, infinite feed loading, article reading, bookmarks/history, three-point summaries, and article Q&A.

## Features

- Sticky Technology, Finance, Global, and Sports category navigation.
- Server-side GNews requests and normalization into a single article model.
- Infinite scroll with duplicate removal, bounded pagination, loading, empty, and error states.
- Reading modal with publisher link, reading-history action, and bookmark action.
- MongoDB persistence scoped to a signed anonymous browser session.
- Three-bullet summary, article Q&A, and conversational topic discovery. Gemini is optional; deterministic local fallbacks run when the key is absent.
- Clearly labeled sample stories when no GNews API key is configured.
- Input validation, same-origin checks on mutations, HttpOnly/SameSite session cookies, CSP nonce, security headers, server-only secrets, request-size bounds, and rate limits.

## Requirements

- Node.js 20.9 or newer.
- MongoDB for persistent bookmarks/history.
- Optional GNews key for live articles.
- Optional Gemini API key for model-backed summary, Q&A, and topic matching.

## Run locally

1. Install dependencies: `npm install`.
2. Copy `.env.example` to `.env.local`.
3. Set `SESSION_SECRET` to a random value of at least 32 characters for stable local sessions.
4. Set `MONGODB_URI` if you want bookmark/history persistence.
5. Set `GNEWS_API_KEY` for live headlines. Without it, the app shows sample stories.
6. Set `GEMINI_API_KEY` to enable Gemini. Store it only in `.env.local` or the deployment's server environment; never commit or paste a real key into source files.
7. Start the app: `npm run dev`, then visit `http://localhost:3000`.

The optional Gemini integration uses Google's Interactions API through a server-side REST call. Set `GEMINI_MODEL` if your key does not have access to the default model. If the key is omitted, summaries and assistant responses use deterministic local behavior.

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `SESSION_SECRET` | Production | HMAC key for signed anonymous session cookies; at least 32 characters |
| `MONGODB_URI` | For saved data | MongoDB connection string; never sent to the browser |
| `MONGODB_DB` | No | Database name; defaults to `news_aggregator` |
| `GNEWS_API_KEY` | For live news | GNews API key; sent in the server-side `X-Api-Key` header |
| `GNEWS_COUNTRY` | No | Two-letter country code; defaults to `in` |
| `GNEWS_LANGUAGE` | No | Two-letter language code; defaults to `en` |
| `GEMINI_API_KEY` | For Gemini | Gemini key used only by server-side requests |
| `GEMINI_MODEL` | No | Model name; defaults to `gemini-4-hydrogen` |

See [`.env.example`](.env.example) for safe placeholders.

## API overview

- `GET /api/articles?category=tech&page=1`
- `POST /api/articles/summary`
- `POST /api/articles/question`
- `POST /api/discover`
- `POST /api/session`
- `GET|POST|DELETE /api/me/bookmarks`
- `GET|POST /api/me/history`

All write requests require a same-origin `Origin` and a valid signed session. Bookmark/history operations are filtered by the server-derived session ID. User-provided article payloads are validated before storage.

## Data and identity limitations

The signed cookie isolates reading state by browser session, but this is **not account authentication**: clearing cookies loses access to that browser's identity, and there is no sign-in or cross-device sync. Do not use this demo session as a substitute for real authentication in a public production service.

GNews availability and article text depend on the plan. The UI links to the publisher when the API provides no usable text; it does not scrape publisher websites. MongoDB is required for persistent saved items; without it those controls show a clear configuration error. In-memory rate limiting is suitable for a single demo process; production multi-instance deployments need a shared rate-limit store.

## Documentation

- [PRD](docs/PRD.md)
- [Design and architecture](docs/DESIGN.md)
- [Security notes](docs/SECURITY.md)
- [Project memory and decisions](docs/MEMORY.md)

## Build

Run `npm run build` for a production build and `npm start` to serve it. No automated test suite is included yet.
