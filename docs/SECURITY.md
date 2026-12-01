# Security Notes

This is a time-boxed assessment MVP, not a production security certification. No application can guarantee that a breach is impossible. These controls reduce common risks; production deployment still needs a security review and operational controls.

## Secret handling

- Put API keys, database URIs, and `SESSION_SECRET` in `.env.local` for local use or a deployment secret manager.
- `.env.local` matches `.gitignore`; `.env.example` contains placeholders only. Review `git status` before committing and never force-add local environment files.
- GNews and Gemini requests happen on the server. The browser never receives their keys.
- Rotate any credential that has appeared in a chat, screenshot, log, commit, or public repository. In particular, rotate exposed news-service keys and the MongoDB database password before using the database for anything important.
- Restrict provider key quotas and MongoDB database-user permissions/network access in their dashboards.

## Implemented protections

- HMAC-signed, random session IDs in HttpOnly, SameSite=Strict cookies; Secure cookies in production.
- Server derives the database partition key from the signed cookie. Request bodies cannot select another user's records.
- Mutations require a matching same-origin `Origin`; no wildcard CORS is enabled.
- CSP nonce, frame denial, MIME-sniffing protection, strict referrer policy, and disabled browser permissions for camera/microphone/location.
- Server-side Zod validation, HTTPS-only publisher/image URLs, bounded article/question fields, streaming request-size limits, bounded pagination, generic provider errors, and per-process rate limits.
- MongoDB unique compound index prevents duplicate bookmark/history records for a session and article. History is capped at 200 most recent articles and bookmarks at 500 per session.
- React renders article and model text as text; it does not inject provider content as HTML. External links use `noopener noreferrer`.

## Known limitations

- The signed session is anonymous browser isolation, not authentication. Anyone who clears their browser cookie loses access to that browser's saved state. Do not use this as account security.
- Rate-limit state is in process memory. It resets on restart and does not coordinate across multiple server instances. Use a shared limiter (for example Redis) and add abuse monitoring before public deployment.
- MongoDB connectivity was checked with a read-only bookmarks request. Live GNews access is not enabled because the supplied value was rejected as malformed; sample articles are used until a valid key is configured. Gemini was not configured, so local fallbacks are active.
- The browser loads story images directly from HTTPS publisher/CDN URLs. These third-party hosts can observe image requests; remove images or proxy through a constrained image service if that privacy tradeoff is unacceptable.
- Database credentials pasted into a conversation are considered exposed. Rotate the database password before storing sensitive data, even though it was placed only in the ignored local environment file.

## Before public production use

1. Rotate credentials shared through chat and create least-privilege service accounts.
2. Replace anonymous sessions with a maintained authentication provider and account lifecycle controls.
3. Move rate limiting to a shared store; define account/session quotas, abuse monitoring, and billing alerts.
4. Configure MongoDB network access, backups, retention, and least-privilege roles.
5. Use HTTPS, secret-manager integration, dependency scanning, logging redaction, and incident-response procedures.
