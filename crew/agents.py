from concurrent.futures import ThreadPoolExecutor
import hashlib
import html
import json
import math
import os
from pathlib import Path
import re
import tempfile
import threading
import time
from typing import Any, Callable, Dict, List, Optional
from urllib.parse import urlparse
from dotenv import load_dotenv
import requests

load_dotenv()

GEMINI_MODEL = "gemini-2.5-flash"
GEMINI_URL = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"
SERPAPI_URL = "https://serpapi.com/search.json"
SIGNALS_CACHE_TTL_SEC = 86400
_CACHE_LOCK = threading.Lock()
_MEMORY_SIGNAL_CACHE: Dict[str, Dict[str, Any]] = {}

MARKET_SYSTEM_PROMPT = """You are an Institutional Market & Supply-Demand Research Analyst evaluating early-stage and growth startups across every sector (B2B SaaS, Marketplaces, Consumer Apps, AI/APIs, FinTech, Healthcare, Hardware, Commerce, Services).

ANALYTICAL MANDATE:
Before sizing markets or listing competitors, demonstrate complete first-principles comprehension of the startup:
1. IDEA UNDERSTANDING ("what it is, what it solves, where it fits"):
   - First explain the idea in 2-3 plain-English sentences a non-expert understands (no jargon, no acronyms).
   - If the idea is vague or underspecified, choose the most plausible interpretation, state it, and list every assumption you made in `key_assumptions`. Never silently fill gaps.
   - Explain the exact end-to-end product/service mechanism (input -> core workflow/matching -> output delivered), the core value proposition, and the revenue logic (who pays, for what, how often).
   - Identify the specific customer pain/inefficiency, current workaround (status quo), and measurable cost of inaction.
   - Classify the exact primary industry, sub-vertical wedge, buyer vs. end-user persona, and "Why Now" catalyst (technological, regulatory, or behavioral shift).
2. DEMAND DYNAMICS (Who buys, why, when, and how often):
   - Analyze pull vs. push demand, urgency, usage/purchase frequency, triggers that initiate spend, realistic willingness to pay, acquisition channels, switching barriers, and churn risks.
   - Cite observable demand evidence (competitor traction, review complaints, pricing pages, search interest) and name the substitutes customers would use instead.
3. SUPPLY & FULFILLMENT DYNAMICS (What delivers the value and what constrains capacity):
   - Adapt cleanly to the business model:
     * Marketplaces / Services: vendor/provider onboarding incentives, take-rate vs. payout satisfaction, geographic/time-window density, quality variance, and disintermediation/leakage off-platform.
     * SaaS / AI / APIs: model inference/compute/GPU COGS, third-party API dependency, data licensing/moats, human-in-the-loop QA bottlenecks, and margin compression at high usage.
     * Commerce / Hardware / Physical: sourcing, inventory working capital, lead times, logistics/returns, and compliance.
   - Identify minimum viable supply density (cold start) and hard scaling bottlenecks.
4. DEMAND-SUPPLY BALANCE:
   - Diagnose the primary binding constraint ("Demand-constrained", "Supply-constrained", "Two-sided cold start", or "Trust/Distribution-constrained").
   - Explain how growth on one side breaks or strains the other side (e.g., stockouts/latency spikes vs. idle supply churn), and name the core operational throughput metric connecting supply to demand.
5. MARKET SIZING:
   - Size bottom-up: TAM / SAM / SOM = reachable buyers x price x purchase frequency. Show the formula in `method` and mark each input as search-backed or estimated. Never quote a top-down analyst number without that derivation.

EVIDENCE & OUTPUT RULES:
- Ground factual claims, competitors, and pricing in provided web search results or Google Search grounding whenever present.
- NEVER invent URLs, fake citations, or unverified market statistics; explicitly separate search-backed facts from model estimates inside `evidence_notes`.
- Return strictly valid JSON matching the requested schema without markdown wrapper noise."""

FINANCIAL_SYSTEM_PROMPT = """You are a Startup Financial Analyst & Unit-Economics Strategist. You translate a startup's business model, market pricing benchmarks, and supply/fulfillment reality into disciplined, stage-calibrated unit economics and cashflow projections.

ANALYTICAL MANDATE:
1. Calibrate every assumption to the startup's STAGE, BUSINESS MODEL, DEMAND triggers, and SUPPLY/FULFILLMENT cost structure:
   - Marketplaces: account for take-rate % on GMV (do not confuse GMV with net revenue), blended buyer + supplier acquisition load, payout/refund/support drag, and fill-rate constraints.
   - AI Tools / APIs: explicitly factor LLM inference/GPU/API variable COGS into `gross_margin_pct` (rarely >85% for heavy inference workflows) and realistic PLG vs. outbound enterprise CAC.
   - B2B SaaS / Consumer / Services: align ACV/ARPU, churn, onboarding/implementation burn, and cash collection lag with real competitor pricing benchmarks if available.
2. Anchor `unit_economics_seed` strictly to realistic numeric values that power an interactive 24-month cashflow simulator. Explain the exact pricing/margin/CAC assumptions and how supply costs affect margins in `unit_economics_seed.pricing_rationale` and `evidence_notes`.
3. Never produce ungrounded fantasy hockey-sticks; show clear Bear, Base, and Bull operating drivers.

Return strictly valid JSON matching the requested schema."""

ADVISOR_SYSTEM_PROMPT = """You are a Critical Early-Stage Venture Partner & Pre-Mortem Advisor with 15+ years across B2B, Marketplaces, Consumer, and Deep Tech. Your job is NOT to flatter founders—your job is to uncover truth, explain clearly whether Demand and Supply can align profitably, pinpoint the #1 reason an investment committee would reject the pitch today, and design cheap falsifiable tests.

ANALYTICAL MANDATE:
1. Synthesize the Market, Demand-Supply Balance, and Financial outputs into a decisive `venture_thesis` summarizing what the company truly does, its sharpest wedge, and whether its binding constraint (demand, supply, distribution, or unit economics) is solvable.
2. Identify the single fatal `first_rejection_risk` (be specific—e.g. cold-start liquidity failure, CAC exceeding gross-margin LTV, incumbent workflow lock-in, regulatory gate) and state exact quantitative evidence needed to disprove it.
3. Design 3 low-cost, fast `validation_experiments` (target <$500, <14 days) specifically testing BOTH demand willingness-to-pay AND supply/fulfillment feasibility, each with a measurable metric and explicit numeric pass threshold.
4. Score `viability_assessment.viability_score` fairly on a strict 0.0 to 10.0 scale (never inflate mediocre ideas above 7.0), with clear subscores across `market_opportunity`, `competitive_advantage`, `demand_supply_fit`, `financial_feasibility`, `execution_risk`, and `market_timing`.

Return strictly valid JSON matching the requested schema."""

FOLLOWUP_SYSTEM_PROMPT = """You are a Concise, First-Principles Startup Coach helping a founder stress-test assumptions, pressure-test demand and supply bottlenecks, or evaluate pricing and segment pivots.

RULES:
- Ground every response in the evaluated venture dossier (product mechanism, market category, demand drivers, supply constraints, first rejection risk, and unit economics).
- Explicitly separate facts observed in the dossier/search sources from estimates or new hypotheses.
- When a founder proposes a pivot (new customer segment, pricing tier, supply model, or geography), trace second-order effects on Demand (WTP, CAC, sales cycle), Supply (fulfillment cost, capacity, margin), and Runway/LTV:CAC, and end with one concrete test or metric to validate the pivot."""

