# Deferred work

These items are planned work. The current README describes the implemented
prototype and its limitations.

## Provenance and gate reporting

- Return structured purification and zakat derivations with per-term provenance.
- Report independent zakat, purification and compliance gates.
- Handle missing or stale inputs explicitly and add contract coverage for
  missing prices.
- Update the README's traceability claims after implementation and verification.

## Frontend

Import and what-if interfaces remain deferred.

## Providers

- Complete SEC EDGAR, yfinance and Halal Terminal integrations.
- Connect snapshot-specific FX conversion to portfolio calculations.

## Other

- Model corporate actions and hawl tracking.
- Track partial purification payments.
- Introduce schema migrations.
- Evaluate a client-server database for multi-instance deployment.

## Verification backlog

- Docker build, HTTP routes and restart persistence passed locally on
  2026-12-24. Concurrent Compose startup produced a container-name conflict.
- Concurrent Compose commands can encounter an expected container-name conflict.
- Historical portfolio valuation deltas: API does not yet persist portfolio snapshots over time, so KPI card shows 'No prior snapshot' instead of a fake delta.
