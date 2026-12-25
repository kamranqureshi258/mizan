# Security

Report security issues privately to the maintainer. Do not open a public issue.

Expected posture:
- Single-tenant deployment behind authentication (session cookie or Basic Auth).
- SQLite on a persistent volume.
- No third-party analytics or trackers.
- Provider credentials, if configured, live in environment variables only.

Scope of a report:
- Authentication / session bypass
- Cross-user data leakage
- Injection (SQL, template, header)
- Secret exposure in logs, images, or responses
