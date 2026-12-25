# Mizan frontend rebuild brief

## Context

Mizan is a FastAPI + SQLite + React app that computes zakat and dividend purification from holdings, with portfolio-level nisab checked against a live gold price.

Backend is stable (59 pytest passing). Do NOT modify: api/, core/, db/, providers/, Dockerfile, entrypoint.sh, railway.json.

Frontend: rebuild web/src/App.tsx, web/src/styles.css, and all files in web/src/components/*.tsx from scratch. Edit web/index.html (title + fonts) only. Leave untouched: web/src/main.tsx, web/src/AuthGate.tsx, web/src/api/*.

Delete the stale repo-root ./dist/ folder (old build artifact) before starting — FastAPI prefers it over web/dist/. Do NOT delete web/dist/.

Do not add npm dependencies. Fonts via Google Fonts link in index.html.

Do not commit, tag, or push. Report files changed and test results.

## Existing API client (web/src/api/client.ts and auth.ts — leave alone, use its functions)

- listPositions(), getDerivation(id), patchPosition(id, {shares?,price?,dividend?,ratio?,version})
- importCommit(rows), previewImport(rows)
- getPortfolio(), loadSamplePortfolio()
- listSnapshots(), saveSnapshot({gold_price_per_gram, ruleset, as_of?}), refreshSnapshot()
- whatIfPreview({gold_price_per_gram, ruleset})
- auth in web/src/api/auth.ts: getMe, login, register, logout

Routes: /api/positions (GET, PATCH /{id}, GET /{id}/derivation), /api/import/preview + /commit, /api/portfolio (GET, POST /sample), /api/snapshots (GET, POST, POST /refresh), /api/whatif/preview + /apply, /api/auth/*.

## Design direction (non-negotiable)

Gallery-white, monochrome — Mobbin / Stripe dashboard / Linear / Vercel / Mercury.

- White canvas, near-black ink, ONE blue accent reserved for text links only (do not use it on buttons, chips, borders, or focus rings)
- No brand hue (no emerald green), no gradients, no drop shadows, no glow
- Stadium-pill buttons (9999px radius)
- 1px hairline rules as the only structure
- Dense information-first tables, generous whitespace
- Numbers right-aligned, tabular-nums in the sans font (NOT monospace)
- Mono only for: tickers, dates, IDs, header gold price, slider bounds, timestamps

## Tokens

Light (default) and dark (html[data-theme="dark"], persisted in localStorage key mizan-theme, default light):

| Token | Light | Dark |
|---|---|---|
| --canvas | #ffffff | #0c0c0b |
| --canvas-soft | #f3f3f3 | #151514 |
| --field | #f0f0f0 | #1d1d1b |
| --hairline | #d4d4d4 | #2a2a27 |
| --ink | #141414 | #f2f1ed |
| --ink-secondary | #4f4f4f | #a5a5a5 |
| --ink-muted | #767676 | #8a8a8a |
| --accent-blue | #0066ff | #4d94ff |
| --positive | #217f08 | #4ade80 |
| --positive-bg | #ecfdf3 | rgba(74,222,128,0.12) |
| --negative | #ce2b04 | #f87171 |
| --negative-bg | #fef2f2 | rgba(248,113,113,0.12) |
| --warning | #b45309 | #fbbf24 |
| --warning-bg | #fffbeb | rgba(251,191,36,0.12) |

Contrast rules: --ink-muted (#767676) is the AA floor on white — never use --hairline or lighter for readable text. Table headers use --ink-secondary or --ink-muted.

Fonts: Inter (weights 300–700) + JetBrains Mono (400–500) via Google Fonts.
- Headings: Inter 600–700, letter-spacing -0.02em, line-height 1.1–1.2
- Body: Inter 15–16px weight 400
- Figures: Inter with font-variant-numeric: tabular-nums

Spacing: 4px grid (4/8/12/16/20/24/32/40/48).
Radii: 9999px buttons/toggles; 16px cards; 8px inputs; 6px chips.
Borders: 1px solid var(--hairline) only.

## Layout

Header (56px, padding 0 32px, border-bottom 1px hairline, bg canvas):
- Left: "Mizan" wordmark, Inter 16px 600
- Right: gold price + date (12px ink-secondary, price in mono), ghost "Refresh" button, ghost theme toggle

Container: max-width 1200px, margin 0 auto, padding 32px 32px 64px.

Row 1 — title: "Portfolio" 24px 600 + "As of {snapshot_date} · {ruleset}" 12px muted on left; primary pill "Add position" on right.

Row 2 — KPI strip: 4 plain-text columns in one row, NO card borders/shadows; separated by 1px vertical hairline dividers only:
1. "Portfolio value" — 30px 500 tabular + sub "No prior snapshot" (muted, 12px) — API has no historical valuations, so never fake a delta
2. "Nisab threshold" — + sub "85g gold × $116.93"
3. "Zakat due" — + embedded nisab gauge + caption; sub "above nisab — zakat due" or "below nisab — none due"
4. "Purification owed" — + sub "inputs incomplete" when missing
Each label has a ⓘ tooltip stating the formula. Unavailable value shows "—" + 12px reason, never $0.00 pretending.

Row 3 — full-width holdings table.

Row 4 — grid 1.6fr / 1fr, gap 16px: left What-if simulator, right Allocation donut.

## Nisab gauge (inside Zakat KPI column)

- Track 6px height, radius 9999px, background --field
- Fill: width min(total_value / nisab * 100, 100)%, background --warning below / --positive above, transition width 250ms
- Threshold marker: 2px wide --ink, top -2px / bottom -2px, at 100% (right end of track)
- Caption 11px --ink-muted tabular: below "32% of nisab · $9,939.05 more needed"; above "118% of nisab · zakat due"
- No snapshot: hide gauge, sub-line "no gold snapshot"

## Holdings table

Real <table>, border-collapse: collapse. ONE <th> per column — never merged headers.

Columns: Ticker | Shares | Price | Market value | Weight % | Purification | Zakat | Status | Action

- Header: 11px uppercase, letter-spacing 0.08em, --ink-muted, border-bottom 1px hairline
- Rows: 48px height, border-bottom 1px hairline only; hover background --canvas-soft
- Numbers right-aligned tabular; missing value "—" + amber "Needs price" chip (warning colors)
- Status chip: 11px, radius 6px, bg --canvas-soft, text --ink-secondary
- Action: "Receipt →" ghost button, revealed on row hover/focus
- Footer totals: border-top 1px hairline, 13px 600
- Weight % = market value / total priced value; hide column when nothing priced

Empty state logic:
- positions.length === 0 → single dashed-border box "No holdings yet" + primary pill "Load sample portfolio"
- positions exist but unpriced → keep the table, ONE inline amber notice below ("Unpriced holdings are excluded from market value and nisab calculations until a price is added.")
- NEVER show both the big CTA and the table

## What-if simulator

Card: background --canvas-soft, radius 16px, padding 20px, NO border.
- Title 14px 600, description 12px muted
- Slider row: "Gold price per gram" 13px muted left; value badge right ($116.93, mono 13px, 1px hairline, radius 6px)
- Range input: track 4px --field, filled portion --ink, 16px round --ink thumb, hover scale 1.15, visible focus-visible ring
- Bounds $40 / $250 in 11px --ink-muted mono below
- Debounced (250ms) POST /api/whatif/preview; "Recalculating…" 11px muted while fetching
- Result rows: flex justify-between gap 8px, padding 8px 0, border-bottom 1px hairline, last row none. Label left, value right tabular: "Nisab threshold  $9,939.05 → $6,937.70" with 8px gap around "→"
- When nisab_threshold_crossed: small --positive chip "Crosses nisab" on that row

## Allocation donut

Card: same --canvas-soft surface.
- SVG donut, 8px stroke, monochrome segments (--ink, --ink-secondary, --ink-muted, --hairline) — no bright colors
- Centre: total value 18px 600 + "Total" 11px muted
- Legend rows: dot + ticker + weight % + right-aligned value, 12px
- No priced holdings: "No priced holdings yet" + secondary pill "Add price"

## Receipt drawer

Fixed right, width min(480px, 100vw), bg --canvas, border-left 1px hairline, slide-in 200ms cubic-bezier(0.16, 1, 0.3, 1).
- Header: ticker 18px 600 + close ghost icon
- Sections "Purification" and "Zakat": each term own row — label 12px muted left, value tabular right, 1px hairline under each
- Result row 14px with border-top 1px hairline
- Show inputs_complete / missing_inputs warnings inline
- Inline edit inputs (price, dividend, ratio, shares): 32px, radius 8px, 1px hairline, focus ring --ink; PATCH with current version
- 409 conflict → inline red banner inside drawer, keep draft values
- All buttons pill-shaped

## Modals — Add position / Add price

Add position modal: backdrop rgba(0,0,0,0.5); panel bg --canvas, radius 16px, padding 24px, width min(440px, 92vw); animate scale(0.97→1) + fade 150ms.
Fields (labels 12px muted; inputs 40px, radius 8px, 1px hairline):
- Ticker — required, uppercase, pattern ^[A-Z0-9.\-]+$, autofocus
- Shares — decimal ≥ 0, required
- Currency — 3 letters, required; pre-filled and read-only from existing portfolio currency if any positions exist (backend rejects mixed currency); editable only when portfolio empty
- Price, Dividend, Non-permissible ratio — optional decimals
Buttons: secondary "Cancel" left, primary "Add position" right.
Flow: POST /api/import/commit [{ticker, shares, currency}] → GET /api/positions find the new id by ticker → PATCH /api/positions/{id} {price?, dividend?, ratio?, version: 0} for any filled optional fields. Invalidate positions/portfolio/derivation queries. Close modal.
Errors inline above buttons:
- 409 duplicate_ticker → "Ticker already in your portfolio"
- 422 mixed_currency_unsupported → "All holdings must share one currency"
- other 409 → "Position could not be saved"

"Add price" button (Allocation empty state / "Needs price" chip) does NOT open Add position — it opens the receipt drawer for that position with the price input focused (if no specific position: first unpriced; if none: open Add position).

## Login page

Centered single column, max-width 380px. Export signature must remain LoginPage({ onSuccess }: { onSuccess: () => void }) — AuthGate imports it from components/LoginPage.
- Wordmark "Mizan" 24px 600 with 1px hairline rule under
- Segmented pill tabs "Sign in" / "Create account": container bg --field radius 9999px padding 4px, active tab bg --canvas
- Inputs 40px, radius 8px, 1px hairline
- Submit: full-width primary pill
- No gradient, no card shadow, no illustration

## Buttons

- Primary: bg --ink, color --canvas (NOT #fff — invisible on dark --ink), radius 9999px, height 36px, padding 0 16px, 13px 500; active scale(0.97)
- Secondary: bg --canvas-soft, --ink text, 1px hairline, radius 9999px
- Ghost: transparent, --ink-secondary text, radius 9999px, hover bg --canvas-soft
- focus-visible: 2px solid --ink, offset 2px
- All heights 36px

## Motion

Only purposeful, respect prefers-reduced-motion:
- Button active scale(0.97), 120ms
- Drawer slide 200ms cubic-bezier(0.16,1,0.3,1)
- Modal scale 0.97→1 + fade 150ms
- Slider thumb hover scale(1.15)
- Table row hover reveals action
- Gauge fill width 250ms
- No decorative animations, no pulsing borders, no floating orbs

## Work order

1. Record baseline: .venv/Scripts/python -m pytest -q, cd web && npm test && npm run build
2. Delete stale repo-root ./dist/ folder
3. Before deleting web/src/components/*.tsx: list any *.test.* files in it and MOVE them to web/src/__tests__/ instead of deleting — the existing frontend test must still pass
4. Rebuild web/src/styles.css first (tokens + primitives), then App.tsx, then components
5. npm run build after each component; fix errors immediately
6. Finish: npm test && npm run build and backend pytest -q
7. Report changed files + test counts. Do NOT commit, tag, or push.

## Verification checklist (must all be true)

- [ ] No monospace for money values
- [ ] KPI strip is plain text + hairline dividers, no cards/shadows
- [ ] One <th> per table column
- [ ] All label/value pairs flex justify-between with gap ≥ 8px
- [ ] No floating orphan section numbers (01/03/04)
- [ ] Light and dark both readable (no white-on-white / black-on-black)
- [ ] All buttons pill-shaped
- [ ] Empty state never duplicates with table
- [ ] Slider custom styled, not browser default
- [ ] Preserved frontend test passes + npm run build succeeds
- [ ] 59 backend tests still pass
- [ ] If api/main.py's _dist_index() prefers root dist/ over web/dist/, REPORT it — do not edit api/