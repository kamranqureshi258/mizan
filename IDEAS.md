# Deferred to v0.2

These items are planned work. The current README describes the implemented
prototype and its limitations.

## Provenance and gate reporting

- Return structured purification and zakat derivations with per-term provenance.
- Report independent zakat, purification and compliance gates.
- Handle missing or stale inputs explicitly and add contract coverage for
  missing prices.
- Update the README's traceability claims after implementation and verification.

## Frontend

- Build a React, Vite and TypeScript interface.
- Start with a position drawer and an equation renderer using the derivation
  endpoint.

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
- Verify a coordinated deployment procedure if concurrent startup is needed.
