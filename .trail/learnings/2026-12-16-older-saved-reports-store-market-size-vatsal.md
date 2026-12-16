---
title: "Older saved reports store market size as text, so keep displaying both"
author: Vatsal_mehta
date: 2026-12-16
standing: true
id: l-80a5bb30
scope: repo
status: active
src: init-sessions
touches:
  - crew/agents.py
---

## Watch out
- Market size changed from a plain string to a structured TAM/SAM/SOM breakdown, while previously saved reports still hold the string.
- In the code: `market_size` is now `{tam, sam, som, method, confidence}` from the prompt in `crew/agents.py`. `frontend` `App.tsx` must still render a string value.

_From past Claude sessions here, Dec 16._
