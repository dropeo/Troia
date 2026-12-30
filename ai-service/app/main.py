"""CyberShield AI service (FastAPI).

  GET  /health    liveness + whether the local LLM is reachable
  GET  /metrics   evaluation of the trained model (from train.py)
  POST /classify  classify one HTTP request line, with risk score and evidence
  POST /report    incident report written by a local LLM (Ollama, through LangChain)

Only the Spring API calls this service, with a shared key in the X-Service-Key header.
The LLM only writes text: it has no tools and cannot run commands or restores.
"""
import json
import os
import secrets
import threading
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from .model import load, predict

MODEL_DIR = Path(__file__).resolve().parent.parent / "model"
SERVICE_KEY = os.environ.get("AI_SERVICE_KEY", "")
OLLAMA_URL = os.environ.get("OLLAMA_URL", "")  # empty = no LLM in this deployment
OLLAMA_MODEL = os.environ.get("OLLAMA_MODEL", "llama3.2:3b")

app = FastAPI(title="CyberShield AI", docs_url=None, redoc_url=None, openapi_url=None)  # no public API explorer or schema
model = load(str(MODEL_DIR / "model.pt"))
metrics = json.loads((MODEL_DIR / "metrics.json").read_text())


def require_key(x_service_key: str = Header(default="")):
    # Constant-time compare, in bytes because compare_digest refuses text with non-ASCII characters; with no key configured the service refuses every protected call
    if not SERVICE_KEY or not secrets.compare_digest(x_service_key.encode(), SERVICE_KEY.encode()):
        raise HTTPException(status_code=401, detail="Unauthorized")


class ClassifyRequest(BaseModel):
    request: str = Field(min_length=1, max_length=2000)


class ReportRequest(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    context: str = Field(min_length=1, max_length=6000)


def llm():
    """Returns a LangChain chat model for the local Ollama, or None when none is configured."""
    if not OLLAMA_URL:
        return None
    from langchain_ollama import ChatOllama  # imported lazily: not needed when there is no LLM
    return ChatOllama(base_url=OLLAMA_URL, model=OLLAMA_MODEL, temperature=0.2, num_predict=300)  # ~75 s at CPU speed


@app.get("/health")
def health():
    return {"status": "UP", "llm": "configured" if OLLAMA_URL else "not configured", "model": OLLAMA_MODEL if OLLAMA_URL else None}


@app.get("/metrics", dependencies=[Depends(require_key)])
def get_metrics():
    return metrics


@app.post("/classify", dependencies=[Depends(require_key)])
def classify(body: ClassifyRequest):
    return predict(model, body.request)


_llm_busy = threading.Lock()

SYSTEM_PROMPT = (
    "You are a senior IT administrator writing an incident report for the operations team. "
    "Use only the facts given. Write in English with these sections: Summary, Impact, Likely cause, "
    "Recommended investigation steps, Recovery and prevention. Maximum 200 words. Never invent hosts, numbers or results. "
    "You cannot execute anything: recommend actions for a human to approve."
)


@app.post("/report", dependencies=[Depends(require_key)])
def report(body: ReportRequest):
    chat = llm()
    if chat is None:
        raise HTTPException(status_code=503, detail="LLM not available in this deployment (runs locally with Ollama)")
    # One report at a time: a CPU-only LLM would slow every request down if several ran in parallel
    if not _llm_busy.acquire(blocking=False):
        raise HTTPException(status_code=429, detail="Another report is being generated, try again in a minute")
    try:
        out = chat.invoke([("system", SYSTEM_PROMPT), ("human", f"Incident: {body.title}\n\nFacts:\n{body.context}")])
    except Exception:
        # Ollama down or model missing: say so, without leaking internals
        raise HTTPException(status_code=503, detail="Local LLM unreachable")
    finally:
        _llm_busy.release()
    return {"model": OLLAMA_MODEL, "report": out.content}
