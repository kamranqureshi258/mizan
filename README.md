# Halal Ledger

> Decision support only. This tool does not provide a fatwa or investment advice.
> Verify figures against company filings and consult a qualified Shariah advisor.

A local-first FastAPI and SQLite prototype for tracking positions, estimating
zakat and dividend purification, and previewing changes to nisab assumptions.

## What it does

The API stores positions and returns calculation terms and results through
`GET /api/positions/{id}/derivation`. The what-if preview compares portfolio
nisab and zakat under default and proposed gold prices.

Portfolio nisab requires a gold-price snapshot. Without one, the derivation
reports an unknown portfolio status. Position components can still treat
missing inputs as zero. Review inputs and results before relying on any figure.
Independent gate reporting is not fully implemented.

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
The prototype has no snapshot creation endpoint. After initializing the
database, use a Python shell to enter a verified price:

```python
from datetime import date
from decimal import Decimal
from uuid import uuid4
from db.models import SessionLocal, Snapshot

gold = Decimal(input("Gold price per gram in portfolio currency: "))
if not gold.is_finite() or gold <= 0:
    raise ValueError("Gold price must be positive and finite")
with SessionLocal() as db:
    db.add(Snapshot(id=uuid4().hex[:26], as_of=date.today().isoformat(),
                    gold_price_per_gram=str(gold), fx_rates={},
                    ruleset="aaoifi_long_term"))
    db.commit()
```

The calculation assumptions default to `NISAB_GRAMS_GOLD=85` and
`ZAKAT_RATE=0.025`. These can be set in the process environment before
startup. Review the assumptions with a qualified advisor.

Open <http://127.0.0.1:8000/docs> for the API documentation in dev mode.

## Web ledger

The React ledger displays positions and opens a drawer with the current
purification and zakat equations. Price edits use the position version to
detect conflicts. A missing price is shown explicitly.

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
| GET | `/api/portfolio` | Portfolio endpoint, currently a stub |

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
.\.venv\Scripts\python.exe -m pytest tests/test_contract.py -q
```

The latest local run passed all 22 tests. It reported a Starlette TestClient
deprecation warning and a pytest-asyncio configuration warning. The suite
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
Parallel startup is therefore not verified as safe.

Compose maps port 8000 to localhost and uses a named data volume. The app
creates missing tables at startup. See `IDEAS.md` for remaining verification.

## Current limitations

- **Frontend scope is v0.2.** The ledger table, position drawer, and equation
  renderer use the derivation endpoint. The what-if panel, import UI, and
  provenance chips remain deferred in `IDEAS.md`.
- The portfolio endpoint is a stub. Provider integrations and FX conversion
  are incomplete.
- What-if previews require a snapshot baseline and an explicit ruleset.
  Mixed-currency portfolios are unsupported.
- Startup creates missing tables. Existing schema changes require a migration
  strategy, which is not implemented yet.
- Derivations do not currently include source provenance or trust levels.
- Corporate actions and holding-period calculations are not modeled.
- The tool does not issue religious rulings.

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

Add a license before publishing the repository.
