# Design and Architecture

**Status:** Describes the current MVP implementation. Production extensions are labeled.

## System outline

```text
Next.js browser UI
  └── same-origin API routes (validation, session checks, rate limits)
        ├── GNews REST adapter ── normalized articles
        ├── MongoDB driver ── per-session bookmark/history records
        └── Assistant service ── Gemini Interactions API or local deterministic fallbacks
```

The browser handles display and interaction. The server owns API credentials, provider requests, validation, category mapping, assistant prompts, and persistence. The current signed cookie provides anonymous browser isolation; it is not real account authentication.

## Stack and key modules

- **Next.js App Router + React + TypeScript:** UI and server API routes in one project.
- **GNews adapter (`lib/news.ts`):** sends API key in `X-Api-Key`, validates provider response shape, normalizes records, caps page size, and drops records without a valid HTTPS URL/title.
- **Article model (`lib/types.ts`):** stable client-facing fields independent of the provider schema.
- **Assistant service (`lib/assistant.ts`):** optional server-side Gemini call and deterministic local summary/Q&A/topic mapping when no key is set.
- **MongoDB (`lib/db.ts`):** one `reading_state` collection for bookmarks and latest history entries.
- **Session (`lib/session.ts`):** HMAC-signed random ID in an HttpOnly, SameSite=Strict cookie; Secure in production.
- **Validation/security (`lib/validation.ts`, `lib/security.ts`, `proxy.ts`):** Zod schemas, body-size caps, same-origin mutation checks, in-memory rate limits, CSP nonce, and security headers.

## Normalized article model

```json
{
  "id": "sha256-derived-id",
  "title": "Article headline",
  "description": "Short excerpt or null",
  "content": "Available text or null",
  "url": "https://publisher.example/story",
  "imageUrl": "https://publisher.example/image.jpg",
  "source": "Publisher",
  "category": "tech",
  "publishedAt": "2026-12-01T12:00:00.000Z"
}
```

Provider fields may be absent. Text and images are bounded; links and image URLs must use HTTPS. Article content can be only a short excerpt depending on provider plan, so the app links to the publisher when there is no usable text. No publisher scraping is performed.

## Current API routes

| Route | Behavior |
|---|---|
| `POST /api/session` | Creates or reuses signed anonymous session cookie; validates same origin |
| `GET /api/articles?category=tech&page=1` | Server fetch + normalization; returns items, `nextPage`, and `demo` flag |
| `POST /api/articles/summary` | Three bullets, or unavailable when article text is missing |
| `POST /api/articles/question` | Answers from provided article text only |
| `POST /api/discover` | Maps natural-language interest to one supported category; does not persist prompt/preferences |
| `GET /api/me/bookmarks` | Lists only current session's bookmarks |
| `POST /api/me/bookmarks` | Validates and saves current session's article reference |
| `DELETE /api/me/bookmarks?id=...` | Deletes only current session's matching bookmark |
| `GET /api/me/history` | Lists current session's most recently opened articles |
| `POST /api/me/history` | Upserts current session's latest read timestamp |

Mutating routes require an `Origin` whose host matches the request host. Responses do not reveal raw upstream errors or credentials. All routes are same-origin; no permissive CORS policy is configured.

## MongoDB shape

The `reading_state` collection stores documents like:

```json
{
  "userId": "signed-session-id",
  "kind": "bookmark",
  "articleId": "sha256-derived-id",
  "article": { "title": "Article headline", "url": "https://publisher.example/story" },
  "createdAt": "2026-12-01T12:05:00.000Z",
  "readAt": null
}
```

Indexes: unique `{ userId: 1, kind: 1, articleId: 1 }`; sort `{ userId: 1, kind: 1, createdAt: -1 }`. Reopening an article updates its latest history timestamp instead of storing unbounded duplicate events. Server derives `userId` from the verified cookie, not the request body.

## Error and edge-case behavior

- Missing GNews key: return explicitly labeled sample stories.
- GNews rejects malformed/unauthorized keys: return a setup-focused error without revealing the key.
- Provider timeout, rate limit, malformed JSON, or invalid article fields: show generic retryable error or drop malformed records.
- Missing article description/content/image/source/time: use safe fallbacks; do not fabricate full article text.
- Missing Gemini key: deterministic fallback; missing article text: report summary/Q&A unavailable.
- Invalid category/page/ID/question/article JSON: reject with 400; oversized bodies: reject with 413.
- Missing/expired session: return 401; missing Mongo config/unavailable DB: return 503 with configuration guidance.
- External article/image URLs must be HTTPS. Links open with `noopener noreferrer`; user text is rendered as text, not HTML.
- Feed pagination is bounded to 100 provider pages, requests 10 items/page, and removes duplicate IDs client-side.
- Bookmark writes are limited to 500 records/session; history retains only the latest 200 article records/session.

## Security limits and production notes

- `.env.local` is ignored by Git; only placeholder values are committed.
- CSP nonce and response headers reduce browser-side attack surface; cookies are HttpOnly, SameSite Strict, and Secure in production.
- Gemini receives bounded article text and questions; system prompts explicitly treat article content as untrusted and provide no tools.
- Current rate limiter is in-process memory. It does not coordinate multiple instances and can reset on restart; replace it with a shared store before scaling.
- Anonymous session is not authentication. Use real authentication and account controls before public production deployment.
- No service can guarantee “no security breach.” Keep dependencies patched, rotate leaked keys, restrict key quotas, and review deployment configuration.
