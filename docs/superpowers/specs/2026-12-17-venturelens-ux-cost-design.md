# VentureLens UX Simplification, Cost Optimization & IC Memo Design Spec

**Date:** 2026-12-17  
**Status:** Approved for autonomous execution  
**Scope:** Backend Cost/Speed Engine + SSE Streaming (`crew/agents.py`, `app/main.py`) and Frontend Studio UX Overhaul (`frontend/`)

---

## 1. Problem Statement
1. **Confusing First-Time UX & Chrome Overload:** Landing opens directly onto a sample dossier with a warning banner, competing pitch buttons, 6 fragmented sidebar tabs, duplicated analytics between Overview and sub-tabs, and dense forms/jargon upfront.
2. **Unbounded API Cost & Silent Waits:** Every run fires up to 3 uncached SerpAPI requests (or Google Search grounding) and 3 full Gemini calls with verbose JSON context re-ingestion while FastAPI blocks silently until completion.
3. **Developer-Grade Report Exports:** Both Python and TypeScript Markdown/HTML exports dump raw `json.dumps` inside `<pre>` blocks rather than a printable investor memo.

---

## 2. Backend Design (`crew/agents.py`, `app/main.py`)

### 2.1 2-Tier Evaluation Depth (`depth: "quick" | "deep"`, default `"deep"`)
- **`"quick"` (`Quick Triage`):** Runs 1 consolidated Gemini JSON call with `use_google_search=False` and `0` SerpAPI calls, returning the standard `EvaluationReport` keys (`market_analysis`, `financial_analysis`, `advisor`, `viability_score`, `viability_label`, `sources: []`). Marks `evidence_notes` clearly as model estimates.
- **`"deep"` (`Full Deep-Dive`):** Runs cached/live `_gather_market_signals`, parallel `market_agent` + `financial_agent`, and compacted `advisor_agent`.

### 2.2 24h Search Signal Cache (`_gather_market_signals`)
- Thread-safe (`threading.Lock`) cache storing normalized SerpAPI query bundles keyed by SHA-256 of `(idea_q, market_q, comp_seed)` in JSON (`VENTURELENS_CACHE_PATH` or `tempfile.gettempdir()/venturelens_signals_cache.json`) with `86400s` TTL.
- Bypassable via `bypass_cache: bool = False`.
- Never caches failed/empty results or unkeyed Gemini-grounding fallback markers.

### 2.3 Context Pruning & Token Telemetry
- `_compact_market_summary` and `_compact_financial_summary` retain essential thesis, constraint, market size, competitor, and unit-economics keys for `advisor_agent` synthesis and `ask_followup` chat, pruning raw prose bloat.
- `_extract_usage` aggregates `usageMetadata` across Gemini responses into `report["evaluation_meta"]`: `{depth, cached_signals, gemini_calls, serpapi_calls, prompt_tokens, output_tokens, total_tokens}`.

### 2.4 Streaming Endpoint (`POST /evaluate/stream`)
- Leaves blocking `POST /evaluate` unchanged.
- `IdeaIn` adds optional `depth: str = "deep"` and `bypass_cache: bool = False`.
- `POST /evaluate/stream` uses a worker thread + `queue.Queue` bridging `evaluate_startup_idea(..., on_progress=...)` into `text/event-stream` SSE events (`progress`, `complete`, `error`).

---

## 3. Frontend & IC Memo UX Design (`frontend/`)

### 3.1 Calm Centered Studio Shell (No Left Sidebar)
- Single sticky 56px top header:
  - Left: `Prism Aperture` logo + `VentureLens` (returns cleanly to Prompt Home or current dossier).
  - Right: `Saved Ideas (N)` popover (load, delete/clear with undo, open Compare modal), `Export Memo` menu (`Preview IC Memo`, `HTML`, `Markdown`, `JSON`), `API Keys` status popover (`Engine ready`), `Light/Dark` toggle, and `+ New Idea` action.

### 3.2 Natural User Journey
1. **Pitch Prompt Home (Default Landing when no user evaluation is active):**
   - Centered 740px card with 1 clear prompt box, 3 one-click example chips, `Quick Triage` vs `Full Deep-Dive` switch, and collapsed *Optional details* (`stage`, `business_model` defaulting to `NOT_SURE`, `target_market`, `competitors`, `extra_info`, `bypass_cache`).
   - Quiet `"Peek at sample dossier →"` link (eliminates fake warning banner on launch).
2. **Live Streaming Progress:**
   - Consumes `/api/evaluate/stream` (with fallback to `/api/evaluate`) and illuminates live step progress cleanly.
3. **3 Plain-English Report Tabs (`1040px` centered canvas):**
   - **`1. Verdict & Next Steps`:** Plain-English explanation + Conviction Gauge, `#1 Rejection Risk` + Unit Economics key snapshot, interactive `Validation Playbook` with `$0` live **De-Risked Progress Bar**, and `6-Axis Viability Profile`.
   - **`2. Market & Money`:** Streamlined `DemandSupplyDiagram` (with progressive-disclosure deep-details toggle), `SimulatorPanel` (7 sliders + `$0` *"Solve Month-12 Break-Even"* helper), and `MarketView` (`TAM/SAM/SOM`, competitors, verified sources).
   - **`3. Pivot Coach`:** Conversational follow-up studio with actionable pivot prompts and 1-click push back to Prompt Editor.

### 3.3 Branded IC Memo & In-App Preview (`crew/agents.py`, `frontend/src/lib/memoExport.ts`, `MemoPreviewModal.tsx`)
- Replaces raw JSON `<pre>` blocks in both Python (`format_report_html` / `format_report_markdown`) and TypeScript (`buildPrintableHtml` / `buildMarkdownReport`) with structured, XSS-escaped **VentureLens IC Memos**.
- In-app `MemoPreviewModal` allows instant reading, **`Print / Save PDF`**, **`Download HTML`**, and **`Download Markdown`** at `$0` API cost.

---

## 4. Compatibility & Constraints Preserved
- `business_model` defaults to `NOT_SURE` (`""` to backend).
- `--control` light/dark contrast tokens (`>= 3:1`) preserved.
- Incomplete AI response failure banner remains visible when `error` exists on any analysis section.
- `market_size` handles both structured `{tam, sam, som, method, confidence}` objects and legacy string values cleanly.
