from concurrent.futures import ThreadPoolExecutor
import html
import json
import math
import os
import re
import time
from typing import Any, Callable, Dict, List, Optional
from dotenv import load_dotenv
import requests

load_dotenv()

GEMINI_MODEL = "gemini-2.5-flash"
GEMINI_URL = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"
SERPAPI_URL = "https://serpapi.com/search.json"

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


def _gather_market_signals(context: Dict[str, Any], serpapi_key: Optional[str] = None) -> Dict[str, Any]:
    load_dotenv()
    resolved_key = (serpapi_key or "").strip() or os.environ.get("SERPAPI_KEY")
    if not resolved_key:
        return {
            "competitor_results": [],
            "trend_results": [],
            "pain_results": [],
            "use_gemini_grounding": True,
        }

    idea_q = _short_query(context.get("idea", ""), 8)
    market_q = _short_query(context.get("target_market", ""), 4)
    comp_seed = _short_query(context.get("competitors", ""), 4) or idea_q

    comp_query = f"{idea_q} {market_q} competitors pricing".strip()
    trend_query = f"{idea_q} {market_q} market size demand trends".strip()
    pain_query = f"{comp_seed} reviews complaints fulfillment supply pricing".strip()

    with ThreadPoolExecutor(max_workers=3) as pool:
        comp_fut = pool.submit(search_competitors, comp_query, 5, resolved_key)
        trend_fut = pool.submit(search_competitors, trend_query, 4, resolved_key)
        pain_fut = pool.submit(search_competitors, pain_query, 4, resolved_key)
        return {
            "competitor_results": comp_fut.result(),
            "trend_results": trend_fut.result(),
            "pain_results": pain_fut.result(),
            "use_gemini_grounding": False,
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


def advisor_agent(context: Dict[str, Any], gemini_api_key: Optional[str] = None):
    prompt = f"""
ROLE HANDOFF: Startup Advisor synthesizing market understanding, demand-supply balance, and unit economics into an IC-grade verdict. Return valid JSON only.

STARTUP IDEA: {context['idea']}
STAGE: {context.get('stage') or 'Not specified'}
BUSINESS MODEL: {context.get('business_model') or 'Not specified'}
TARGET MARKET: {context.get('target_market') or 'Not specified'}
KNOWN COMPETITORS: {context.get('competitors') or 'None provided'}
EXTRA CONTEXT: {context.get('extra_info') or 'None'}
MARKET & DEMAND-SUPPLY ANALYSIS: {json.dumps(context.get('market_out', {}), ensure_ascii=False)}
FINANCIAL ANALYSIS: {json.dumps(context.get('financial_out', {}), ensure_ascii=False)}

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
        "market_analysis": report.get("market_analysis"),
        "financial_analysis": report.get("financial_analysis"),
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


def format_report_markdown(report: Dict[str, Any]) -> str:
    """Render a compact Markdown report directly from the merged evaluation dict."""
    score = report.get("viability_score")
    score_str = f"{score}/10 ({report.get('viability_label') or 'Unlabeled'})" if score is not None else "N/A"
    lines = [
        "# Startup Idea Evaluation Report",
        f"- **Idea:** {report.get('idea', '')}",
        f"- **Stage / Model:** {report.get('stage') or 'Unspecified'} / {report.get('business_model') or 'Unspecified'}",
        f"- **Target Market:** {report.get('target_market') or 'Not specified'}",
        f"- **Viability Score:** {score_str}",
        "",
    ]

    advisor = report.get("advisor") or {}
    if isinstance(advisor, dict) and advisor.get("first_rejection_risk"):
        lines += ["## First Rejection Risk", json.dumps(advisor["first_rejection_risk"], indent=2), ""]
    if isinstance(advisor, dict) and advisor.get("validation_experiments"):
        lines += ["## Validation Experiments", json.dumps(advisor["validation_experiments"], indent=2), ""]

    for heading, key in (
        ("Market Analysis", "market_analysis"),
        ("Financial Analysis", "financial_analysis"),
        ("Strategic Advisory", "advisor"),
    ):
        if report.get(key):
            lines += [f"## {heading}", "```json", json.dumps(report[key], indent=2), "```", ""]

    if report.get("sources"):
        lines.append("## Search Sources")
        for s in report["sources"]:
            lines.append(f"- [{s.get('title') or s.get('link')}]({s.get('link')})")
    return "\n".join(lines)


def format_report_html(report: Dict[str, Any]) -> str:
    """Render a self-contained print-ready HTML report using stdlib escaping."""
    esc = html.escape
    score = report.get("viability_score")
    score_str = f"{score}/10 ({report.get('viability_label') or 'Unlabeled'})" if score is not None else "N/A"

    advisor = report.get("advisor") if isinstance(report.get("advisor"), dict) else {}
    viability = advisor.get("viability_assessment") if isinstance(advisor.get("viability_assessment"), dict) else {}
    breakdown = viability.get("scoring_breakdown") if isinstance(viability.get("scoring_breakdown"), dict) else {}

    subscore_rows = "".join(
        f"<tr><td>{esc(str(k).replace('_', ' ').title())}</td><td>{esc(str(v))}/10</td></tr>"
        for k, v in breakdown.items()
    )
    source_items = "".join(
        f'<li><a href="{esc(str(s.get("link", "")))}">{esc(str(s.get("title") or s.get("link") or ""))}</a></li>'
        for s in (report.get("sources") or [])
    )

    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Startup Evaluation - {esc(str(report.get("idea", ""))[:60])}</title>
<style>
  body {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; max-width: 860px; margin: 2rem auto; padding: 0 1.25rem; color: #111; line-height: 1.5; }}
  h1, h2 {{ border-bottom: 1px solid #e5e7eb; padding-bottom: 0.35rem; }}
  .meta {{ background: #f8fafc; padding: 1rem; border-radius: 8px; border: 1px solid #e5e7eb; }}
  table {{ width: 100%; border-collapse: collapse; margin: 1rem 0; }}
  th, td {{ text-align: left; padding: 0.45rem 0.6rem; border-bottom: 1px solid #e5e7eb; }}
  pre {{ background: #f8fafc; padding: 0.85rem; border-radius: 6px; overflow-x: auto; font-size: 0.85rem; }}
  @media print {{ body {{ margin: 0; }} }}
</style>
</head>
<body>
  <h1>Startup Idea Evaluation Report</h1>
  <div class="meta">
    <p><strong>Idea:</strong> {esc(str(report.get("idea", "")))}</p>
    <p><strong>Stage / Model:</strong> {esc(str(report.get("stage") or "Unspecified"))} / {esc(str(report.get("business_model") or "Unspecified"))}</p>
    <p><strong>Target Market:</strong> {esc(str(report.get("target_market") or "Not specified"))}</p>
    <p><strong>Viability Score:</strong> {esc(score_str)}</p>
  </div>
  {f"<h2>Score Breakdown</h2><table><tr><th>Dimension</th><th>Score</th></tr>{subscore_rows}</table>" if subscore_rows else ""}
  <h2>First Rejection Risk</h2>
  <pre>{esc(json.dumps(advisor.get("first_rejection_risk", {}), indent=2))}</pre>
  <h2>Validation Experiments</h2>
  <pre>{esc(json.dumps(advisor.get("validation_experiments", []), indent=2))}</pre>
  <h2>Market Analysis</h2>
  <pre>{esc(json.dumps(report.get("market_analysis", {}), indent=2))}</pre>
  <h2>Financial Analysis</h2>
  <pre>{esc(json.dumps(report.get("financial_analysis", {}), indent=2))}</pre>
  <h2>Advisor Report</h2>
  <pre>{esc(json.dumps(advisor, indent=2))}</pre>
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

    meta = {
        "idea": idea,
        "stage": (payload.get("stage") or "").strip(),
        "business_model": (payload.get("business_model") or "").strip(),
        "target_market": (payload.get("target_market") or "").strip(),
        "competitors": (payload.get("competitors") or "").strip(),
        "extra_info": (payload.get("extra_info") or "").strip(),
        "timestamp": int(time.time()),
    }

    _notify(on_progress, "search", "Gathering competitor, trend & customer-pain signals...")
    signals = _gather_market_signals(meta, serpapi_key=serpapi_api_key)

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
    advisor_parsed = parse_gemini_response(advisor_agent(advisor_context, gemini_api_key=gemini_api_key))

    report = merge_reports(market_parsed, financial_parsed, advisor_parsed, meta, sources=sources)
    _notify(on_progress, "done", "Evaluation complete.")
    return report
