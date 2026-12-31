# VentureLens Design System — Institutional Deal Room

Single source of truth for visual tokens, spacing, alignment, navigation, and polish across `frontend/`.

## 1. Visual World & Palette

Paper-and-ink diligence workbench: alabaster light canvas, graphite dark canvas (no pure `#000000`), single Oxford Cobalt accent, and strictly semantic verdict hues. Every pair is mathematically verified in both themes (`≥ 4.5:1` text, `≥ 3.0:1` `--control` borders on both `--surface` and `--raised`).

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| `--ground` | `#f7f7f5` | `#101215` | Page canvas |
| `--surface` | `#ffffff` | `#16191e` | Primary sheets, header, inputs |
| `--raised` | `#f0f0ec` | `#1d2128` | Tonal recesses, table headers, hover |
| `--active` | `#e6e6e0` | `#252a33` | Track backgrounds, active states |
| `--border` | `#deded7` | `#272d37` | Outer structural hairlines |
| `--rule` | `#ebebe5` | `#1f242d` | Inner list/table dividers |
| `--control` | `#7e8289` | `#68707d` | Form input and control borders (`≥ 3:1`) |
| `--text` | `#14161a` | `#eceef2` | Primary copy & headings |
| `--muted` | `#50565e` | `#9ba3ae` | Secondary copy & labels |
| `--faint` | `#626a73` | `#828b97` | Hints & quiet captions |
| `--primary` / `--primary-ink` | `#14161a` / `#ffffff` | `#eceef2` / `#101215` | Single primary filled CTA per view |
| `--brand` / `--brand-soft` | `#1b4d8e` / `#e8eff9` | `#7aa8ff` / `#182336` | Accent links, active indicators, charts |
| `--positive` | `#047857` | `#34d399` | High conviction, passed tests, healthy LTV:CAC |
| `--warning` | `#92400e` | `#fbbf24` | Medium score, supply caution, assumptions |
| `--negative` | `#b91c1c` | `#f87171` | Low score, top risk, failed tests |

## 2. Typography

- **Primary family:** `@fontsource-variable/geist` (self-hosted, zero FOUT) for headings, UI, prose, and metrics.
- **Data/code family:** `IBM Plex Mono` strictly for sizing formulas (`buyers × price × frequency`), API key env names, keyboard shortcuts, and month indices (`M12`).
- **Fixed Operate scale:** H1 `28–32px` (Pitch Lab `30–38px`), H2 `16–17px`, H3 `14px`, body `14px` (`1.5` line-height, `65–75ch` max), captions `12–12.5px`. Sentence case everywhere; no uppercase tracked eyebrows.
- **Inputs on mobile:** `16px` (`text-base sm:text-[13.5px]`) to prevent iOS Safari auto-zoom.
- **Numbers:** `tabular-nums` (`class="tabular"`) on every metric, table column, slider box, and score.

## 3. Information Architecture (One Job Per Screen)

- **Top navigation (`HeaderBar`, 56px desktop, +44px row mobile):** `Pitch Lab` · `Dossier` · `Compare` (when `≥ 2` saved). Utility cluster: `Saved`, `Export`, `API keys`, `Theme`.
- **Dossier 4-tab structure (single `<h1>` in masthead):**
  1. **Verdict** — Executive thesis + KPI strip + Score dial · What breaks first ↔ Validation tests · Six-pillar viability radar · Idea anatomy & assumptions.
  2. **Market** — Demand & supply equilibrium (top-aligned 3-column ruled ledger) · Bottom-up TAM/SAM/SOM (formula + confidence) ↔ Buyer persona · Competitive landscape table · Citations ↔ Evidence discipline.
  3. **Economics** — 4-metric KPI ledger · Model assumptions (composite fixed-width inputs) ↔ 24-month Cash/MRR chart + 5-milestone table · Year-1 Bear/Base/Bull bars · Collapsible detailed COGS & analyst projections.
  4. **Coach** — Sticky compact dossier context rail ↔ Conversation thread with 2×2 starter grid in empty state, quick chips during chat, and safe Markdown rendering.

## 4. Layout, Alignment & Elevation Rules

- **Elevation declared once:**
  - `.vl-sheet` — flat hairline border (`1px solid var(--border)`), `14px` radius, zero blur shadow.
  - `.vl-plane` — tonal recess (`var(--raised)`), `10px` radius, zero competing border.
  - `.vl-popover` — menus/modals/toasts using `--shadow-popover` and subtle `var(--rule)` edge.
- **Equal-height paired rows:** Every side-by-side grid row uses `lg:items-stretch` with `flex flex-col` inside sheets so cards end on one clean horizontal baseline — never floating voids or lopsided bottoms.
- **Composite numeric inputs:** Prefix/suffix symbols (`$`, `%`, `/mo`) sit *inside* fixed-width `.vl-input-group` controls so all stacked rows share one razor-sharp right edge.
- **No nested boxes:** Group with space, tonal planes, and single hairline dividers (`divide-y` / `divide-x`), never card-inside-card-inside-card.
- **Radii:** `6px` small tags/inputs · `8px` buttons/controls · `10px` inner planes · `14px` top-level sheets/modals.
- **Container & scroll:** `max-width: 1160px`, centered, `overflow-x: clip` on `html`/`body`, `scroll-padding-block-start` matching sticky header height, `overscroll-behavior: contain` on scrollable overlays/threads.

## 5. Motion & States

- **Press feedback:** `.vl-press` scales to `0.96` over `140ms` (`cubic-bezier(0.2, 0, 0, 1)`), disabled buttons excluded.
- **State changes:** `150–200ms` transitions on named properties only (never `transition: all`). Progress/score bars animate `transform: scaleX()` (never `width`).
- **Reduced motion:** `<MotionConfig reducedMotion="user">` plus CSS `@media (prefers-reduced-motion: reduce)`.
- **Theme switch:** `.theme-switching` suppresses transitions for one frame to prevent smear.