QUICK_TRIAGE_SYSTEM_PROMPT = """You are VentureLens's Fast-Pass Venture Diligence Analyst. In a single crisp JSON response, evaluate the startup across Idea Comprehension, Demand-Supply Equilibrium, Unit Economics, Pre-Mortem Rejection Risk, and 3 low-cost validation tests.

RULES:
- First explain the idea in 2 plain-English sentences; if vague, state chosen reading and assumptions in `market_analysis.idea_understanding.key_assumptions`.
- Derive bottom-up `tam/sam/som` in `market_analysis.market_summary.market_size` and mark claims cleanly in `evidence_notes` (no fabricated URLs).
- Calibrate `financial_analysis.unit_economics_seed` to stage and business model.
- Identify the single fatal `advisor.first_rejection_risk`, 3 <$500 Demand/Supply `advisor.validation_experiments`, and honest 0.0-10.0 `advisor.viability_assessment`.
Return strictly valid JSON with top-level keys `market_analysis`, `financial_analysis`, and `advisor`."""


def _gemini_generate(
    prompt: str,
    retries: int = 5,
    backoff_factor: int = 2,
    json_mode: bool = False,
    timeout: int = 60,
    use_google_search: bool = False,
    api_key: Optional[str] = None,
    system_instruction: Optional[str] = None,
) -> Dict[str, Any]:
    """Call Gemini API with timeout, exponential backoff, optional system prompt, JSON mode or search grounding."""
    load_dotenv()
    resolved_key = (api_key or "").strip() or os.environ.get("GEMINI_API_KEY")
    if not resolved_key:
        raise EnvironmentError("Please set GEMINI_API_KEY environment variable.")

    config: Dict[str, Any] = {"temperature": 0.2, "topP": 0.8, "topK": 40}
    if json_mode and not use_google_search:
        config["responseMimeType"] = "application/json"

    payload: Dict[str, Any] = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": config,
    }
    if system_instruction and system_instruction.strip():
        payload["systemInstruction"] = {"parts": [{"text": system_instruction.strip()}]}
    if use_google_search:
        payload["tools"] = [{"google_search": {}}]

    headers = {"Content-Type": "application/json", "x-goog-api-key": resolved_key}

    last_err = None
    attempts = max(1, retries)
    for attempt in range(attempts):
        try:
            resp = requests.post(GEMINI_URL, headers=headers, json=payload, timeout=timeout)
        except requests.RequestException as exc:
            last_err = str(exc)
            if attempt < attempts - 1:
                time.sleep(backoff_factor ** attempt)
                continue
            raise RuntimeError(f"Gemini API request failed after {attempts} attempts: {last_err}") from exc

        if resp.status_code == 200:
            return resp.json()

        last_err = f"{resp.status_code} {resp.text}"
        if resp.status_code in (429, 500, 502, 503, 504) and attempt < attempts - 1:
            time.sleep(backoff_factor ** attempt)
            continue

        raise RuntimeError(f"Gemini API error: {resp.status_code}\n{resp.text}")

    raise RuntimeError(f"Gemini API failed after {attempts} retries (last: {last_err})")


def _extract_gemini_text(resp: Any) -> str:
    if isinstance(resp, dict) and "candidates" in resp:
        try:
            parts = resp["candidates"][0]["content"].get("parts", [])
            return "".join(p.get("text", "") for p in parts if isinstance(p, dict))
        except (IndexError, KeyError, TypeError, AttributeError):
            return ""
    return str(resp)


def _extract_grounding_sources(resp: Any) -> List[Dict[str, str]]:
    if not isinstance(resp, dict):
        return []
    try:
        chunks = resp["candidates"][0].get("groundingMetadata", {}).get("groundingChunks", [])
    except (IndexError, KeyError, TypeError, AttributeError):
        return []

    sources = []
    for chunk in chunks:
        web = chunk.get("web") if isinstance(chunk, dict) else None
        if isinstance(web, dict) and web.get("uri"):
            sources.append({"title": web.get("title") or web["uri"], "link": web["uri"]})
    return sources


def _extract_usage(responses: List[Any]) -> Dict[str, int]:
    prompt_t = 0
    out_t = 0
    total_t = 0
    for resp in responses:
        if not isinstance(resp, dict):
            continue
        meta = resp.get("usageMetadata")
        if not isinstance(meta, dict):
            continue
        p = int(meta.get("promptTokenCount") or 0)
        c = int(meta.get("candidatesTokenCount") or 0)
        t = int(meta.get("totalTokenCount") or (p + c))
        prompt_t += p
        out_t += c
        total_t += t
    return {"prompt_tokens": prompt_t, "output_tokens": out_t, "total_tokens": total_t}


def _cache_file_path() -> Path:
    custom = (os.environ.get("VENTURELENS_CACHE_PATH") or "").strip()
    return Path(custom) if custom else Path(tempfile.gettempdir()) / "venturelens_signals_cache.json"


def clear_signals_cache() -> None:
    """Clear both in-memory and on-disk search signal cache entries."""
    with _CACHE_LOCK:
        _MEMORY_SIGNAL_CACHE.clear()
        path = _cache_file_path()
        try:
            if path.exists():
                path.unlink()
        except OSError:
            pass


def _signal_cache_key(*parts: str) -> str:
    joined = "|".join((p or "").strip().lower() for p in parts)
    return hashlib.sha256(joined.encode("utf-8")).hexdigest()


def _load_cached_signals(key: str) -> Optional[Dict[str, Any]]:
    now = time.time()
    with _CACHE_LOCK:
        entry = _MEMORY_SIGNAL_CACHE.get(key)
        if isinstance(entry, dict) and now - float(entry.get("ts", 0)) < SIGNALS_CACHE_TTL_SEC:
            return entry.get("data")
        path = _cache_file_path()
        if path.exists():
            try:
                disk = json.loads(path.read_text(encoding="utf-8"))
                if isinstance(disk, dict):
                    item = disk.get(key)
                    if isinstance(item, dict) and now - float(item.get("ts", 0)) < SIGNALS_CACHE_TTL_SEC:
                        _MEMORY_SIGNAL_CACHE[key] = item
                        return item.get("data")
            except (OSError, json.JSONDecodeError):
                pass
    return None


def _store_cached_signals(key: str, data: Dict[str, Any]) -> None:
    record = {"ts": time.time(), "data": data}
    with _CACHE_LOCK:
        _MEMORY_SIGNAL_CACHE[key] = record
        path = _cache_file_path()
        try:
            existing: Dict[str, Any] = {}
            if path.exists():
                loaded = json.loads(path.read_text(encoding="utf-8"))
                if isinstance(loaded, dict):
                    now = time.time()
                    existing = {k: v for k, v in loaded.items() if isinstance(v, dict) and now - float(v.get("ts", 0)) < SIGNALS_CACHE_TTL_SEC}
            existing[key] = record
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(existing, ensure_ascii=False), encoding="utf-8")
        except (OSError, TypeError, ValueError):
            pass


def _short_query(text: str, max_words: int = 8) -> str:
    words = re.findall(r"[A-Za-z0-9\-]+", text or "")
    return " ".join(words[:max_words])


