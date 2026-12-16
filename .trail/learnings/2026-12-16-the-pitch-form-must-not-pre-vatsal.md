---
title: "The pitch form must not pre-pick a business model, and input borders stay at 3:1 contrast"
author: Vatsal_mehta
date: 2026-12-16
branch: feat/demand-supply-analysis
cost: { minutes: 11, tokens: 161166 }
id: l-e259bf83
scope: repo
status: active
src: agent
touches:
  - ".gemini/settings.json"
  - ".kiro/settings/mcp.json"
  - ".kiro/steering/trail.md"
  - AGENTS.md
  - GEMINI.md
  - opencode.json
  - README.md
  - app.py
---

## Decided
- The business-model dropdown defaults to "Not sure, let the analyst decide", which is sent to the API as an empty string. A preset like "B2B SaaS" silently biased every analysis: a student tiffin service was submitted as SaaS without the user noticing.
- The `--control` token (input and button borders) is kept at >=3:1 against `--surface` in both themes (WCAG 1.4.11). The old values were about 1.6:1, so fields were barely visible as fields.
## Watch out
- Lightening `--control` back for a "softer" look reintroduces the contrast failure; check both themes.
- The mobile nav relies on `inert` on the right column while it is open; anything that must stay usable then (like the undo toast) has to live outside that column.
In the code: `frontend/src/App.tsx` (NOT_SURE, handleEvaluate business_model, mobile menu effect, undo toast), `frontend/src/index.css` (`--control` light #8a8d91, dark #6b6b73).
