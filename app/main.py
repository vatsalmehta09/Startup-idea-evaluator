import json
import queue
import threading
import time
from typing import Any, Dict, List, Optional
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from crew.agents import ask_followup, evaluate_startup_idea

app = FastAPI(title="VentureLens")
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
    depth: str = "deep"
    bypass_cache: bool = False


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


@app.post("/evaluate/stream")
def evaluate_stream(
    idea_in: IdeaIn,
    x_gemini_key: Optional[str] = Header(default=None),
    x_serpapi_key: Optional[str] = Header(default=None),
):
    payload = idea_in.model_dump()
    if not (payload.get("idea") or "").strip():
        raise HTTPException(status_code=400, detail="Startup idea description cannot be empty.")

    events: queue.Queue = queue.Queue()
    started = time.monotonic()

    def on_progress(step: str, message: str) -> None:
        events.put(
            {
                "type": "progress",
                "step": step,
                "message": message,
                "elapsed_ms": int((time.monotonic() - started) * 1000),
            }
        )

    def worker() -> None:
        try:
            report = evaluate_startup_idea(
                payload,
                on_progress=on_progress,
                gemini_api_key=x_gemini_key,
                serpapi_api_key=x_serpapi_key,
            )
            events.put({"type": "complete", "report": report})
        except ValueError as exc:
            events.put({"type": "error", "status": 400, "detail": str(exc)})
        except EnvironmentError as exc:
            events.put({"type": "error", "status": 503, "detail": str(exc)})
        except Exception as exc:
            events.put({"type": "error", "status": 500, "detail": str(exc)})
        finally:
            events.put(None)

    threading.Thread(target=worker, daemon=True).start()

    def stream_lines():
        while True:
            item = events.get()
            if item is None:
                break
            yield f"data: {json.dumps(item, ensure_ascii=False)}\n\n"

    return StreamingResponse(
        stream_lines(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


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


@app.post("/evaluate/stream")
def evaluate_stream(
    idea_in: IdeaIn,
    x_gemini_key: Optional[str] = Header(default=None),
    x_serpapi_key: Optional[str] = Header(default=None),
):
    payload = idea_in.model_dump()
    if not (payload.get("idea") or "").strip():
        raise HTTPException(status_code=400, detail="Startup idea description cannot be empty.")

    events: queue.Queue = queue.Queue()
    started = time.monotonic()

    def on_progress(step: str, message: str) -> None:
        events.put(
            {
                "type": "progress",
                "step": step,
                "message": message,
                "elapsed_ms": int((time.monotonic() - started) * 1000),
            }
        )

    def worker() -> None:
        try:
            report = evaluate_startup_idea(
                payload,
                on_progress=on_progress,
                gemini_api_key=x_gemini_key,
                serpapi_api_key=x_serpapi_key,
            )
            events.put({"type": "complete", "report": report})
        except ValueError as exc:
            events.put({"type": "error", "status": 400, "detail": str(exc)})
        except EnvironmentError as exc:
            events.put({"type": "error", "status": 503, "detail": str(exc)})
        except Exception as exc:
            events.put({"type": "error", "status": 500, "detail": str(exc)})
        finally:
            events.put(None)

    threading.Thread(target=worker, daemon=True).start()

    def stream_lines():
        while True:
            item = events.get()
            if item is None:
                break
            yield f"data: {json.dumps(item, ensure_ascii=False)}\n\n"

    return StreamingResponse(
        stream_lines(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