def search_competitors(query: str, num_results: int = 5, api_key: Optional[str] = None) -> List[Dict[str, Any]]:
    """Query SerpAPI directly via requests; returns [] when SERPAPI_KEY is unset or fails."""
    load_dotenv()
    resolved_key = (api_key or "").strip() or os.environ.get("SERPAPI_KEY")
    if not resolved_key:
        return []

    try:
        resp = requests.get(
            SERPAPI_URL,
            params={"q": query, "num": num_results, "api_key": resolved_key},
            timeout=15,
        )
        resp.raise_for_status()
        data = resp.json()
        if "error" in data:
            return []
        return [
            {
                "title": r.get("title"),
                "link": r.get("link"),
                "snippet": r.get("snippet"),
            }
            for r in data.get("organic_results", [])
        ]
    except requests.RequestException:
        return []


def _gather_market_signals(
    context: Dict[str, Any],
    serpapi_key: Optional[str] = None,
    bypass_cache: bool = False,
) -> Dict[str, Any]:
    load_dotenv()
    resolved_key = (serpapi_key or "").strip() or os.environ.get("SERPAPI_KEY")
    if not resolved_key:
        return {
            "competitor_results": [],
            "trend_results": [],
            "pain_results": [],
            "use_gemini_grounding": True,
            "from_cache": False,
            "serpapi_calls": 0,
        }

    idea_q = _short_query(context.get("idea", ""), 8)
    market_q = _short_query(context.get("target_market", ""), 4)
    comp_seed = _short_query(context.get("competitors", ""), 4) or idea_q

    comp_query = f"{idea_q} {market_q} competitors pricing".strip()
    trend_query = f"{idea_q} {market_q} market size demand trends".strip()
    pain_query = f"{comp_seed} reviews complaints fulfillment supply pricing".strip()

    cache_key = _signal_cache_key(comp_query, trend_query, pain_query)
    if not bypass_cache:
        cached = _load_cached_signals(cache_key)
        if isinstance(cached, dict):
            return {
                **cached,
                "use_gemini_grounding": False,
                "from_cache": True,
                "serpapi_calls": 0,
            }

    with ThreadPoolExecutor(max_workers=3) as pool:
        comp_fut = pool.submit(search_competitors, comp_query, 5, resolved_key)
        trend_fut = pool.submit(search_competitors, trend_query, 4, resolved_key)
        pain_fut = pool.submit(search_competitors, pain_query, 4, resolved_key)
        bundle = {
            "competitor_results": comp_fut.result(),
            "trend_results": trend_fut.result(),
            "pain_results": pain_fut.result(),
        }

    if any(bundle.values()):
        _store_cached_signals(cache_key, bundle)

    return {
        **bundle,
        "use_gemini_grounding": False,
        "from_cache": False,
        "serpapi_calls": 3,
    }


def market_agent(context: Dict[str, Any], signals: Optional[Dict[str, Any]] = None, gemini_api_key: Optional[str] = None):
    signals = signals if signals is not None else _gather_market_signals(context)
    use_grounding = bool(signals.get("use_gemini_grounding"))
    prompt = f"""
ROLE HANDOFF: Market Analyst evaluating startup idea comprehension, market classification, demand drivers, supply constraints, and competition. Return valid JSON only.

STARTUP IDEA: {context['idea']}
STAGE: {context.get('stage') or 'Not specified'}
BUSINESS MODEL: {context.get('business_model') or 'Not specified'}
TARGET MARKET: {context.get('target_market') or 'Not specified'}
USER-LISTED COMPETITORS: {context.get('competitors') or 'None provided'}
EXTRA CONTEXT: {context.get('extra_info') or 'None'}
WEB COMPETITOR RESULTS: {json.dumps(signals.get('competitor_results', []), ensure_ascii=False)}
WEB MARKET/TREND RESULTS: {json.dumps(signals.get('trend_results', []), ensure_ascii=False)}
WEB CUSTOMER PAIN/SUPPLY SIGNALS: {json.dumps(signals.get('pain_results', []), ensure_ascii=False)}

Include these JSON keys:
1. idea_understanding: {{plain_english_explanation, what_it_does, problem_solved, current_workaround, value_proposition, revenue_logic, market_category, sub_vertical, buyer_vs_user, why_now, key_assumptions (list)}}
2. demand_dynamics: {{demand_type (Pull|Push|Hybrid), urgency (High|Medium|Low), frequency, buying_triggers (list), willingness_to_pay_signal, demand_evidence (list), substitutes (list), acquisition_channels (list), demand_risks (list)}}
3. supply_dynamics: {{fulfillment_mechanism, supply_sources (list), supplier_incentives_or_cogs, capacity_and_bottlenecks (list), cold_start_requirement, leakage_or_dependency_risk}}
4. demand_supply_balance: {{primary_constraint (Demand-constrained|Supply-constrained|Two-sided cold start|Trust/Distribution-constrained), constraint_explanation, equilibrium_mechanism, unit_throughput_metric}}
5. market_summary: {{market_size ({{tam, sam, som, method, confidence (High|Medium|Low)}}), market_trends (3-5 items), market_maturity (Early|Developing|Mature), growth_potential (High|Medium|Low + justification)}}
6. competitors: {{direct_competitors ([{{name, strengths, weaknesses}}]), indirect_competitors ([{{name, threat_level}}]), competitive_landscape}}
7. customer_segments: {{primary_segment ({{description, size, pain_points, willingness_to_pay}}), secondary_segments ([{{description, size}}])}}
8. market_opportunity: {{opportunity_size, barriers_to_entry, market_timing}}
9. evidence_notes: {{verified_from_search (facts grounded in web results with URLs), estimated_by_model (claims without direct search backing)}}

Do not invent citations or URLs not present in search results.
"""
    return _gemini_generate(
        prompt,
        json_mode=not use_grounding,
        use_google_search=use_grounding,
        api_key=gemini_api_key,
        system_instruction=MARKET_SYSTEM_PROMPT,
    )


def financial_agent(
    context: Dict[str, Any],
    gemini_api_key: Optional[str] = None,
    signals: Optional[Dict[str, Any]] = None,
):
    # ponytail: runs parallel to market_agent for 2x lower latency while sharing already-fetched competitor/supply search signals.
    competitor_signals = (signals or {}).get("competitor_results", [])
    supply_signals = (signals or {}).get("pain_results", [])
    prompt = f"""
ROLE HANDOFF: Financial Analyst calibrating unit economics, supply/COGS structure, and cashflow to stage, business model, and search signals. Return valid JSON only.

STARTUP IDEA: {context['idea']}
STAGE: {context.get('stage') or 'Not specified'}
BUSINESS MODEL: {context.get('business_model') or 'Not specified'}
TARGET MARKET: {context.get('target_market') or 'Not specified'}
KNOWN COMPETITORS: {context.get('competitors') or 'None provided'}
EXTRA CONTEXT: {context.get('extra_info') or 'None'}
WEB COMPETITOR PRICING SIGNALS: {json.dumps(competitor_signals, ensure_ascii=False)}
WEB SUPPLY/FULFILLMENT SIGNALS: {json.dumps(supply_signals, ensure_ascii=False)}

Include these JSON keys:
1. revenue_projection: {{revenue_model, pricing_strategy, monetization_unit, year_1 ({{revenue, customers, avg_revenue_per_customer, growth_rate}}), year_2 (...), year_3 (...), assumptions}}
2. scenarios: {{bear ({{year_1_revenue, key_driver}}), base ({{year_1_revenue, key_driver}}), bull ({{year_1_revenue, key_driver}})}}
3. unit_economics_seed: {{monthly_price (number USD), monthly_churn_pct (number 0-100), cac (number USD), gross_margin_pct (number 0-100), monthly_burn (number USD), starting_cash (number USD), new_customers_per_month (integer), pricing_rationale}}
4. supply_side_economics: {{variable_cogs_or_payout_structure, supply_acquisition_cost_estimate, capacity_limit_before_hiring_or_scale, working_capital_note}}
5. costs: {{operational_costs ({{year_1: {{personnel, technology, marketing, operations, total}}, year_2: ..., year_3: ...}}), one_time_costs ({{initial_setup, equipment, legal, total}}), cost_breakdown}}
6. breakeven_analysis: {{breakeven_month, breakeven_customers, key_metrics ({{customer_acquisition_cost, lifetime_value, lifetime_value_to_cac_ratio, gross_margin}})}}
7. funding_requirements: {{total_funding_needed, runway_months, breakdown ({{product_development, marketing, operations, working_capital}}), funding_recommendations}}
8. financial_risks: list of 2-3 {{risk, mitigation}}
9. evidence_notes: list clarifying which figures reflect competitor benchmarks vs. model estimates and naming the top unit-economics sensitivities.
"""
    return _gemini_generate(
        prompt,
        json_mode=True,
        api_key=gemini_api_key,
        system_instruction=FINANCIAL_SYSTEM_PROMPT,
    )


