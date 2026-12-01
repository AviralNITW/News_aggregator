# Product Requirements: News Aggregator

**Status:** Implemented MVP, with constraints listed below. Requirements originated from the supplied assessment brief.

## 1. Product summary

Build a personalized news aggregation platform that brings articles from a news API into a clean reading feed. Readers can browse by topic, open an article in a reading view, save it for later, and keep a reading history. A server-side summarization endpoint simulates an AI request and produces a three-point summary. The brief also asks for two additional features based on chatbot capabilities; this PRD proposes article Q&A and conversational topic discovery.

## 2. Users and needs

- **News reader:** wants to scan current stories by topic and open relevant articles without a cluttered interface.
- **Returning reader:** wants saved articles and reading history to persist for their account.
- **Curious reader:** wants a quick summary or the ability to ask a question about an article.

Authentication is not defined in the brief. User-specific persistence requires a reliable user identity; select an authentication approach before claiming cross-session, per-user storage.

## 3. Goals

1. Present normalized articles from at least one supported news provider.
2. Support topic filtering and progressive feed loading.
3. Persist bookmarks and reading history per user in MongoDB.
4. Generate a three-bullet summary through a backend operation.
5. Add two clearly scoped chatbot-inspired features.
6. Keep business rules, validation, provider integration, and computation on the server.

## 4. Functional requirements

### P0 — Assessment requirements

**Feed and categories**

- Show article thumbnail (when available), headline, source, and publication timestamp.
- Provide a sticky horizontal category bar. Initial categories from the brief: Tech, Finance, Global, and Sports.
- Fetch additional feed pages as the reader scrolls. The server owns pagination/provider cursor interpretation; the UI requests and renders pages.
- Handle empty results, provider/API errors, missing images, and missing article fields gracefully.

**Reading view**

- Selecting an article opens a modal reading view.
- Show available article text and metadata. News APIs may provide only excerpts or descriptions; do not imply full-text availability unless the provider supplies it.
- Provide bookmark and add-to-history actions. A successful history action records the article for the current user.

**Aggregation**

- Fetch from NewsAPI or GNews (provider selection remains open).
- Normalize provider-specific results into a stable article model before returning them to the frontend.
- Keep provider credentials and API calls on the server.

**Bookmarks and history**

- Store user-specific article references and reading-history entries in MongoDB.
- Support adding/removing bookmarks and listing saved items.
- Record an article in history when the user chooses the history action; whether opening an article should also record history is a product decision still to confirm.

**Summary**

- Each article card exposes a “Summarize” action.
- On activation, the client requests a server-side summary.
- The server simulates an AI request and returns exactly three concise bullet points derived from available article text. If text is insufficient, return a clear unavailable/insufficient-content result rather than inventing article facts.
- The card expands to show the three bullets in place of its full content, as specified in the brief. Define how to return to the normal card state in the UI design.

### P1 — Proposed chatbot-inspired additions

These were suggestions to satisfy the request for two additional features. Both have a basic implementation; details and limitations are in the README and Design document.

1. **Article Q&A:** A reader asks a question about the open article; the backend answers using only the article text available to the application. If context is missing, it says so. A simulated version can use deterministic extraction and must be labeled as simulated.
2. **Conversational topic discovery:** A reader describes interests in natural language (for example, “clean energy and markets”); the backend maps that request to supported categories or search terms and returns a feed query. It must not silently change saved preferences; any persistent preference requires explicit UI consent and a user profile design.

## 5. Non-functional requirements

- Validate input and enforce authorization on the backend for every user-owned bookmark/history operation.
- Do not expose provider or model API keys to browser code.
- Normalize and validate provider data before returning it to the client.
- Use stable article identifiers; provider URL or provider ID strategy must be decided and collision handling documented.
- Provide loading, error, and empty states for feed and AI actions.
- Design for keyboard operation and readable contrast; modal should support focus management and dismissal.
- Avoid storing full article text unless provider terms, data needs, and retention policy permit it. Store references and only the fields needed for persistence.

## 6. Acceptance criteria

- A reader can request the first page of a category feed and receive normalized article cards.
- Requesting the next page returns another page without repeating articles where provider pagination allows it.
- Cards show a headline, source, timestamp, and a thumbnail or fallback.
- Selecting a card opens a reading modal and an available bookmark/history action can be used.
- A user can list and remove their saved bookmarks; one user's records are not visible to another user.
- The summary request is handled by the backend and returns three bullet items when usable text is available.
- The proposed Q&A and topic-discovery features, if implemented, are server-mediated and constrained to available article/catalog context.
- No frontend code contains private provider/model credentials or authoritative business logic.

## 7. Out of scope unless time permits

- Full publisher-site scraping or guaranteeing full article text.
- Multi-provider ranking, deduplication, and personalization algorithms beyond basic topic selection.
- Production-grade AI answer quality; the brief explicitly permits simulated summarization.
- Notifications, social sharing, comments, and paid subscriptions.

## 8. Open product decisions

See [Project memory](MEMORY.md): remaining choices include API credentials, production authentication, provider-plan limits, and deployment configuration.

## 9. MVP implementation notes

- Frontend and API use Next.js App Router and TypeScript.
- GNews is the selected live news provider. No-key mode returns clearly labeled local sample stories.
- MongoDB persists bookmarks and one latest history timestamp per user/article, subject to MongoDB configuration.
- A signed anonymous browser cookie defines the demo user scope. This is not account authentication.
- Gemini is optional; the application uses server-side Interactions API calls when configured and local deterministic fallbacks otherwise.
- Article Q&A is grounded in supplied article text; topic discovery maps to one of the four feed categories.
- Production multi-instance deployments need shared rate limiting and real authentication before public use.
