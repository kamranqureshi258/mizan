# Mizan

**Halal portfolio ledger that shows its work.**

Mizan computes zakat and dividend purification from your holdings — and
renders every calculation as a literal equation with its inputs, not a
black-box verdict. Portfolio-level nisab is checked against a live gold
price; missing inputs are surfaced as warnings instead of silently
zeroed.

**Live:** https://mizan-production-c0f1056f.up.railway.app/ledger
**Repo:** github.com/kamranqureshi258/mizan

> Decision support only. Not a fatwa, not investment advice. Verify
> figures against company filings and consult a qualified Shariah advisor.

## What makes it different

- **Auditable derivation.** `GET /api/positions/{id}/derivation` returns
  the equation — `$2,300.00 × 2.50% = $57.50` — with each term's value
  and currency, not only a total.
- **Portfolio-level nisab.** Zakat is evaluated against the whole
  portfolio's value vs 85g of gold, not per-position. Below-nisab
  positions still report their component so you can see the threshold
  effect.
- **Fail-closed by design.** A missing price or ratio produces an
  explicit `missing_inputs` list and an amber warning, not a silent $0.
  If gold cannot be fetched and no snapshot exists, status is `unknown`.
- **Decimal-exact.** All money and ratio arithmetic uses `Decimal` with
  `ROUND_HALF_UP`. Values serialize as strings on the wire so cents are
  never lost.
- **Multi-user with isolation.** Sign-up, session cookies, and `user_id`
  scoping on every table and query.

## Architecture

FastAPI + SQLite backend (Decimal math in `core/`, providers in
`providers/`, routers in `api/`), React + TypeScript frontend in `web/`,
Docker multi-stage build, Railway deploy with persistent `/data` volume.

## Quick start

... (existing Local setup section)

## Tests

... (existing)

## Hosting

... (existing)

## Roadmap (from IDEAS.md)

- [ ] Provider integrations: yfinance / SEC EDGAR for price and dividend
- [ ] Provenance chips (source + trust per term) in receipt drawer
- [ ] CSV import UI
- [ ] Purification payment ledger (owed → paid, FIFO)
- [ ] Hawl / lunar year tracking
- [ ] Corporate actions
- [ ] Alembic migrations
- [ ] Password change and rate limiting
- [ ] FX conversion

## License

MIT — see [LICENSE](LICENSE).

## Design notes

- Calculations use Python Decimal. Output formatting depends on the endpoint.
- Import preview checks duplicate tickers without writing. Commit uses a
  single transaction and rolls back on an integrity error.
- Position updates require the current version. A mismatched version returns
  409.
- SQLite uses WAL mode and a five-second busy timeout. Compose specifies one
  server worker.

## Local setup