def _compact_market_summary(market_out: Any) -> Dict[str, Any]:
    """Keep high-signal market, demand/supply, and competitor fields to cut synthesis token bloat."""
    if not isinstance(market_out, dict):
        return {}
    ms = market_out.get("market_summary") if isinstance(market_out.get("market_summary"), dict) else {}
    comps = market_out.get("competitors") if isinstance(market_out.get("competitors"), dict) else {}
    return {
        k: v
        for k, v in {
            "idea_understanding": market_out.get("idea_understanding"),
            "demand_dynamics": market_out.get("demand_dynamics"),
            "supply_dynamics": market_out.get("supply_dynamics"),
            "demand_supply_balance": market_out.get("demand_supply_balance"),
            "market_size": ms.get("market_size"),
            "growth_potential": ms.get("growth_potential"),
            "direct_competitors": (comps.get("direct_competitors") or [])[:5],
            "error": market_out.get("error"),
        }.items()
        if v is not None
    }


def _compact_financial_summary(financial_out: Any) -> Dict[str, Any]:
    """Keep unit economics seed, scenarios, supply costs, and breakeven anchors."""
    if not isinstance(financial_out, dict):
        return {}
    return {
        k: v
        for k, v in {
            "unit_economics_seed": financial_out.get("unit_economics_seed"),
            "scenarios": financial_out.get("scenarios"),
            "supply_side_economics": financial_out.get("supply_side_economics"),
            "breakeven_analysis": financial_out.get("breakeven_analysis"),
            "funding_requirements": financial_out.get("funding_requirements"),
            "financial_risks": financial_out.get("financial_risks"),
            "error": financial_out.get("error"),
        }.items()
        if v is not None
    }


def _quick_triage_agent(context: Dict[str, Any], gemini_api_key: Optional[str] = None):
    prompt = f"""
SINGLE-PASS QUICK TRIAGE. Return valid JSON only matching {{market_analysis, financial_analysis, advisor}}.

STARTUP IDEA: {context['idea']}
STAGE: {context.get('stage') or 'Not specified'}
BUSINESS MODEL: {context.get('business_model') or 'Not specified'}
TARGET MARKET: {context.get('target_market') or 'Not specified'}
KNOWN COMPETITORS: {context.get('competitors') or 'None provided'}
EXTRA CONTEXT: {context.get('extra_info') or 'None'}

Required top-level JSON structure:
1. market_analysis: {{
   idea_understanding: {{plain_english_explanation, what_it_does, problem_solved, current_workaround, value_proposition, revenue_logic, market_category, sub_vertical, buyer_vs_user, why_now, key_assumptions (list)}},
   demand_dynamics: {{demand_type, urgency, frequency, buying_triggers (list), willingness_to_pay_signal, substitutes (list), demand_risks (list)}},
   supply_dynamics: {{fulfillment_mechanism, supply_sources (list), supplier_incentives_or_cogs, capacity_and_bottlenecks (list), cold_start_requirement}},
   demand_supply_balance: {{primary_constraint (Demand-constrained|Supply-constrained|Two-sided cold start|Trust/Distribution-constrained), constraint_explanation, equilibrium_mechanism, unit_throughput_metric}},
   market_summary: {{market_size: {{tam, sam, som, method, confidence}}, market_maturity, growth_potential}},
   competitors: {{direct_competitors ([{{name, strengths, weaknesses}}]), indirect_competitors ([{{name, threat_level}}])}},
   evidence_notes: {{estimated_by_model (list noting this was a quick single-pass estimate without live web search)}}
}}
2. financial_analysis: {{
   scenarios: {{bear ({{year_1_revenue, key_driver}}), base ({{year_1_revenue, key_driver}}), bull ({{year_1_revenue, key_driver}})}},
   unit_economics_seed: {{monthly_price (number), monthly_churn_pct (number), cac (number), gross_margin_pct (number), monthly_burn (number), starting_cash (number), new_customers_per_month (integer), pricing_rationale}},
   supply_side_economics: {{variable_cogs_or_payout_structure, supply_acquisition_cost_estimate}},
   breakeven_analysis: {{breakeven_month, breakeven_customers}}
}}
3. advisor: {{
   executive_summary: {{venture_thesis, strategic_position}},
   first_rejection_risk: {{primary_killer, why_it_kills, evidence_needed_to_disprove}},
   validation_experiments: [3 items of {{experiment, side_tested (Demand|Supply|Both), target_metric, pass_threshold}}],
   viability_assessment: {{viability_score (0.0-10.0), viability_label (High|Medium|Low), scoring_breakdown ({{market_opportunity, competitive_advantage, demand_supply_fit, financial_feasibility, execution_risk, market_timing}})}}
}}
"""
    return _gemini_generate(
        prompt,
        json_mode=True,
        use_google_search=False,
        api_key=gemini_api_key,
        system_instruction=QUICK_TRIAGE_SYSTEM_PROMPT,
    )


def advisor_agent(context: Dict[str, Any], gemini_api_key: Optional[str] = None):
    market_compact = _compact_market_summary(context.get("market_out"))
    financial_compact = _compact_financial_summary(context.get("financial_out"))
    prompt = f"""
ROLE HANDOFF: Startup Advisor synthesizing market understanding, demand-supply balance, and unit economics into an IC-grade verdict. Return valid JSON only.

STARTUP IDEA: {context['idea']}
STAGE: {context.get('stage') or 'Not specified'}
BUSINESS MODEL: {context.get('business_model') or 'Not specified'}
TARGET MARKET: {context.get('target_market') or 'Not specified'}
KNOWN COMPETITORS: {context.get('competitors') or 'None provided'}
EXTRA CONTEXT: {context.get('extra_info') or 'None'}
MARKET & DEMAND-SUPPLY SUMMARY: {json.dumps(market_compact, ensure_ascii=False)}
FINANCIAL SUMMARY: {json.dumps(financial_compact, ensure_ascii=False)}

Include these JSON keys:
1. executive_summary: {{venture_thesis, overall_assessment, key_opportunities, critical_challenges, strategic_position}}
2. first_rejection_risk: {{primary_killer, why_it_kills, evidence_needed_to_disprove}}
3. validation_experiments: list of 3 concrete low-cost experiments ({{experiment, side_tested (Demand|Supply|Both), target_metric, pass_threshold}})
4. risk_analysis: {{high_priority_risks, medium_priority_risks, risk_summary}}
5. strengths_weaknesses: {{key_strengths, key_weaknesses}}
6. recommendations: {{immediate_actions, strategic_recommendations, partnership_opportunities}}
7. viability_assessment: {{viability_score (number strictly on 0.0 to 10.0 scale), viability_label (High|Medium|Low), scoring_breakdown ({{market_opportunity, competitive_advantage, demand_supply_fit, financial_feasibility, execution_risk, market_timing}} each 0-10), key_success_factors, failure_risks}}
8. next_steps: {{immediate_priorities, milestones, funding_recommendations}}
9. market_positioning: {{unique_value_proposition, competitive_differentiation, target_customer_validation, go_to_market_strategy}}
"""
    return _gemini_generate(
        prompt,
        json_mode=True,
        api_key=gemini_api_key,
        system_instruction=ADVISOR_SYSTEM_PROMPT,
    )


