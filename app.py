import json
import streamlit as st
from crew.agents import (
    _normalize_score,
    ask_followup,
    compute_unit_economics,
    evaluate_startup_idea,
    extract_unit_economics_seed,
    format_report_html,
    format_report_markdown,
)

st.set_page_config(page_title="Startup Idea Evaluator", layout="wide")
st.title("Startup Idea Evaluator")


def render_dict_as_bullets(data, indent=0):
    output = ""
    spacer = "  " * indent
    if isinstance(data, dict):
        for k, v in data.items():
            label = str(k).replace("_", " ").title()
            if isinstance(v, (dict, list)):
                output += f"{spacer}- **{label}**:\n{render_dict_as_bullets(v, indent + 1)}"
            else:
                output += f"{spacer}- **{label}**: {v}\n"
    elif isinstance(data, list):
        for v in data:
            if isinstance(v, (dict, list)):
                output += f"{spacer}- {render_dict_as_bullets(v, indent + 1).lstrip()}"
            else:
                output += f"{spacer}- {v}\n"
    else:
        output += f"{spacer}- {data}\n"
    return output


def render_card(title, content, expanded=False):
    with st.expander(title, expanded=expanded):
        if isinstance(content, (dict, list)):
            st.markdown(render_dict_as_bullets(content))
            return
        try:
            st.markdown(render_dict_as_bullets(json.loads(content)))
        except Exception:
            st.markdown(str(content))


if "history" not in st.session_state:
    st.session_state["history"] = []
if "active_idx" not in st.session_state:
    st.session_state["active_idx"] = 0

with st.sidebar:
    st.subheader("API Keys (Optional, Session-Only)")
    gemini_key = st.text_input("GEMINI_API_KEY override", type="password")
    serpapi_key = st.text_input("SERPAPI_KEY override", type="password")

    history = st.session_state["history"]
    if history:
        st.divider()
        st.subheader("Evaluation History")
        labels = [
            f"#{i + 1} · {entry['report'].get('viability_score') or 'N/A'}/10 · {entry['report']['idea'][:32]}"
            for i, entry in enumerate(history)
        ]
        selected = st.selectbox(
            "Active evaluation",
            range(len(history)),
            index=min(st.session_state["active_idx"], len(history) - 1),
            format_func=lambda idx: labels[idx],
        )
        st.session_state["active_idx"] = selected

        if len(history) >= 2:
            rows = []
            for entry in history:
                r = entry["report"]
                adv = r.get("advisor") if isinstance(r.get("advisor"), dict) else {}
                killer = (adv.get("first_rejection_risk") or {}).get("primary_killer", "—")
                rows.append({
                    "Idea": r["idea"][:40],
                    "Stage": r.get("stage") or "—",
                    "Score": r.get("viability_score"),
                    "Rating": r.get("viability_label") or "—",
                    "Top Risk": str(killer)[:45],
                })
            st.dataframe(rows, use_container_width=True, hide_index=True)

col_left, col_right = st.columns([2, 1])
with col_left:
    idea = st.text_area("Idea Description", placeholder="Describe your startup idea here...", height=120)
    market = st.text_input("Target Market / Industry", placeholder="e.g. Health-conscious urban individuals, aged 20-40")
with col_right:
    stage = st.selectbox("Stage", ["Idea", "MVP", "Early Revenue"])
    business_model = st.selectbox("Business Model", ["B2B SaaS", "Consumer App", "Marketplace", "AI Tool / API", "Other"])
    competitors = st.text_input("Known Competitors (comma-separated)", placeholder="e.g. MyFitnessPal, Lifesum")
extra = st.text_area("Extra Info (optional)", placeholder="Unique selling points, distribution edge, or constraints...", height=80)

if st.button("Evaluate Idea", type="primary"):
    if not idea.strip():
        st.warning("Please enter a startup idea description before evaluating.")
    else:
        payload = {
            "idea": idea,
            "stage": stage,
            "business_model": business_model,
            "target_market": market,
            "competitors": competitors,
            "extra_info": extra,
        }
        with st.status("Running startup evaluation...", expanded=True) as status:
            def on_progress(_step, message):
                status.write(message)

            try:
                new_report = evaluate_startup_idea(
                    payload,
                    on_progress=on_progress,
                    gemini_api_key=gemini_key or None,
                    serpapi_api_key=serpapi_key or None,
                )
                st.session_state["history"].append({"report": new_report, "chat": []})
                st.session_state["active_idx"] = len(st.session_state["history"]) - 1
                status.update(label="Evaluation complete", state="complete", expanded=False)
            except Exception as e:
                status.update(label="Evaluation failed", state="error", expanded=True)
                st.error(f"Error while running evaluation: {e}")

