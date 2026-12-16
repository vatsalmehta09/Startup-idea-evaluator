---
title: "For vague ideas, state the chosen reading and assumptions instead of guessing silently"
author: Vatsal_mehta
date: 2026-12-16
standing: true
id: l-ae18f924
scope: repo
status: active
src: init-sessions
touches:
  - crew/agents.py
---

## Decided
- Nothing told the model what to do with a one-line idea, so it could invent details unnoticed.
- In the code: Keep the rule in `MARKET_SYSTEM_PROMPT` (`crew/agents.py`): pick the most plausible interpretation, state it, list every assumption in `idea_understanding.key_assumptions`.

_From past Claude sessions here, Dec 16._