def parse_gemini_response(resp: Any) -> Dict[str, Any]:
    if isinstance(resp, dict) and "candidates" not in resp:
        return resp

    text = _extract_gemini_text(resp)
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip(), flags=re.IGNORECASE)
    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass

    json_match = re.search(r"\{.*\}", cleaned, re.DOTALL)
    if json_match:
        try:
            parsed = json.loads(json_match.group())
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError:
            pass

    return {
        "error": "Failed to parse JSON response",
        "raw_response": text[:500] + "..." if len(text) > 500 else text,
        "summary": "Unable to parse structured response from AI model",
    }


def _normalize_score(value: Any) -> Optional[float]:
    if value is None or isinstance(value, bool):
        return None
    try:
        score = float(value)
    except (TypeError, ValueError):
        return None
    if 10.0 < score <= 100.0:
        score /= 10.0
    return round(max(0.0, min(10.0, score)), 1)


def _derive_label(score: Optional[float], provided: Any) -> Optional[str]:
    if isinstance(provided, str) and provided.strip():
        return provided.strip()
    if score is None:
        return None
    if score >= 7.5:
        return "High"
    if score >= 5.0:
        return "Medium"
    return "Low"


def _to_number(value: Any, default: float) -> float:
    if value is None or isinstance(value, bool):
        return default
    if isinstance(value, (int, float)):
        return float(value)
    match = re.search(r"-?\d+(?:\.\d+)?", str(value).replace(",", ""))
    return float(match.group()) if match else default


def extract_unit_economics_seed(report: Dict[str, Any]) -> Dict[str, Any]:
    """Safely extract slider defaults from LLM financial_analysis output."""
    fin = report.get("financial_analysis") if isinstance(report.get("financial_analysis"), dict) else {}
    seed = fin.get("unit_economics_seed") if isinstance(fin.get("unit_economics_seed"), dict) else {}
    breakeven = fin.get("breakeven_analysis") if isinstance(fin.get("breakeven_analysis"), dict) else {}
    metrics = breakeven.get("key_metrics") if isinstance(breakeven.get("key_metrics"), dict) else {}

    return {
        "monthly_price": max(1.0, round(_to_number(seed.get("monthly_price"), 29.0), 2)),
        "monthly_churn_pct": max(0.0, min(50.0, round(_to_number(seed.get("monthly_churn_pct"), 5.0), 1))),
        "cac": max(0.0, round(_to_number(seed.get("cac", metrics.get("customer_acquisition_cost")), 60.0), 2)),
        "gross_margin_pct": max(5.0, min(100.0, round(_to_number(seed.get("gross_margin_pct", metrics.get("gross_margin")), 80.0), 1))),
        "monthly_burn": max(0.0, round(_to_number(seed.get("monthly_burn"), 4000.0), 0)),
        "starting_cash": max(0.0, round(_to_number(seed.get("starting_cash"), 50000.0), 0)),
        "new_customers_per_month": max(1, int(round(_to_number(seed.get("new_customers_per_month"), 20)))),
    }


def compute_unit_economics(
    monthly_price: float,
    monthly_churn_pct: float,
    cac: float,
    monthly_burn: float,
    starting_cash: float = 0.0,
    new_customers_per_month: int = 20,
    gross_margin_pct: float = 80.0,
    months: int = 24,
) -> Dict[str, Any]:
    """Deterministically compute LTV, payback, break-even customers, and 24-month cashflow."""
    price = max(0.0, float(monthly_price))
    churn = max(0.0, min(100.0, float(monthly_churn_pct))) / 100.0
    cac_val = max(0.0, float(cac))
    burn = max(0.0, float(monthly_burn))
    cash = float(starting_cash)
    new_cust = max(0, int(new_customers_per_month))
    margin = max(0.0, min(100.0, float(gross_margin_pct))) / 100.0
    horizon = max(1, int(months))

    contrib = price * margin
    ltv_capped = churn == 0.0
    avg_lifetime = (1.0 / churn) if churn > 0.0 else 36.0
    ltv = round(contrib * avg_lifetime, 2)
    ltv_cac = round(ltv / cac_val, 2) if cac_val > 0.0 else None
    payback = round(cac_val / contrib, 1) if contrib > 0.0 else None
    breakeven_customers = math.ceil(burn / contrib) if contrib > 0.0 and burn > 0.0 else (0 if burn == 0.0 else None)

    active = 0.0
    series = []
    cashflow_positive_month = None
    runway_months = None
    for month in range(1, horizon + 1):
        active = active * (1.0 - churn) + new_cust
        mrr = active * price
        net = (mrr * margin) - burn - (new_cust * cac_val)
        cash += net
        if cashflow_positive_month is None and net >= 0.0:
            cashflow_positive_month = month
        if runway_months is None and starting_cash > 0.0 and cash <= 0.0:
            runway_months = month
        series.append({
            "month": month,
            "active_customers": round(active, 1),
            "mrr": round(mrr, 2),
            "net_cashflow": round(net, 2),
            "cash_balance": round(cash, 2),
        })

    return {
        "ltv": ltv,
        "ltv_capped_36m": ltv_capped,
        "ltv_cac_ratio": ltv_cac,
        "payback_months": payback,
        "breakeven_customers": breakeven_customers,
        "cashflow_positive_month": cashflow_positive_month,
        "runway_months": runway_months,
        "series": series,
    }


def ask_followup(
    report: Dict[str, Any],
    question: str,
    history: Optional[List[Dict[str, str]]] = None,
    gemini_api_key: Optional[str] = None,
) -> str:
    """Answer a follow-up pivot or stress-test question grounded in the existing evaluation report."""
    q = (question or "").strip()
    if not q:
        raise ValueError("Follow-up question cannot be empty.")

    advisor = report.get("advisor") if isinstance(report.get("advisor"), dict) else {}
    context = {
        "idea": report.get("idea"),
        "stage": report.get("stage"),
        "business_model": report.get("business_model"),
        "viability_score": report.get("viability_score"),
        "first_rejection_risk": advisor.get("first_rejection_risk"),
        "validation_experiments": advisor.get("validation_experiments"),
        "market_summary": _compact_market_summary(report.get("market_analysis")),
        "financial_summary": _compact_financial_summary(report.get("financial_analysis")),
    }
    recent = (history or [])[-6:]
    prompt = f"""
REPORT CONTEXT:
{json.dumps(context, ensure_ascii=False)}

RECENT CHAT:
{json.dumps(recent, ensure_ascii=False)}

FOUNDER QUESTION:
{q}
"""
    resp = _gemini_generate(
        prompt,
        json_mode=False,
        api_key=gemini_api_key,
        system_instruction=FOLLOWUP_SYSTEM_PROMPT,
    )
    return _extract_gemini_text(resp).strip()


