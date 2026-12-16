---
title: "Deepen idea analysis by adding fields, not rewriting or renaming them"
author: Vatsal_mehta
date: 2026-12-16
standing: true
id: l-b81803ac
scope: repo
status: active
src: init-sessions
touches:
  - crew/agents.py
  - "crew/agents.py#market_agent"
---

## Decided
- The existing prompts and screens already covered idea, demand and supply, so a rebuild was judged unjustified and renaming fields would break the screens.
- In the code: Extend the existing JSON objects in `market_agent` / `MARKET_SYSTEM_PROMPT` (`crew/agents.py`) additively, then check that `frontend` `App.tsx` renders the new fields.

_From past Claude sessions here, Dec 16._
