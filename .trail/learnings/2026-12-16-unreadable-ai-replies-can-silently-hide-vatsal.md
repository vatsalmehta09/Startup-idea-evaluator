---
title: "Unreadable AI replies can silently hide report sections, so flag them"
author: Vatsal_mehta
date: 2026-12-16
standing: true
id: l-eb9fab49
scope: repo
status: active
src: init-sessions
---

## Watch out
- When the model returned bad JSON, the backend stored an error object and the overview dropped the idea breakdown card without saying anything.
- In the code: Agent output may be `{error, raw_response}` instead of the schema. Any new section in `App.tsx` must check for it and show the failure banner, not hide.

_From past Claude sessions here, Dec 16._
