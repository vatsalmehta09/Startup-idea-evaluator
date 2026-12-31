import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

import requests

import crew.agents as agents
import run_cli


def _gemini_envelope(payload: dict) -> dict:
    return {"candidates": [{"content": {"parts": [{"text": json.dumps(payload)}]}}]}


class EvaluatorTests(unittest.TestCase):
    def setUp(self):
        self._cache_tmp = tempfile.TemporaryDirectory()
        self._orig_cache_env = os.environ.get("VENTURELENS_CACHE_PATH")
        os.environ["VENTURELENS_CACHE_PATH"] = str(Path(self._cache_tmp.name) / "signals_cache.json")
        if hasattr(agents, "clear_signals_cache"):
            agents.clear_signals_cache()

    def tearDown(self):
        if self._orig_cache_env is None:
            os.environ.pop("VENTURELENS_CACHE_PATH", None)
        else:
            os.environ["VENTURELENS_CACHE_PATH"] = self._orig_cache_env
        if hasattr(agents, "clear_signals_cache"):
            agents.clear_signals_cache()
        self._cache_tmp.cleanup()

    def test_empty_idea_rejected_and_missing_key_raises_at_call_time(self):
        with self.assertRaises(ValueError):
            agents.evaluate_startup_idea({"idea": "   "})

        with patch("crew.agents.load_dotenv"), patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(EnvironmentError):
                agents._gemini_generate("hello")

    def test_search_competitors_degrades_gracefully_without_serpapi_key(self):
        with patch("crew.agents.load_dotenv"), patch.dict(os.environ, {}, clear=True):
            self.assertEqual(agents.search_competitors("meal planner"), [])

    def test_parse_gemini_response_handles_fences_and_invalid_text(self):
        fenced = {"candidates": [{"content": {"parts": [{"text": "```json\n{\"ok\": 1}\n```"}]}}]}
        self.assertEqual(agents.parse_gemini_response(fenced), {"ok": 1})
        self.assertEqual(agents.parse_gemini_response({"already": "parsed"}), {"already": "parsed"})
        bad = agents.parse_gemini_response({"candidates": [{"content": {"parts": [{"text": "not json"}]}}]})
        self.assertIn("error", bad)

    def test_score_normalization_and_no_fake_default(self):
        meta = {"idea": "Test", "target_market": "B2B", "competitors": "", "extra_info": ""}
        scaled = agents.merge_reports({}, {}, {"viability_assessment": {"viability_score": 68}}, meta)
        self.assertEqual(scaled["viability_score"], 6.8)
        self.assertEqual(scaled["viability_label"], "Medium")

        missing = agents.merge_reports({}, {}, {"error": "Failed to parse JSON response"}, meta)
        self.assertIsNone(missing["viability_score"])
        self.assertIsNone(missing["viability_label"])

    def test_unit_economics_math_and_zero_churn_cap(self):
        res = agents.compute_unit_economics(
            monthly_price=50.0,
            monthly_churn_pct=10.0,
            cac=100.0,
            monthly_burn=2000.0,
            starting_cash=10000.0,
            new_customers_per_month=20,
            gross_margin_pct=80.0,
            months=24,
        )
        # contrib = $40/mo, avg lifetime = 10 mo => LTV = $400, LTV:CAC = 4.0, payback = 2.5 mo, breakeven = 50 users
        self.assertEqual(res["ltv"], 400.0)
        self.assertFalse(res["ltv_capped_36m"])
        self.assertEqual(res["ltv_cac_ratio"], 4.0)
        self.assertEqual(res["payback_months"], 2.5)
        self.assertEqual(res["breakeven_customers"], 50)
        self.assertEqual(len(res["series"]), 24)

        zero_churn = agents.compute_unit_economics(25.0, 0.0, 50.0, 1000.0, gross_margin_pct=100.0)
        self.assertTrue(zero_churn["ltv_capped_36m"])
        self.assertEqual(zero_churn["ltv"], 900.0)

    def test_extract_unit_economics_seed_handles_strings_and_defaults(self):
        seed = agents.extract_unit_economics_seed({
            "financial_analysis": {
                "unit_economics_seed": {"monthly_price": "$49/mo", "cac": "120", "monthly_churn_pct": 4.5},
            }
        })
        self.assertEqual(seed["monthly_price"], 49.0)
        self.assertEqual(seed["cac"], 120.0)
        self.assertEqual(seed["monthly_churn_pct"], 4.5)
        self.assertEqual(seed["gross_margin_pct"], 80.0)

    def test_gemini_grounding_fallback_without_serpapi_key(self):
        prompts_payloads = []

        def fake_post(url, headers=None, json=None, timeout=None):
            prompts_payloads.append(json)
            text = json["contents"][0]["parts"][0]["text"]
            resp = MagicMock(status_code=200)
            if "Market Analyst" in text:
                resp.json.return_value = {
                    "candidates": [{
                        "content": {"parts": [{"text": '{"market_summary": {"growth_potential": "High"}}'}]},
                        "groundingMetadata": {
                            "groundingChunks": [{"web": {"uri": "https://grounded.example/report", "title": "Market Study"}}]
                        },
                    }]
                }
            elif "Financial Analyst" in text:
                resp.json.return_value = _gemini_envelope({"breakeven_analysis": {"breakeven_month": 12}})
            else:
                resp.json.return_value = _gemini_envelope({"viability_assessment": {"viability_score": 7.4}})
            return resp

        steps = []
        with patch("crew.agents.load_dotenv"), patch.dict(os.environ, {"GEMINI_API_KEY": "g-key"}, clear=True), patch(
            "crew.agents.requests.post", side_effect=fake_post
        ), patch("crew.agents.requests.get") as get_mock:
            report = agents.evaluate_startup_idea(
                {"idea": "AI invoice auditor", "stage": "MVP", "business_model": "B2B SaaS"},
                on_progress=lambda step, _msg: steps.append(step),
            )

        get_mock.assert_not_called()
        self.assertEqual(steps, ["search", "analysis", "advisor", "done"])
        market_payload = next(p for p in prompts_payloads if "Market Analyst" in p["contents"][0]["parts"][0]["text"])
        self.assertEqual(market_payload["tools"], [{"google_search": {}}])
        self.assertNotIn("responseMimeType", market_payload["generationConfig"])
        self.assertIn("IDEA UNDERSTANDING", market_payload["systemInstruction"]["parts"][0]["text"])
        self.assertIn("SUPPLY & FULFILLMENT DYNAMICS", market_payload["systemInstruction"]["parts"][0]["text"])
        self.assertIn("idea_understanding", market_payload["contents"][0]["parts"][0]["text"])
        self.assertIn("demand_dynamics", market_payload["contents"][0]["parts"][0]["text"])
        self.assertIn("supply_dynamics", market_payload["contents"][0]["parts"][0]["text"])
        self.assertIn("demand_supply_balance", market_payload["contents"][0]["parts"][0]["text"])
        market_text = market_payload["contents"][0]["parts"][0]["text"]
        for key in ("plain_english_explanation", "key_assumptions", "demand_evidence", "substitutes", "tam, sam, som"):
            self.assertIn(key, market_text)
        self.assertIn("MARKET SIZING", market_payload["systemInstruction"]["parts"][0]["text"])
        fin_payload = next(p for p in prompts_payloads if "Financial Analyst" in p["contents"][0]["parts"][0]["text"])
        self.assertIn("Unit-Economics Strategist", fin_payload["systemInstruction"]["parts"][0]["text"])
        adv_payload = next(p for p in prompts_payloads if "Startup Advisor" in p["contents"][0]["parts"][0]["text"])
        self.assertIn("demand_supply_fit", adv_payload["contents"][0]["parts"][0]["text"])
        self.assertIn("validation_experiments", adv_payload["systemInstruction"]["parts"][0]["text"])
        self.assertEqual(report["sources"], [{"title": "Market Study", "link": "https://grounded.example/report"}])
        self.assertEqual(report["stage"], "MVP")

    def test_serpapi_three_queries_and_explicit_api_key_override(self):
        prompts = []

        def fake_post(url, headers=None, json=None, timeout=None):
            self.assertEqual(headers["x-goog-api-key"], "override-g")
            prompt_text = json["contents"][0]["parts"][0]["text"]
            prompts.append(prompt_text)
            resp = MagicMock(status_code=200)
            if "Market Analyst" in prompt_text:
                resp.json.return_value = _gemini_envelope({"market_summary": {"growth_potential": "High"}})
            elif "Financial Analyst" in prompt_text:
                resp.json.return_value = _gemini_envelope({"breakeven_analysis": {"breakeven_month": 14}})
            else:
                self.assertNotIn('"candidates"', prompt_text)
                resp.json.return_value = _gemini_envelope(
                    {
                        "first_rejection_risk": {"primary_killer": "CAC > LTV"},
                        "validation_experiments": [{"experiment": "10 interviews"}],
                        "viability_assessment": {"viability_score": 82, "viability_label": "High"},
                    }
                )
            return resp

        serp_resp = MagicMock(status_code=200)
        serp_resp.raise_for_status.return_value = None
        serp_resp.json.return_value = {
            "organic_results": [{"title": "CompA", "link": "https://example.com/a", "snippet": "info"}]
        }

        with patch("crew.agents.load_dotenv"), patch.dict(os.environ, {}, clear=True), patch(
            "crew.agents.requests.get", return_value=serp_resp
        ) as get_mock, patch("crew.agents.requests.post", side_effect=fake_post):
            report = agents.evaluate_startup_idea(
                {
                    "idea": "AI meal planner",
                    "stage": "Idea",
                    "business_model": "Consumer App",
                    "target_market": "Urban athletes",
                    "competitors": "MyFitnessPal",
                    "extra_info": "Local grocery API",
                },
                gemini_api_key="override-g",
                serpapi_api_key="override-s",
            )

        self.assertEqual(get_mock.call_count, 3)
        self.assertEqual(report["viability_score"], 8.2)
        market_prompt = next(p for p in prompts if "Market Analyst" in p)
        self.assertIn("MyFitnessPal", market_prompt)
        self.assertIn("Consumer App", market_prompt)
        fin_prompt = next(p for p in prompts if "Financial Analyst" in p)
        self.assertIn("https://example.com/a", fin_prompt)

    def test_followup_and_html_export_escape_xss(self):
        resp = MagicMock(status_code=200)
        resp.json.return_value = {"candidates": [{"content": {"parts": [{"text": "Focus on B2B clinics."}]}}]}
        report = {
            "idea": "<script>alert(1)</script>",
            "viability_score": 7.5,
            "viability_label": "High",
            "advisor": {"first_rejection_risk": {"primary_killer": "Churn"}},
            "sources": [{"title": "Ref", "link": "https://example.com"}],
        }

        with self.assertRaises(ValueError):
            agents.ask_followup(report, "   ")

        with patch.dict(os.environ, {"GEMINI_API_KEY": "g-key"}), patch(
            "crew.agents.requests.post", return_value=resp
        ) as post_mock:
            ans = agents.ask_followup(report, "How to pivot?", history=[{"role": "user", "content": "hi"}])
        self.assertEqual(ans, "Focus on B2B clinics.")
        sent_sys = post_mock.call_args.kwargs["json"]["systemInstruction"]["parts"][0]["text"]
        self.assertIn("demand and supply", sent_sys.lower())

        md_doc = agents.format_report_markdown(report)
        self.assertIn("# VentureLens Evaluation Report", md_doc)

        html_doc = agents.format_report_html(report)
        self.assertIn("<h1>VentureLens Evaluation Report</h1>", html_doc)
        self.assertNotIn("<script>alert(1)</script>", html_doc)
        self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", html_doc)

    def test_cli_single_and_compare_modes(self):
        rep_a = {"idea": "Idea A", "viability_score": 5.2, "viability_label": "Medium", "advisor": {}, "sources": []}
        rep_b = {"idea": "Idea B", "viability_score": 8.4, "viability_label": "High", "advisor": {}, "sources": []}

        with tempfile.TemporaryDirectory() as tmp:
            in_a = Path(tmp) / "a.json"
            in_b = Path(tmp) / "b.json"
            in_a.write_text(json.dumps({"idea": "Idea A"}), encoding="utf-8")
            in_b.write_text(json.dumps({"idea": "Idea B"}), encoding="utf-8")
            out_cmp = Path(tmp) / "cmp.json"
            out_html = Path(tmp) / "out.html"

            with patch("run_cli.evaluate_startup_idea", side_effect=[rep_a, rep_b]):
                run_cli.main(["--compare", str(in_a), str(in_b), "--output", str(out_cmp)])
            ranked = json.loads(out_cmp.read_text(encoding="utf-8"))
            self.assertEqual([r["idea"] for r in ranked], ["Idea B", "Idea A"])

            with patch("run_cli.evaluate_startup_idea", return_value=rep_b):
                run_cli.main(["--input", str(in_b), "--output", str(out_cmp), "--html", str(out_html)])
            self.assertIn("Idea B", out_html.read_text(encoding="utf-8"))

    def test_fastapi_routes(self):
        try:
            from fastapi.testclient import TestClient
            from app.main import app
        except TypeError as exc:
            self.skipTest(f"Host fastapi/starlette mismatch: {exc}")

        self.assertEqual(app.title, "VentureLens")
        client = TestClient(app)
        self.assertEqual(client.get("/health").json(), {"status": "ok"})
        self.assertEqual(client.post("/evaluate", json={"idea": "   "}).status_code, 400)

        stub = {"idea": "X", "viability_score": 7.0, "viability_label": "Medium", "advisor": {}, "sources": []}
        with patch("app.main.evaluate_startup_idea", return_value=stub) as eval_mock:
            ok = client.post(
                "/evaluate",
                json={"idea": "X", "stage": "MVP", "business_model": "B2B SaaS"},
                headers={"X-Gemini-Key": "g-hdr", "X-Serpapi-Key": "s-hdr"},
            )
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.json()["viability_score"], 7.0)
        self.assertEqual(eval_mock.call_args.kwargs["gemini_api_key"], "g-hdr")
        self.assertEqual(eval_mock.call_args.kwargs["serpapi_api_key"], "s-hdr")

        with patch("app.main.ask_followup", return_value="Test B2B pricing") as follow_mock:
            f_ok = client.post(
                "/followup",
                json={"report": stub, "question": "Pivot?"},
                headers={"X-Gemini-Key": "g-hdr"},
            )
        self.assertEqual(f_ok.status_code, 200)
        self.assertEqual(f_ok.json(), {"answer": "Test B2B pricing"})
        self.assertEqual(follow_mock.call_args.kwargs["gemini_api_key"], "g-hdr")

    def test_quick_triage_uses_single_gemini_call_and_zero_search(self):
        quick_payload = {
            "market_analysis": {
                "idea_understanding": {"plain_english_explanation": "Tracks reusable pallets via QR scans."},
                "demand_supply_balance": {"primary_constraint": "Demand-constrained"},
                "market_summary": {"market_size": {"tam": "$4B", "sam": "$400M", "som": "$12M"}},
            },
            "financial_analysis": {
                "unit_economics_seed": {"monthly_price": 199, "cac": 400, "monthly_churn_pct": 3}
            },
            "advisor": {
                "executive_summary": {"venture_thesis": "Clear ROI on pallet loss prevention."},
                "first_rejection_risk": {"primary_killer": "Warehouse workflow friction"},
                "validation_experiments": [{"experiment": "10 dock audits", "side_tested": "Demand"}],
                "viability_assessment": {
                    "viability_score": 7.8,
                    "scoring_breakdown": {"market_opportunity": 8, "financial_feasibility": 7.5},
                },
            },
        }
        resp = MagicMock(status_code=200)
        resp.json.return_value = {
            "candidates": [{"content": {"parts": [{"text": json.dumps(quick_payload)}]}}],
            "usageMetadata": {"promptTokenCount": 120, "candidatesTokenCount": 80, "totalTokenCount": 200},
        }
        with patch("crew.agents.load_dotenv"), patch.dict(os.environ, {"GEMINI_API_KEY": "g-key"}, clear=False), patch(
            "crew.agents.requests.post", return_value=resp
        ) as post_mock, patch("crew.agents.requests.get") as get_mock:
            report = agents.evaluate_startup_idea({"idea": "B2B pallet tracker", "depth": "quick"})

        self.assertEqual(post_mock.call_count, 1)
        get_mock.assert_not_called()
        sent_json = post_mock.call_args.kwargs["json"]
        self.assertNotIn("tools", sent_json)
        self.assertEqual(report["viability_score"], 7.8)
        self.assertEqual(report["viability_label"], "High")
        meta = report["evaluation_meta"]
        self.assertEqual(meta["depth"], "quick")
        self.assertEqual(meta["gemini_calls"], 1)
        self.assertEqual(meta["serpapi_calls"], 0)
        self.assertEqual(meta["total_tokens"], 200)

    def test_signals_cache_reuses_serpapi_results_and_respects_bypass(self):
        serp_resp = MagicMock(status_code=200)
        serp_resp.raise_for_status.return_value = None
        serp_resp.json.return_value = {
            "organic_results": [{"title": "TrackCo", "link": "https://example.com/track", "snippet": "info"}]
        }

        def fake_post(url, headers=None, json=None, timeout=None):
            text = json["contents"][0]["parts"][0]["text"]
            resp = MagicMock(status_code=200)
            if "Market Analyst" in text:
                resp.json.return_value = _gemini_envelope({"market_summary": {"growth_potential": "High"}})
            elif "Financial Analyst" in text:
                resp.json.return_value = _gemini_envelope({"unit_economics_seed": {"monthly_price": 49}})
            else:
                resp.json.return_value = _gemini_envelope({"viability_assessment": {"viability_score": 7.2}})
            return resp

        with patch("crew.agents.load_dotenv"), patch(
            "crew.agents.requests.get", return_value=serp_resp
        ) as get_mock, patch("crew.agents.requests.post", side_effect=fake_post):
            r1 = agents.evaluate_startup_idea(
                {"idea": "AI cold-chain monitor", "stage": "Idea", "target_market": "Pharma"},
                gemini_api_key="g-k",
                serpapi_api_key="s-k",
            )
            r2 = agents.evaluate_startup_idea(
                {"idea": "AI cold-chain monitor", "stage": "MVP", "target_market": "Pharma"},
                gemini_api_key="g-k",
                serpapi_api_key="s-k",
            )
            r3 = agents.evaluate_startup_idea(
                {"idea": "AI cold-chain monitor", "stage": "MVP", "target_market": "Pharma", "bypass_cache": True},
                gemini_api_key="g-k",
                serpapi_api_key="s-k",
            )

        self.assertEqual(get_mock.call_count, 6)
        self.assertFalse(r1["evaluation_meta"]["cached_signals"])
        self.assertEqual(r1["evaluation_meta"]["serpapi_calls"], 3)
        self.assertTrue(r2["evaluation_meta"]["cached_signals"])
        self.assertEqual(r2["evaluation_meta"]["serpapi_calls"], 0)
        self.assertFalse(r3["evaluation_meta"]["cached_signals"])
        self.assertEqual(r3["evaluation_meta"]["serpapi_calls"], 3)

    def test_ic_memo_export_clean_sections_and_sanitized_links(self):
        rich_report = {
            "idea": "<script>alert(1)</script> Freight auditor",
            "stage": "MVP",
            "business_model": "B2B SaaS",
            "target_market": "US distributors",
            "viability_score": 8.1,
            "viability_label": "High",
            "market_analysis": {
                "idea_understanding": {"plain_english_explanation": "Flags carrier billing duplicates."},
                "demand_supply_balance": {"primary_constraint": "Demand-constrained"},
                "market_summary": {"market_size": {"tam": "$2B", "sam": "$300M", "som": "$15M"}},
            },
            "financial_analysis": {
                "unit_economics_seed": {"monthly_price": 499, "cac": 1200, "monthly_churn_pct": 2.5}
            },
            "advisor": {
                "executive_summary": {"venture_thesis": "Fast ROI wedge."},
                "first_rejection_risk": {"primary_killer": "ERP integration friction", "why_it_kills": "Delays onboarding"},
                "validation_experiments": [{"experiment": "Audit 5 CSVs", "side_tested": "Demand", "pass_threshold": "30% find >$1k"}],
                "viability_assessment": {"scoring_breakdown": {"market_opportunity": 8.5}},
            },
            "sources": [
                {"title": "Good Ref", "link": "https://example.com/ok"},
                {"title": "Bad Link", "link": "javascript:alert(1)"},
            ],
        }
        md_doc = agents.format_report_markdown(rich_report)
        html_doc = agents.format_report_html(rich_report)
        self.assertNotIn("```json", md_doc)
        self.assertIn("First Rejection Risk", md_doc)
        self.assertIn("ERP integration friction", md_doc)
        self.assertNotIn("<pre>", html_doc)
        self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", html_doc)
        self.assertIn("https://example.com/ok", html_doc)
        self.assertNotIn("javascript:alert(1)", html_doc)

    def test_fastapi_stream_endpoint_emits_progress_and_complete(self):
        try:
            from fastapi.testclient import TestClient
            from app.main import app
        except TypeError as exc:
            self.skipTest(f"Host fastapi/starlette mismatch: {exc}")

        stub = {"idea": "StreamX", "viability_score": 7.4, "viability_label": "Medium", "advisor": {}, "sources": []}

        def fake_eval(payload, on_progress=None, gemini_api_key=None, serpapi_api_key=None):
            if on_progress:
                on_progress("search", "Gathering signals...")
                on_progress("done", "Complete.")
            return {**stub, "depth_used": payload.get("depth")}

        client = TestClient(app)
        with patch("app.main.evaluate_startup_idea", side_effect=fake_eval):
            res = client.post(
                "/evaluate/stream",
                json={"idea": "StreamX", "depth": "quick", "bypass_cache": True},
                headers={"X-Gemini-Key": "g-hdr"},
            )
        self.assertEqual(res.status_code, 200)
        self.assertIn("text/event-stream", res.headers.get("content-type", ""))
        self.assertIn('"type": "progress"', res.text)
        self.assertIn('"type": "complete"', res.text)
        self.assertIn('"depth_used": "quick"', res.text)


if __name__ == "__main__":
    unittest.main()
