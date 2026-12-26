# Mizan — Halal Portfolio Ledger

Mizan computes zakat and dividend purification from your holdings and shows
the arithmetic, not just a verdict. It tracks a portfolio in one currency,
checks nisab at the portfolio level against a gold price, and renders each
calculation as an explicit equation.

**Live:** https://mizan-production-c0f1056f.up.railway.app/ledger  
**Repo:** https://github.com/kamranqureshi258/mizan

> Decision support only. Not a fatwa, not investment advice. Verify figures
> against company filings and consult a qualified Shariah advisor.

## Contents

- [What it does](#what-it-does)
- [How the math works](#how-the-math-works)
- [Auth and multi-user](#auth-and-multi-user)
- [Quick start (local)](#quick-start-local)
- [Environment variables](#environment-variables)
- [API](#api)
- [Data model](#data-model)
- [Tests](#tests)
- [Docker](#docker)
- [Hosting (Railway, free)](#hosting-railway-free)
- [Known limitations](#known-limitations)
- [Project structure](#project-structure)
- [License](#license)

## What it does

- **Holdings** — ticker, shares, currency, price, dividend, and non-permissible
  income ratio per position. Positions can be added via the UI modal, the
  import API, or a one-click sample portfolio.
- **Zakat** — 2.5% (AAOIFI Standard 21) of market value, gated by
  portfolio-level nisab (85 g gold). The derivation shows the component and
  the portfolio-level nisab decision separately.
- **Purification** — dividend × non-permissible income ratio, rounded to cents.
- **Receipt drawer** — each position opens a ruled receipt with the literal
  equation (`$2,300.00 × 2.50% = $57.50`), inline editing, a live draft
  preview before saving, and a 409 conflict banner when the position changed
  elsewhere (version-checked PATCH).
- **What-if simulator** — drag the gold price (40–250 USD/g) to preview
  nisab before/after, whether the threshold is crossed, and the zakat delta,
  without changing the saved snapshot. Presets: −20%, spot, +20%, and nisab
  break-even.
- **Portfolio summary** — KPI strip (portfolio value, nisab threshold, zakat
  due, purification owed), a nisab progress gauge, and a monochrome
  allocation donut.
- **Snapshots** — gold price per gram stored per day; `POST /api/snapshots/refresh`
  fetches the live USD/g quote; startup seeds a snapshot if the database has
  none.
- **Accounts** — registration, session-cookie login, logout, and per-user data
  isolation. Optional HTTP Basic Auth remains available for API clients.
- **UI** — holdings table with ticker search, filter pills (All / Needs price
  / Ready), sortable columns, command palette (`Ctrl/⌘ + K`), toast
  confirmations, and light/dark theme persisted in `localStorage`.

## How the math works

Constants live in `core/settings.py`:

| Constant | Value | Note |
| --- | --- | --- |
| `ZAKAT_RATE` | `0.025` | 2.5% per AAOIFI Standard 21 |
| `NISAB_GRAMS_GOLD` | `85` | nisab threshold in grams of gold |
| `SUPPORTED_RULESETS` | `{"aaoifi_long_term"}` | only ruleset implemented; others rejected with 422 |

Per position (`GET /api/positions/{id}/derivation`):

- market value = `price × shares` (Decimal)
- zakat component = `market value × 2.5%`
- purification = `dividend × ratio`
- `missing_inputs` lists which inputs are absent (`shares`, `price`,
  `dividend`, `ratio`); `inputs_complete` is true when all required inputs exist

Portfolio (`core/portfolio.py`):

- total = sum of `price × shares` across priced positions
- nisab = `85 × snapshot gold price per gram`
- below = `total < nisab` (at exactly nisab, zakat is due)
- zakat due = `0` if below, else `total × 2.5%`

Derivation also returns `portfolio_nisab_status` (`above` / `below` /
`unknown`), `portfolio_nisab_reason`, and `portfolio_zakat_due`.

Fail-closed behaviour: missing or unusable inputs produce an explicit
`unknown` state with a reason code rather than a guess:

| Situation | Reason code |
| --- | --- |
| no snapshot exists | `no_gold_price` |
| non-USD holdings vs USD gold quote | `gold_currency_mismatch` |
| invalid snapshot gold price | `invalid_gold_price` |
| mixed currencies in the portfolio | `mixed_currency_unsupported` |

Decimal and wire format: all money and ratio arithmetic uses
`decimal.Decimal` with `ROUND_HALF_UP` (2 decimals for money, 6 for ratios).
Values serialize to JSON as strings (`"2300.00"`, `"0.0102"`) so precision is
preserved across the wire.

## Auth and multi-user

- **Session cookie** `mizan_session`: HMAC-SHA256 signed `username|exp`,
  7-day expiry, `HttpOnly`, `SameSite=Lax`, `Secure` when `ENV=prod`. Signing
  secret comes from `SESSION_SECRET`, else `BASIC_AUTH_PASS`, else a dev
  fallback.
- **Passwords**: PBKDF2-HMAC-SHA256, 200,000 iterations, per-user random salt
  (`api/password.py`).
- **Registration**: `POST /api/auth/register` with username 3–32 chars
  (`[a-zA-Z0-9_.-]`) and password ≥ 8 chars. Duplicate username → 409
  `username_taken`.
- **Admin seeding**: if `BASIC_AUTH_USER` and `BASIC_AUTH_PASS` are set on
  startup, the lifespan hook creates that user if it does not exist.
- **Local no-auth mode**: when both env vars are unset *and* the users table
  is empty, auth is disabled and the app acts as a single local user
  (`admin`). Registering via the UI creates the first user and enables auth.
- **Basic Auth fallback**: when env credentials are set, API clients can send
  `Authorization: Basic …` (e.g. `curl -u admin:password`). The browser login
  uses the session cookie instead.
- **Data isolation**: `positions` and `snapshots` carry `user_id`; every query
  filters by the current username. Legacy rows without `user_id` are migrated
  to `admin` by `ensure_schema()`.
- **Logout**: `POST /api/auth/logout` clears the cookie; the frontend clears
  the React Query cache and reloads `/ledger` so `AuthGate` re-checks
  `/api/auth/me` and shows the login screen.

## Quick start (local)

Requires Python 3.11+ and Node 20+.

Backend:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"
.\.venv\Scripts\python.exe -m uvicorn api.main:app --host 127.0.0.1 --port 8000