if st.session_state["history"]:
    idx = min(st.session_state["active_idx"], len(st.session_state["history"]) - 1)
    active_entry = st.session_state["history"][idx]
    report = active_entry["report"]
    advisor = report.get("advisor") if isinstance(report.get("advisor"), dict) else {}

    st.divider()
    st.subheader("Evaluation Report")

    score = report.get("viability_score")
    label = report.get("viability_label")
    c1, c2 = st.columns([1, 2])
    with c1:
        if score is None:
            st.metric("Viability Score", "N/A")
            st.warning("Viability score missing from advisor output.")
        else:
            st.metric("Viability Score", f"{score}/10")
            if label:
                st.markdown(f"**Rating:** {label}")
    with c2:
        breakdown = (advisor.get("viability_assessment") or {}).get("scoring_breakdown")
        if isinstance(breakdown, dict) and breakdown:
            st.markdown("**Score Breakdown**")
            for dim, raw_val in breakdown.items():
                val = _normalize_score(raw_val)
                if val is not None:
                    st.progress(val / 10.0, text=f"{str(dim).replace('_', ' ').title()}: {val}/10")

    if advisor.get("first_rejection_risk"):
        render_card("First Rejection Risk", advisor["first_rejection_risk"], expanded=True)
    if advisor.get("validation_experiments"):
        render_card("Validation Experiments", advisor["validation_experiments"], expanded=True)

    with st.expander("Interactive Unit-Economics & 24-Month Runway Simulator", expanded=True):
        seed = extract_unit_economics_seed(report)
        s1, s2, s3 = st.columns(3)
        with s1:
            price = st.slider("Monthly Price ($)", 1.0, 1000.0, float(min(1000.0, seed["monthly_price"])), key=f"price_{idx}")
            churn = st.slider("Monthly Churn (%)", 0.0, 30.0, float(min(30.0, seed["monthly_churn_pct"])), 0.5, key=f"churn_{idx}")
            margin = st.slider("Gross Margin (%)", 10.0, 100.0, float(max(10.0, seed["gross_margin_pct"])), 1.0, key=f"margin_{idx}")
        with s2:
            cac = st.slider("CAC ($)", 0.0, 2000.0, float(min(2000.0, seed["cac"])), 5.0, key=f"cac_{idx}")
            new_cust = st.slider("New Customers / Mo", 1, 500, int(min(500, seed["new_customers_per_month"])), key=f"cust_{idx}")
        with s3:
            burn = st.number_input("Monthly Burn ($)", min_value=0.0, value=float(seed["monthly_burn"]), step=500.0, key=f"burn_{idx}")
            cash = st.number_input("Starting Cash ($)", min_value=0.0, value=float(seed["starting_cash"]), step=5000.0, key=f"cash_{idx}")

        sim = compute_unit_economics(price, churn, cac, burn, cash, new_cust, margin)
        m1, m2, m3, m4 = st.columns(4)
        m1.metric("LTV" + (" (36m cap)" if sim["ltv_capped_36m"] else ""), f"${sim['ltv']:,.0f}")
        m2.metric("LTV : CAC", f"{sim['ltv_cac_ratio']}x" if sim["ltv_cac_ratio"] is not None else "N/A")
        m3.metric("Payback", f"{sim['payback_months']} mo" if sim["payback_months"] is not None else "N/A")
        m4.metric("Break-Even Users", str(sim["breakeven_customers"]) if sim["breakeven_customers"] is not None else "N/A")

        chart_rows = {
            "Cash Balance ($)": [p["cash_balance"] for p in sim["series"]],
            "MRR ($)": [p["mrr"] for p in sim["series"]],
        }
        st.line_chart(chart_rows)

    if report.get("market_analysis"):
        render_card("Market Analysis", report["market_analysis"])
    if report.get("financial_analysis"):
        render_card("Financial Analysis", report["financial_analysis"])
    if report.get("advisor"):
        render_card("Advisor Report", report["advisor"])
    if report.get("sources"):
        with st.expander("Search Sources", expanded=False):
            for s in report["sources"]:
                st.markdown(f"- [{s.get('title') or s.get('link')}]({s.get('link')})")

    d1, d2, d3 = st.columns(3)
    d1.download_button("Download JSON", json.dumps(report, indent=2), "startup_evaluation.json", "application/json")
    d2.download_button("Download Markdown", format_report_markdown(report), "startup_evaluation.md", "text/markdown")
    d3.download_button("Download Printable HTML", format_report_html(report), "startup_evaluation.html", "text/html")

    st.divider()
    st.subheader("Pivot Coach (Follow-Up Q&A)")
    for msg in active_entry["chat"]:
        with st.chat_message(msg["role"]):
            st.markdown(msg["content"])

    if follow_q := st.chat_input("Ask a follow-up (e.g. 'What if we target B2B clinics at $199/mo?')"):
        active_entry["chat"].append({"role": "user", "content": follow_q})
        with st.chat_message("user"):
            st.markdown(follow_q)
        with st.chat_message("assistant"):
            try:
                answer = ask_followup(report, follow_q, history=active_entry["chat"][:-1], gemini_api_key=gemini_key or None)
            except Exception as e:
                answer = f"Error generating response: {e}"
            st.markdown(answer)
        active_entry["chat"].append({"role": "assistant", "content": answer})