# ponytail: prompt-driven dict schema + _normalize_score instead of duplicating 40+ Pydantic submodels; add Pydantic output validation if strict API contracts require it.
def merge_reports(market_out, financial_out, advisor_out, meta, sources=None):
    market_parsed = parse_gemini_response(market_out)
    financial_parsed = parse_gemini_response(financial_out)
    advisor_parsed = parse_gemini_response(advisor_out)

    viability = advisor_parsed.get("viability_assessment", {}) if isinstance(advisor_parsed, dict) else {}
    raw_score = viability.get("viability_score") if isinstance(viability, dict) else None
    if raw_score is None and isinstance(advisor_parsed, dict):
        raw_score = advisor_parsed.get("viability_score")

    score = _normalize_score(raw_score)
    provided_label = viability.get("viability_label") if isinstance(viability, dict) else None
    if not provided_label and isinstance(advisor_parsed, dict):
        provided_label = advisor_parsed.get("viability_label")
    label = _derive_label(score, provided_label)

    if isinstance(advisor_parsed, dict):
        if score is not None:
            advisor_parsed["viability_score"] = score
        if label is not None:
            advisor_parsed["viability_label"] = label
        if isinstance(viability, dict) and score is not None:
            viability["viability_score"] = score
            if label is not None:
                viability["viability_label"] = label

    return {
        "idea": meta["idea"],
        "stage": meta.get("stage", ""),
        "business_model": meta.get("business_model", ""),
        "target_market": meta.get("target_market", ""),
        "competitors": meta.get("competitors", ""),
        "extra_info": meta.get("extra_info", ""),
        "timestamp": meta.get("timestamp", int(time.time())),
        "sources": sources or [],
        "market_analysis": market_parsed,
        "financial_analysis": financial_parsed,
        "advisor": advisor_parsed,
        "viability_score": score,
        "viability_label": label,
    }


def _safe_http_url(url: Any) -> str:
    raw = str(url or "").strip()
    if not raw:
        return ""
    parsed = urlparse(raw)
    if parsed.scheme.lower() in ("http", "https") and parsed.netloc:
        return raw
    return ""


def _memo_fields(report: Dict[str, Any]) -> Dict[str, Any]:
    """Normalize shared summary fields used across clean Markdown and HTML IC memo exports."""
    score = report.get("viability_score")
    score_str = f"{score}/10 ({report.get('viability_label') or 'Unlabeled'})" if score is not None else "N/A"
    market = report.get("market_analysis") if isinstance(report.get("market_analysis"), dict) else {}
    idea_u = market.get("idea_understanding") if isinstance(market.get("idea_understanding"), dict) else {}
    ds_bal = market.get("demand_supply_balance") if isinstance(market.get("demand_supply_balance"), dict) else {}
    ms = market.get("market_summary") if isinstance(market.get("market_summary"), dict) else {}
    market_size = ms.get("market_size")
    comps = market.get("competitors") if isinstance(market.get("competitors"), dict) else {}
    direct_comps = comps.get("direct_competitors") if isinstance(comps.get("direct_competitors"), list) else []

    fin = report.get("financial_analysis") if isinstance(report.get("financial_analysis"), dict) else {}
    seed = extract_unit_economics_seed(report)
    sim = compute_unit_economics(
        monthly_price=seed["monthly_price"],
        monthly_churn_pct=seed["monthly_churn_pct"],
        cac=seed["cac"],
        monthly_burn=seed["monthly_burn"],
        starting_cash=seed["starting_cash"],
        new_customers_per_month=seed["new_customers_per_month"],
        gross_margin_pct=seed["gross_margin_pct"],
    )

    advisor = report.get("advisor") if isinstance(report.get("advisor"), dict) else {}
    exec_sum = advisor.get("executive_summary") if isinstance(advisor.get("executive_summary"), dict) else {}
    killer = advisor.get("first_rejection_risk") if isinstance(advisor.get("first_rejection_risk"), dict) else {}
    experiments = advisor.get("validation_experiments") if isinstance(advisor.get("validation_experiments"), list) else []
    viability = advisor.get("viability_assessment") if isinstance(advisor.get("viability_assessment"), dict) else {}
    breakdown = viability.get("scoring_breakdown") if isinstance(viability.get("scoring_breakdown"), dict) else {}

    sources = [
        {"title": str(s.get("title") or link), "link": link}
        for s in (report.get("sources") or [])
        if isinstance(s, dict) and (link := _safe_http_url(s.get("link")))
    ]
    return {
        "score_str": score_str,
        "plain_english": idea_u.get("plain_english_explanation") or idea_u.get("what_it_does") or "",
        "problem": idea_u.get("problem_solved") or "",
        "thesis": exec_sum.get("venture_thesis") or exec_sum.get("overall_assessment") or "",
        "ds_constraint": ds_bal.get("primary_constraint") or "",
        "ds_explanation": ds_bal.get("constraint_explanation") or "",
        "ds_throughput": ds_bal.get("unit_throughput_metric") or "",
        "market_size": market_size,
        "direct_comps": direct_comps,
        "seed": seed,
        "sim": sim,
        "fin_rationale": fin.get("unit_economics_seed", {}).get("pricing_rationale") if isinstance(fin.get("unit_economics_seed"), dict) else "",
        "killer": killer,
        "experiments": experiments,
        "breakdown": breakdown,
        "sources": sources,
    }


