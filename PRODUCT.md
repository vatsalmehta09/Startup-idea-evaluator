# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Solo founders, product builders, students, and early-stage investors who want to stress-test a rough startup pitch before committing engineering time or capital.

## Product Purpose

VentureLens turns a plain-English startup idea into a structured investment-committee (IC) diligence dossier covering idea anatomy, demand-supply equilibrium, bottom-up market sizing, interactive unit economics, competitive reality, pre-mortem rejection risks, and actionable validation tests.

## Positioning

Instead of outputting a generic chat reply or single unverified score, VentureLens models two-sided demand vs. supply constraints, forces bottom-up TAM/SAM/SOM formulas with confidence ratings and explicit assumptions, pairs the verdict with an interactive 24-month cash/MRR simulator, and tracks real validation tests.

## Operating Context

Users run quick triage passes (`1` AI call, zero search fees) to iterate rough ideas, run deep-dive passes with web search grounding for finalists, stress-test pivots with the Coach, compare saved ventures side by side, and export printable IC memos (HTML/PDF, Markdown, JSON).

## Capabilities and Constraints

- **Stack:** React 19 + TypeScript + Vite 8 + Tailwind v4 + `@base-ui/react` / shadcn + `motion` frontend (`frontend/`) talking to FastAPI (`app/main.py`: `/api/health`, `/api/evaluate/stream`, `/api/evaluate`, `/api/followup`).
- **Business model neutrality:** The pitch form must default to `"Auto (let analyst decide)"` and send `""` to the API so ideas are never silently biased toward B2B SaaS.
- **Backward compatibility:** Older saved `localStorage` reports store `market_analysis.market_summary.market_size` as a plain string; the UI must keep rendering both plain strings and structured `{ tam, sam, som, method, confidence }` objects.
- **Error honesty:** Agent responses may be `{ error, raw_response }`; report views must surface incomplete sections visibly instead of hiding panels.
- **Client storage:** History (up to 10 runs) and theme persist in `localStorage` (`venturelens_history_v1`, `venturelens_theme`). Session API key overrides (`X-Gemini-Key`, `X-Serpapi-Key`) stay strictly in memory.
- **Overlays & accessibility:** Undo toast and dialogs must sit outside any `inert` region.

## Brand Commitments

- **Name:** VentureLens.
- **Mark:** Geometric aperture symbol (`frontend/public/brand/`, `favicon.svg`).
- **Voice:** Direct, plain English, analytical, sentence case, zero marketing hype or invented metrics.

## Evidence on Hand

- Built-in sample evaluation (`frontend/src/sampleReport.ts`: same-day photo booking marketplace) clearly labeled as a sample dossier.
- Live backend evaluations attach verified search citations (`sources`) separate from model estimates (`evidence_notes.estimated_by_model`).

## Product Principles

1. **Verdict first, depth on demand:** Lead with the bottom line, top risk, and next cheap tests; give market research, financial modeling, and pivot coaching each their own clean tab.
2. **Show the math and assumptions:** Surface formulas (`buyers × price × frequency`), confidence ratings, and analyst assumptions transparently.
3. **Separate evidence from guesses:** Visually distinguish search-backed facts from modeled estimates.
4. **Stay calm and scannable:** One clear job per view, aligned grids, consistent controls, and printable IC-grade output.

## Accessibility & Inclusion

- WCAG 2.1 AA text contrast (`≥ 4.5:1`) in both light and dark themes.
- WCAG 1.4.11 non-text border contrast (`≥ 3.0:1`) for `--control` against both `--surface` and `--raised`.
- Full keyboard navigation, visible `:focus-visible` rings, skip-to-content link, `prefers-reduced-motion` support, and `≥ 16px` mobile inputs to avoid forced zoom.
