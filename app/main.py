from typing import Any, Dict, List, Optional
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from crew.agents import ask_followup, evaluate_startup_idea

app = FastAPI(title="Startup Idea Evaluator")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class IdeaIn(BaseModel):
    idea: str = Field(..., max_length=4000)
    stage: str = ""
    business_model: str = ""
    target_market: str = ""
    competitors: str = ""
    extra_info: str = ""


class FollowUpIn(BaseModel):
    report: Dict[str, Any]
    question: str = Field(..., max_length=2000)
    history: List[Dict[str, str]] = Field(default_factory=list)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/evaluate")
def evaluate(
    idea_in: IdeaIn,
    x_gemini_key: Optional[str] = Header(default=None),
    x_serpapi_key: Optional[str] = Header(default=None),
):
    # Sync route runs in FastAPI's threadpool so blocking HTTP calls don't stall the event loop.
    try:
        return evaluate_startup_idea(
            idea_in.model_dump(),
            gemini_api_key=x_gemini_key,
            serpapi_api_key=x_serpapi_key,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except EnvironmentError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/followup")
def followup(body: FollowUpIn, x_gemini_key: Optional[str] = Header(default=None)):
    try:
        return {"answer": ask_followup(body.report, body.question, history=body.history, gemini_api_key=x_gemini_key)}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except EnvironmentError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