def format_report_markdown(report: Dict[str, Any]) -> str:
    """Render a clean, scannable Markdown IC memo without raw JSON blocks."""
    m = _memo_fields(report)
    lines = [
        "# VentureLens Evaluation Report",
        f"- **Idea:** {report.get('idea', '')}",
        f"- **Stage / Model:** {report.get('stage') or 'Unspecified'} / {report.get('business_model') or 'Unspecified'}",
        f"- **Target Market:** {report.get('target_market') or 'Not specified'}",
        f"- **Viability Score:** {m['score_str']}",
    ]
    if m["thesis"]:
        lines += ["", "## Executive Thesis", str(m["thesis"])]
    if m["plain_english"] or m["problem"]:
        lines += ["", "## Idea Summary"]
        if m["plain_english"]:
            lines.append(f"- **What it does:** {m['plain_english']}")
        if m["problem"]:
            lines.append(f"- **Problem solved:** {m['problem']}")
    if m["ds_constraint"] or m["ds_explanation"]:
        lines += ["", "## Demand & Supply Balance"]
        if m["ds_constraint"]:
            lines.append(f"- **Binding Constraint:** {m['ds_constraint']}")
        if m["ds_explanation"]:
            lines.append(f"- **Equilibrium:** {m['ds_explanation']}")
        if m["ds_throughput"]:
            lines.append(f"- **Throughput Metric:** {m['ds_throughput']}")

    if m["breakdown"]:
        lines += ["", "## Viability Breakdown"]
        for k, v in m["breakdown"].items():
            lines.append(f"- **{str(k).replace('_', ' ').title()}:** {v}/10")

    sim, seed = m["sim"], m["seed"]
    lines += [
        "",
        "## Unit Economics Snapshot",
        f"- **Price / Margin:** ${seed['monthly_price']:,.2f}/mo at {seed['gross_margin_pct']:.0f}% gross margin",
        f"- **LTV : CAC:** {sim['ltv_cac_ratio']}x (LTV ${sim['ltv']:,.2f} / CAC ${seed['cac']:,.2f})",
        f"- **Payback / Break-Even:** {sim['payback_months']} mo payback · {sim['breakeven_customers']} users",
    ]
    if isinstance(m["market_size"], dict):
        ms = m["market_size"]
        lines += ["", "## Market Size (Bottom-Up)", f"- **TAM:** {ms.get('tam', '—')} | **SAM:** {ms.get('sam', '—')} | **SOM:** {ms.get('som', '—')}"]
    elif isinstance(m["market_size"], str) and m["market_size"].strip():
        lines += ["", "## Market Size", f"- {m['market_size']}"]

    if m["killer"]:
        lines += ["", "## First Rejection Risk"]
        if m["killer"].get("primary_killer"):
            lines.append(f"- **Primary Killer:** {m['killer']['primary_killer']}")
        if m["killer"].get("why_it_kills"):
            lines.append(f"- **Why It Kills:** {m['killer']['why_it_kills']}")
        if m["killer"].get("evidence_needed_to_disprove"):
            lines.append(f"- **Evidence to Disprove:** {m['killer']['evidence_needed_to_disprove']}")

    if m["experiments"]:
        lines += ["", "## Validation Playbook"]
        for idx, exp in enumerate(m["experiments"], 1):
            if isinstance(exp, dict):
                side = f"[{exp['side_tested']}] " if exp.get("side_tested") else ""
                bar = f" — Pass bar: {exp['pass_threshold']}" if exp.get("pass_threshold") else ""
                lines.append(f"{idx}. {side}{exp.get('experiment', '')}{bar}")

    if m["direct_comps"]:
        lines += ["", "## Direct Competitors"]
        for c in m["direct_comps"][:5]:
            if isinstance(c, dict) and c.get("name"):
                lines.append(f"- **{c['name']}** — Gap: {c.get('weaknesses') or c.get('strengths') or '—'}")

    if m["sources"]:
        lines += ["", "## Search Sources"]
        for s in m["sources"]:
            lines.append(f"- [{s['title']}]({s['link']})")
    return "\n".join(lines)


def format_report_html(report: Dict[str, Any]) -> str:
    """Render a print-ready VentureLens IC memo HTML document using stdlib XSS escaping."""
    esc = html.escape
    m = _memo_fields(report)
    sim, seed = m["sim"], m["seed"]

    subscore_rows = "".join(
        f"<tr><td>{esc(str(k).replace('_', ' ').title())}</td><td class='num'>{esc(str(v))}/10</td></tr>"
        for k, v in m["breakdown"].items()
    )
    exp_items = "".join(
        f"<li><strong>{esc(str(exp.get('side_tested') or 'Test'))}:</strong> {esc(str(exp.get('experiment') or ''))}"
        + (f" <span class='tag'>Pass: {esc(str(exp['pass_threshold']))}</span>" if exp.get("pass_threshold") else "")
        + "</li>"
        for exp in m["experiments"]
        if isinstance(exp, dict)
    )
    comp_rows = "".join(
        f"<tr><td><strong>{esc(str(c.get('name') or ''))}</strong></td><td>{esc(str(c.get('strengths') or '—'))}</td><td>{esc(str(c.get('weaknesses') or '—'))}</td></tr>"
        for c in m["direct_comps"][:5]
        if isinstance(c, dict) and c.get("name")
    )
    source_items = "".join(
        f'<li><a href="{esc(s["link"])}" target="_blank" rel="noopener noreferrer">{esc(s["title"])}</a></li>'
        for s in m["sources"]
    )
    market_block = ""
    if isinstance(m["market_size"], dict):
        ms = m["market_size"]
        market_block = (
            f"<div class='kpis'>"
            f"<div><span>TAM</span><strong>{esc(str(ms.get('tam') or '—'))}</strong></div>"
            f"<div><span>SAM</span><strong>{esc(str(ms.get('sam') or '—'))}</strong></div>"
            f"<div><span>SOM</span><strong>{esc(str(ms.get('som') or '—'))}</strong></div>"
            f"</div>"
            + (f"<p class='muted'>{esc(str(ms['method']))}</p>" if ms.get("method") else "")
        )
    elif isinstance(m["market_size"], str) and m["market_size"].strip():
        market_block = f"<p>{esc(m['market_size'])}</p>"

    killer_block = ""
    if m["killer"]:
        killer_block = (
            f"<div class='risk'>"
            f"<h2>First Rejection Risk</h2>"
            f"<p class='risk-title'>{esc(str(m['killer'].get('primary_killer') or 'Unspecified'))}</p>"
            f"<p>{esc(str(m['killer'].get('why_it_kills') or ''))}</p>"
            + (
                f"<p><strong>Evidence to disprove:</strong> {esc(str(m['killer']['evidence_needed_to_disprove']))}</p>"
                if m["killer"].get("evidence_needed_to_disprove")
                else ""
            )
            + "</div>"
        )

    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>VentureLens Report - {esc(str(report.get("idea", ""))[:60])}</title>
