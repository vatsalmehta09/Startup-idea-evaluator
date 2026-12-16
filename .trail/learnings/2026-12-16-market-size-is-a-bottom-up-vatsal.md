---
title: "Market size is a bottom-up TAM/SAM/SOM object, and the UI must still accept the old string form"
author: Vatsal_mehta
date: 2026-12-16
branch: feat/demand-supply-analysis
cost: { minutes: 9, tokens: 303173 }
id: l-95bb681a
scope: repo
status: active
src: agent
touches:
  - crew/agents.py
  - tests/test_evaluator.py
  - frontend/src/types.ts
  - frontend/src/sampleReport.ts
  - frontend/src/App.tsx
  - app/main.py
---

## Decided
- The market agent returns `market_summary.market_size` as `{tam, sam, som, method, confidence}` instead of one free-text number, because single top-down figures were unverifiable. `method` must show buyers x price x frequency and mark each input as search-backed or estimated.
- Vague ideas: the model states its interpretation and lists `idea_understanding.key_assumptions` rather than silently filling gaps.
## Watch out
- Reports saved in browser localStorage before this change hold `market_size` as a plain string. The frontend only renders the TAM/SAM/SOM strip when it is an object and otherwise leaves the string inside the generic market summary; keep both paths.
In the code: `crew/agents.py` (MARKET_SYSTEM_PROMPT, market_agent schema), `frontend/src/types.ts` (MarketSize, `market_size?: MarketSize | string`), `frontend/src/App.tsx` (marketSize / marketRemainder).