Requires Python 3.11 or newer.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"
.\.venv\Scripts\python.exe -c "from db.models import Base, engine; Base.metadata.create_all(engine)"
.\.venv\Scripts\python.exe -m uvicorn api.main:app --host 127.0.0.1 --port 8000
```

On macOS or Linux use `.venv/bin/python` in place of the Windows interpreter
path. The database defaults to `./ledger.db` relative to the working directory.
Set `DATABASE_URL` to use another SQLite location. Initialize each new
database before serving requests.

Imports require an explicit currency. For a what-if comparison, create a
snapshot with the current gold price per gram in the portfolio's currency.
The ledger can refresh a USD gold quote from the gold-price provider. On startup,
Mizan attempts a refresh only when no snapshot exists. A failed fetch leaves
nisab unknown until a snapshot is saved. USD quotes cannot be used for a
non-USD portfolio without currency conversion. You can also save a verified
price in the portfolio currency through the API, as shown below.

```powershell
curl.exe -X POST http://127.0.0.1:8000/api/snapshots -H "Content-Type: application/json" --data-raw '{"gold_price_per_gram":"100","ruleset":"aaoifi_long_term"}'
```

Snapshots for the same date are updated in place. The date defaults to today.

The calculation assumptions default to `NISAB_GRAMS_GOLD=85` and
`ZAKAT_RATE=0.025`. These can be set in the process environment before
startup. Review the assumptions with a qualified advisor.

Open <http://127.0.0.1:8000/docs> for the API documentation in dev mode.

## Web ledger

The React ledger shows a portfolio summary, nisab progress and gold quote
status. Open a calculation receipt for a position to review its equations or
edit missing inputs. Position edits use the version to detect conflicts.

For development, start the API as above, then run

```sh
cd web
npm ci
npm run dev
```

Open http://127.0.0.1:5173. Vite proxies API requests to port 8000.
Run `npm run build` in `web` to serve the production bundle through FastAPI
at http://127.0.0.1:8000/ledger. Node.js 22 is used in the Docker build.

```sh
npm test
```

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Check database connectivity |
| GET | `/api/positions` | List active positions |
| PATCH | `/api/positions/{id}` | Update a position using its current version |
| GET | `/api/positions/{id}/derivation` | View calculation terms and results |
| POST | `/api/import/preview` | Preview a list of positions |
| POST | `/api/import/commit` | Import positions |
| POST | `/api/whatif/preview` | Preview changes to assumptions |
| POST | `/api/whatif/apply` | Apply changes to an existing snapshot |
| GET | `/api/portfolio` | Portfolio totals and nisab status |
| GET | `/api/snapshots` | List gold-price snapshots |
| POST | `/api/snapshots` | Create or update a dated snapshot |
| POST | `/api/snapshots/refresh` | Fetch and save today's USD gold quote |

### Example: import and update a position

POST this body to `/api/import/commit`.

```json
[{"ticker":"AAPL","shares":"10","currency":"USD"}]
```

The response reports the inserted count. Use `GET /api/positions` to find
the ID and version. PATCH the position with these values.

```json
{"price":"230.00","dividend":"10.00","ratio":"0.0102","version":0}
```

Then request `GET /api/positions/{id}/derivation` to view the results.

### Example: what-if on nisab

POST this body to `/api/whatif/preview`.

```json
{"gold_price_per_gram":"200","ruleset":"aaoifi_long_term"}
```

The response includes nisab before and after, whether the threshold crossed,
and the zakat amounts and delta.

## Tests

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

The suite
uses in-memory SQLite and mocked provider responses. It checks selected API
contracts and does not establish end-to-end numerical correctness.

## Docker

```sh
docker compose up --build -d
```

On 2026-12-24, the image built and the local container served health (200),
the ledger page (200), and positions (200 JSON). The web stage compiled
the React bundle, which FastAPI served from /ledger. Registry timeouts required
a local npm cache for the Docker verification build. A temporary test
position survived restart and was removed after verification. Two simultaneous
Compose startup commands produced a container-name conflict in one command.
Compose rejected the duplicate container name. This is expected when two
concurrent commands target the same project.

Compose maps port 8000 to localhost and uses a named data volume. The app
creates missing tables at startup. See `IDEAS.md` for remaining verification.

## Hosting (Railway, free)

Railway's free tier includes a 0.5 GB persistent volume and no card is
required.

1. Push the repository to GitHub.
2. In Railway: New Project -> Deploy from GitHub -> mizan.
3. Add a volume mounted at `/data` (0.5 GB).
4. Set variables:

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | `sqlite:////data/ledger.db` |
   | `BASIC_AUTH_USER` | `admin` |
   | `BASIC_AUTH_PASS` | a strong password |
   | `ENV` | `prod` |
   | `PORT` | `8000` |

5. Deploy. Railway detects `Dockerfile` via `railway.json` and probes
   `/api/health` for readiness.
6. Open the Railway-generated URL. The browser prompts for the Basic Auth
   credentials.

Security: without `BASIC_AUTH_USER` and `BASIC_AUTH_PASS`, the app is
completely open. Do not expose a public URL without those variables.

Railway's free services sleep after a few minutes idle and wake on the next
request; data in `/data` persists across sleeps and redeploys.
## Current limitations

- Provenance and trust reporting remain unimplemented.
- Schema migrations are not implemented. Startup creates missing tables.
- Corporate actions and hawl tracking are not modeled.
- Providers and FX conversion are incomplete. Mixed currencies are unsupported.
- Import UI and the what-if panel remain deferred in `IDEAS.md`.

## Project structure

```
api/           FastAPI routers and Pydantic schemas
core/          Decimal calculation functions
db/            SQLAlchemy models and session factory
providers/     External data adapters
tests/         Contract test suite
web/           React + Vite ledger, drawer and equation renderer
```

## License

MIT â€” see LICENSE

Verified 2026-12-25 at https://mizan-production-c0f1056f.up.railway.app:
- `/api/health` returns `{"status":"ok","db":"ok","version":"0.3.0"}`
- `/api/positions` returns `401` without credentials and `200` with them
- Imported position and snapshot persist across `railway redeploy` (SQLite volume mounted at `/data`)
