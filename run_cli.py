import argparse
import json
from pathlib import Path
from crew.agents import evaluate_startup_idea, format_report_html, format_report_markdown


def _prompt_payload():
    print("--- Startup Idea Evaluator CLI ---")
    idea = input("Idea description: ").strip()
    stage = input("Stage (Idea / MVP / Early Revenue, optional): ").strip()
    business_model = input("Business model (e.g. B2B SaaS, optional): ").strip()
    target_market = input("Target market / industry: ").strip()
    competitors = input("Known competitors (comma-separated, optional): ").strip()
    extra_info = input("Extra info (optional): ").strip()
    return {
        "idea": idea,
        "stage": stage,
        "business_model": business_model,
        "target_market": target_market,
        "competitors": competitors,
        "extra_info": extra_info,
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description="Evaluate a startup idea via Gemini and SerpAPI.")
    parser.add_argument("--input", "-i", help="Path to JSON payload (defaults to interactive prompts).")
    parser.add_argument("--compare", nargs="+", help="Compare multiple JSON idea files and rank by viability score.")
    parser.add_argument("--stage", default="", help="Override startup stage (Idea, MVP, Early Revenue).")
    parser.add_argument("--model", default="", help="Override business model (B2B SaaS, Consumer, etc.).")
    parser.add_argument("--output", "-o", default="output_report.json", help="JSON output path.")
    parser.add_argument("--markdown", "-m", help="Optional Markdown report output path.")
    parser.add_argument("--html", help="Optional printable HTML report output path.")
    args = parser.parse_args(argv)

    if args.compare:
        ranked = []
        for path in args.compare:
            payload = json.loads(Path(path).read_text(encoding="utf-8"))
            if args.stage:
                payload.setdefault("stage", args.stage)
            if args.model:
                payload.setdefault("business_model", args.model)
            rep = evaluate_startup_idea(payload)
            ranked.append(rep)
        ranked.sort(key=lambda r: r.get("viability_score") if r.get("viability_score") is not None else -1.0, reverse=True)
        Path(args.output).write_text(json.dumps(ranked, indent=2), encoding="utf-8")
        print("\nRanked Comparison:")
        for idx, r in enumerate(ranked, 1):
            print(f"{idx}. [{r.get('viability_score') or 'N/A'}/10 {r.get('viability_label') or ''}] {r['idea'][:60]}")
        print(f"Comparison written to {args.output}")
        return

    payload = json.loads(Path(args.input).read_text(encoding="utf-8")) if args.input else _prompt_payload()
    if args.stage:
        payload["stage"] = args.stage
    if args.model:
        payload["business_model"] = args.model

    print("\nEvaluating idea via Gemini + SerpAPI...")
    report = evaluate_startup_idea(payload, on_progress=lambda _s, msg: print(f"-> {msg}"))

    Path(args.output).write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Report written to {args.output}")

    if args.markdown:
        Path(args.markdown).write_text(format_report_markdown(report), encoding="utf-8")
        print(f"Markdown report written to {args.markdown}")
    if args.html:
        Path(args.html).write_text(format_report_html(report), encoding="utf-8")
        print(f"HTML report written to {args.html}")


if __name__ == "__main__":
    main()
