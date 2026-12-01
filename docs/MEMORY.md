# Project Memory / Handoff

Keep this file current as implementation decisions are made. It records the supplied brief and unresolved choices; it does not assert that features exist.

## Current state

- Implemented a Next.js App Router + TypeScript MVP in this workspace.
- UI: responsive news desk with category navigation, infinite scroll, reading modal, bookmark/history panels, card summaries, article Q&A, and topic discovery.
- Backend: GNews provider adapter, article normalization, MongoDB persistence, signed anonymous session cookie, Gemini optional adapter, and deterministic fallback behavior.
- No live API keys or database credentials are stored in the repository. `.env.example` contains placeholders only.
- Assessment brief permits AI tools and includes a viva. Follow assessment proctoring/submission rules.

## Decisions implemented

- Treat the PRD and architecture as proposed plans until code confirms them.
- Suggested chatbot additions: article Q&A grounded in available article text, and conversational topic discovery mapped to supported feed filters.
- Stack: Next.js App Router, TypeScript, MongoDB driver, Zod validation, GNews REST API.
- Keep provider/model secrets and business logic on the server.
- GNews uses `X-Api-Key` header; no browser-side requests to GNews.
- Gemini integration uses Google's server-side Interactions REST API when `GEMINI_API_KEY` is configured.
- Without GNews key, return labeled sample stories. Without Gemini key, use local summary, Q&A, and topic mapping.
- Signed HttpOnly, SameSite=Strict cookie supplies per-browser demo identity; this is not real user authentication.
- CSP nonce and security headers added; mutating routes check same-origin request `Origin`.
- MongoDB records bookmarks and latest history timestamp for each article/session pair.
- In-memory rate limits protect the demo process; production scaling requires a shared limiter.
- Do not promise full article content; upstream APIs may only return descriptions/excerpts.
- User-scoped persistence depends on choosing an authentication/user identity mechanism.

## Open decisions

1. **Credentials:** user must set real GNews/Gemini keys and MongoDB URI locally/deployment-side; don't paste secrets into chat or source.
2. **Production identity:** replace anonymous cookie with real authentication if accounts, cross-device sync, or public production access are needed.
3. **Provider plan:** GNews free plan can have delayed news and limited article text/page size; verify current account limits.
4. **Deployment:** hosting platform, production secret management, MongoDB hosting, and shared rate limiter not selected.
5. **UI personalization:** greeting and assessment date are fixed demo copy; make dynamic/profile-based if product scope expands.

## Important consistency rules

- Update this file and the README when stack/provider/auth/deployment decisions change.
- Replace proposed API paths and data fields here if implementation uses a different contract.
- Label mock/simulated AI clearly in UI and documentation.
- Do not claim behavior is verified unless it has been run in a configured environment. A successful compile/build still does not verify live provider/database behavior.
- Keep credentials out of source control; provide `.env.example` with placeholder values only once environment variable names are known.
