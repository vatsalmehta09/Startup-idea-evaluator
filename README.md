# VentureLens

An AI venture diligence studio and multi-stage evaluation pipeline that dissects startup ideas across Idea Anatomy, Demand vs. Supply Equilibrium, Competitive Reality, Financials, and Pre-Mortem Advisory using Google Gemini and optional SerpAPI web insights.

This project helps founders, students, and investors stress-test unit economics, competitive moats, and feasibility from a React studio frontend (`frontend/`), FastAPI service (`app/main.py`), Streamlit UI (`app.py`), or CLI (`run_cli.py`).

---

## Overview

**VentureLens** *(formerly Startup Idea Evaluator)* uses Gemini reasoning and live web search/grounding to deliver an objective, multi-layered evaluation of any startup pitch.

Each idea is analyzed through three expert AI agents:

1. Market Analyst Agent – Evaluates market trends, customer segments, and real competitors.
2. Financial Analyst Agent – Builds financial projections and breakeven models.
3. Startup Advisor Agent – Assesses strategic fit, risks, and overall viability.

It returns a structured JSON report and a Streamlit web interface for interactive exploration.

---


## Features

| Category                      | Description                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------ |
| **Market Analysis**        | Identifies trends, customer segments, and competitive landscape using SerpAPI. |
| **Financial Analysis**     | Generates financial forecasts, pricing strategies, and funding requirements.   |
| **Advisory Report**     | Provides actionable insights, risks, and strategic recommendations.            |
| **Real-World Data**        | Integrates **SerpAPI** to fetch up-to-date competitors and market signals.     |
| **AI-Driven Evaluation**   | Uses **Gemini 2.5 Flash** for advanced reasoning and scoring.                  |
| **Structured JSON Output** | Produces clean, structured data ready for dashboards or reports.               |
| **Streamlit Frontend**     | Interactive form for entering and evaluating startup ideas dynamically.        |


---

## Project Structure

```
startup-idea-evaluator/
├─ app/
│  └─ main.py               # FastAPI /health, /evaluate, /followup endpoints
├─ crew/
│  └─ agents.py             # Evaluation pipeline, unit economics, coach, exports
├─ examples/
│  └─ input_example.json    # Sample input payload
├─ frontend/                # React + TypeScript + Tailwind + shadcn/ui web app
├─ tests/
│  └─ test_evaluator.py     # Unit tests (stdlib unittest)
├─ app.py                   # Streamlit web UI
├─ run_cli.py               # Command-line interface
├─ README.md                # Project documentation
└─ requirements.txt         # Python dependencies
```

---

## Setup

1. Clone the repository:
```bash
git clone <repository-url>
cd startup-idea-evaluator
```

2. Create a Python virtual environment:
```bash
python -m venv .venv
```

3. Activate the virtual environment:
- **Windows:**
```bash
.venv\Scripts\activate
```
- **Mac/Linux:**
```bash
source .venv/bin/activate
```

4. Install dependencies:
```bash
pip install -r requirements.txt
```

5. Set your API keys (`.env` is loaded automatically):
```bash
export GEMINI_API_KEY=<your_key>    # Required
export SERPAPI_KEY=<your_key>       # Optional (enables live web search)
```

---

## Usage

### Command-Line Interface
Run the CLI interactively or pass a JSON file:
```bash
python run_cli.py
python run_cli.py --input examples/input_example.json --output output_report.json --markdown report.md
```

### Streamlit Interface
Run the Streamlit app:
```bash
streamlit run app.py
```

### React + FastAPI Web App
Start the FastAPI backend and Vite React frontend in two terminals:
```bash
uvicorn app.main:app --reload --port 8000
```
```bash
cd frontend && npm install && npm run dev
```
Open `http://localhost:5173`.

---

## Model Details

- **Gemini Model Used:** gemini-2.5-flash (JSON mode enabled)
- **Temperature:** 0.2
- **Viability Scale:** Standardized `0.0–10.0` score with `High` / `Medium` / `Low` label

---

## How It Works

1. **Input Idea** → Provide startup description, market, and competitors.
2. **Market Analysis Agent** → Generates market trends, TAM/TOM estimates, and competitor landscape.
3. **Financial Analysis Agent** → Produces revenue projections, cost breakdowns, and breakeven estimates.
4. **Advisor Agent** → Gives risks, strengths, weaknesses, actionable recommendations, and viability score.
5. **Merge Reports** → Combines outputs from all agents into a structured JSON report.

---

## Example Output

```json
{
  "idea": "AI-powered meal planner",
  "target_market": "Health-conscious urban users",
  "competitors": "MyFitnessPal, Lifesum, Yazio",
  "market_analysis": {...},
  "financial_analysis": {...},
  "advisor": {
    "risks": [...],
    "strengths": [...],
    "weaknesses": [...],
    "recommendations": [...],
    "viability_score": 6.8,
    "viability_label": "Medium"
  }
}
```

---

## Notes

- LLM outputs are probabilistic. Run multiple evaluations to get an averaged viability score.
- Streamlit interface offers a cleaner visualization for non-technical users.
- Use **lower temperature and fixed seed** for consistent results.

---

## Dependencies

- Python 3.10+
- Streamlit
- FastAPI + Uvicorn
- Requests
- Python-dotenv

---

## References

- [CrewAI Documentation](https://www.crewai.com/docs)
- [Gemini AI API](https://developers.google.com/gemini)
- [Streamlit Documentation](https://docs.streamlit.io)

---

## License

This project is open-source and licensed under the MIT License.

---

> Last updated: 2026-11-30