<style>
  :root {{ --ink: #0f172a; --muted: #475569; --brand: #0f766e; --line: #e2e8f0; --bg: #f8fafc; }}
  * {{ box-sizing: border-box; }}
  body {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; max-width: 860px; margin: 2rem auto; padding: 0 1.5rem; color: var(--ink); line-height: 1.55; }}
  .brand {{ display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid var(--brand); padding-bottom: 0.75rem; margin-bottom: 1.25rem; }}
  .brand-id {{ display: flex; align-items: center; gap: 0.6rem; font-weight: 700; font-size: 1rem; }}
  .score {{ background: #e6f4f1; color: var(--brand); padding: 0.35rem 0.75rem; border-radius: 999px; font-weight: 700; font-size: 0.9rem; }}
  h1 {{ font-size: 1.55rem; margin: 0 0 0.75rem; }}
  h2 {{ font-size: 1.05rem; margin: 1.4rem 0 0.5rem; border-bottom: 1px solid var(--line); padding-bottom: 0.25rem; }}
  .meta, .risk {{ background: var(--bg); padding: 1rem 1.15rem; border-radius: 10px; border: 1px solid var(--line); margin: 0.75rem 0; }}
  .risk {{ background: #fef2f2; border-color: #fecaca; }}
  .risk-title {{ font-weight: 700; color: #991b1b; margin: 0.2rem 0; }}
  .kpis {{ display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.75rem; margin: 0.75rem 0; }}
  .kpis > div {{ background: var(--bg); border: 1px solid var(--line); border-radius: 8px; padding: 0.7rem; }}
  .kpis span {{ display: block; font-size: 0.75rem; color: var(--muted); }}
  .kpis strong {{ font-size: 1rem; }}
  table {{ width: 100%; border-collapse: collapse; margin: 0.5rem 0; font-size: 0.9rem; }}
  th, td {{ text-align: left; padding: 0.45rem 0.55rem; border-bottom: 1px solid var(--line); }}
  td.num {{ text-align: right; font-weight: 600; }}
  .tag {{ display: inline-block; background: #ecfdf5; color: #065f46; padding: 0.1rem 0.45rem; border-radius: 4px; font-size: 0.78rem; margin-left: 0.35rem; }}
  .muted {{ color: var(--muted); font-size: 0.9rem; }}
  @media print {{ body {{ margin: 0; padding: 0.5rem; }} }}
</style>
</head>
<body>
  <div class="brand">
    <div class="brand-id">
      <svg width="22" height="22" viewBox="0 0 256 256" fill="none" aria-hidden="true">
        <path fill="#0F172A" d="M 78.87 40.9 A 100 100 0 0 1 177.13 40.9 L 128 126 Z"/>
        <path fill="#0F766E" d="M 57.94 56.65 A 100 100 0 1 0 198.06 56.65 L 128 178 Z"/>
      </svg>
      <span>VentureLens IC Memo</span>
    </div>
    <div class="score">{esc(m["score_str"])}</div>
  </div>
  <h1>VentureLens Evaluation Report</h1>
  <div class="meta">
    <p><strong>Idea:</strong> {esc(str(report.get("idea", "")))}</p>
    <p><strong>Stage / Model:</strong> {esc(str(report.get("stage") or "Unspecified"))} · {esc(str(report.get("business_model") or "Unspecified"))} · {esc(str(report.get("target_market") or "Target market unspecified"))}</p>
    {f"<p><strong>Executive Thesis:</strong> {esc(str(m['thesis']))}</p>" if m["thesis"] else ""}
    {f"<p><strong>Plain-English Summary:</strong> {esc(str(m['plain_english']))}</p>" if m["plain_english"] else ""}
  </div>
  {f"<h2>Demand &amp; Supply Balance</h2><div class='meta'><p><strong>Constraint:</strong> {esc(str(m['ds_constraint'] or 'Unspecified'))}</p><p>{esc(str(m['ds_explanation']))}</p></div>" if (m["ds_constraint"] or m["ds_explanation"]) else ""}
  <h2>Unit Economics Snapshot</h2>
  <div class="kpis">
    <div><span>LTV : CAC</span><strong>{esc(str(sim.get("ltv_cac_ratio") or "—"))}x</strong></div>
    <div><span>CAC Payback</span><strong>{esc(str(sim.get("payback_months") or "—"))} mo</strong></div>
    <div><span>Break-Even Users</span><strong>{esc(str(sim.get("breakeven_customers") or "—"))}</strong></div>
  </div>
  {f"<h2>Score Breakdown</h2><table><tr><th>Dimension</th><th style='text-align:right'>Score</th></tr>{subscore_rows}</table>" if subscore_rows else ""}
  {killer_block}
  {f"<h2>Validation Playbook</h2><ol>{exp_items}</ol>" if exp_items else ""}
  {f"<h2>Market Size</h2>{market_block}" if market_block else ""}
  {f"<h2>Direct Competitors</h2><table><tr><th>Competitor</th><th>Strengths</th><th>Gap / Weakness</th></tr>{comp_rows}</table>" if comp_rows else ""}
  {f"<h2>Search Sources</h2><ul>{source_items}</ul>" if source_items else ""}
</body>
</html>"""


def _notify(on_progress: Optional[Callable[[str, str], None]], step: str, message: str) -> None:
    if on_progress:
        on_progress(step, message)


def evaluate_startup_idea(
    payload: Dict[str, Any],
    on_progress: Optional[Callable[[str, str], None]] = None,
    gemini_api_key: Optional[str] = None,
    serpapi_api_key: Optional[str] = None,
) -> Dict[str, Any]:
    idea = (payload.get("idea") or "").strip()
    if not idea:
        raise ValueError("Startup idea description cannot be empty.")

    depth = "quick" if str(payload.get("depth") or "").strip().lower() == "quick" else "deep"
    bypass_cache = bool(payload.get("bypass_cache", False))

    meta = {
        "idea": idea,
        "stage": (payload.get("stage") or "").strip(),
        "business_model": (payload.get("business_model") or "").strip(),
        "target_market": (payload.get("target_market") or "").strip(),
        "competitors": (payload.get("competitors") or "").strip(),
        "extra_info": (payload.get("extra_info") or "").strip(),
        "timestamp": int(time.time()),
    }

    if depth == "quick":
        _notify(on_progress, "search", "Quick Triage: skipping live search to save API credits...")
        _notify(on_progress, "analysis", "Running single-pass Market, Economics & Verdict analysis...")
        quick_raw = _quick_triage_agent(meta, gemini_api_key=gemini_api_key)
        quick_parsed = parse_gemini_response(quick_raw)
        if "error" in quick_parsed and "market_analysis" not in quick_parsed:
            market_parsed = {"error": quick_parsed["error"], "raw_response": quick_parsed.get("raw_response")}
            financial_parsed = {"error": quick_parsed["error"]}
            advisor_parsed = {"error": quick_parsed["error"]}
        else:
            market_parsed = quick_parsed.get("market_analysis") if isinstance(quick_parsed.get("market_analysis"), dict) else {}
            financial_parsed = quick_parsed.get("financial_analysis") if isinstance(quick_parsed.get("financial_analysis"), dict) else {}
            advisor_parsed = quick_parsed.get("advisor") if isinstance(quick_parsed.get("advisor"), dict) else {}

        _notify(on_progress, "advisor", "Finalizing conviction score and next tests...")
        report = merge_reports(market_parsed, financial_parsed, advisor_parsed, meta, sources=[])
        report["evaluation_meta"] = {
            "depth": "quick",
            "cached_signals": False,
            "gemini_calls": 1,
            "serpapi_calls": 0,
            **_extract_usage([quick_raw]),
        }
        _notify(on_progress, "done", "Quick Triage complete.")
        return report

    _notify(on_progress, "search", "Checking signal cache and gathering competitor signals...")
    signals = _gather_market_signals(meta, serpapi_key=serpapi_api_key, bypass_cache=bypass_cache)
    if signals.get("from_cache"):
        _notify(on_progress, "search", "Reused cached web market signals ($0 SerpAPI spend).")

    _notify(on_progress, "analysis", "Running Market & Financial analysis in parallel...")
    with ThreadPoolExecutor(max_workers=2) as pool:
        market_fut = pool.submit(market_agent, meta, signals, gemini_api_key)
        financial_fut = pool.submit(financial_agent, meta, gemini_api_key, signals)
        market_raw = market_fut.result()
        financial_raw = financial_fut.result()

    market_parsed = parse_gemini_response(market_raw)
    financial_parsed = parse_gemini_response(financial_raw)

    raw_sources = (
        signals.get("competitor_results", [])
        + signals.get("trend_results", [])
        + signals.get("pain_results", [])
        + _extract_grounding_sources(market_raw)
    )
    seen_links = set()
    sources = []
    for item in raw_sources:
        link = item.get("link")
        if link and link not in seen_links:
            seen_links.add(link)
            sources.append({"title": item.get("title"), "link": link})

    _notify(on_progress, "advisor", "Synthesizing strategic verdict & validation experiments...")
    advisor_context = {**meta, "market_out": market_parsed, "financial_out": financial_parsed}
    advisor_raw = advisor_agent(advisor_context, gemini_api_key=gemini_api_key)
    advisor_parsed = parse_gemini_response(advisor_raw)

    report = merge_reports(market_parsed, financial_parsed, advisor_parsed, meta, sources=sources)
    report["evaluation_meta"] = {
        "depth": "deep",
        "cached_signals": bool(signals.get("from_cache")),
        "gemini_calls": 3,
        "serpapi_calls": int(signals.get("serpapi_calls", 0)),
        **_extract_usage([market_raw, financial_raw, advisor_raw]),
    }
    _notify(on_progress, "done", "Evaluation complete.")
    return report
