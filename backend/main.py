"""CRONIN API.  Run:  uvicorn main:app --reload"""
import logging
import os
import uuid
from typing import List, Optional

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

import db
from dataset_service import load_dataset, recommend_practice
from graph import build_graph
from security import SESSION_RE, STUDENT_RE, clean_student_text, rate_limit

load_dotenv()
log = logging.getLogger("cronin")
app = FastAPI(title="CRONIN API")
app.add_middleware(CORSMiddleware,
                   allow_origins=[os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")],
                   allow_methods=["GET", "POST", "DELETE"], allow_headers=["Content-Type"])
db.init_db()
graph = build_graph()


# ---------- request models (size limits = basic abuse protection) ----------
def _check_student(v: str) -> str:
    if not STUDENT_RE.match(v or ""):
        raise ValueError("Name must be 1-40 letters, numbers, spaces, _ . -")
    return v.strip()


class StartIn(BaseModel):
    student: str
    problem: str = Field(min_length=3, max_length=4000)
    _v = field_validator("student")(_check_student)


class CodeResult(BaseModel):
    call: str = Field(max_length=200)
    expected: str = Field(max_length=200)
    actual: str = Field("", max_length=200)
    passed: bool
    error: str = Field("", max_length=300)


class AnswerIn(BaseModel):
    text: str = Field("", max_length=4000)
    code: Optional[str] = Field(None, max_length=8000)
    code_results: List[CodeResult] = Field(default_factory=list, max_length=20)


# ---------- helpers ----------
def public_view(sid, s):
    """What the browser may see. NEVER includes the reference solution or answer."""
    a = s.get("analysis", {})
    status = "solved" if s.get("solved") else "revealed" if s.get("revealed") else "active"
    return {
        "session_id": sid, "status": status, "reply": s.get("reply", ""),
        "history": s.get("history", []), "hint_level": min(s.get("hint_level", 0), 3),
        "max_hints": 3, "verdict": s.get("evaluation", {}).get("verdict"),
        "analysis": {k: a.get(k) for k in
                     ("subject", "topic", "difficulty", "kind", "language", "starter_code", "tests")},
    }


def get_owned_session(sid, student):
    if not SESSION_RE.match(sid):
        raise HTTPException(400, "Bad session id")
    found = db.load_session(sid)
    if not found or found[0] != student:
        raise HTTPException(404, "Session not found")
    return found[1]


def run_turn(sid, state, action, text="", code_results=None):
    payload = {**state, "action": action, "user_input": text, "code_results": code_results or []}
    try:
        new = graph.invoke(payload)
    except Exception:
        log.exception("graph failed")  # details stay in server logs only
        raise HTTPException(502, "The tutor is unavailable right now. Please try again.")
    db.save_session(sid, new["student"], new)
    return public_view(sid, new)


def require_active(s):
    if s.get("solved") or s.get("revealed"):
        raise HTTPException(400, "This problem is finished. Start a new one.")


# ---------- endpoints ----------
@app.post("/api/session/start", dependencies=[Depends(rate_limit)])
def start(body: StartIn):
    sid = uuid.uuid4().hex
    state = {"student": body.student}
    return run_turn(sid, state, "new_problem", clean_student_text(body.problem))


@app.post("/api/session/{sid}/answer", dependencies=[Depends(rate_limit)])
def answer(sid: str, body: AnswerIn, student: str = Query(...)):
    s = get_owned_session(sid, _check_student(student))
    text = clean_student_text(body.text)
    if body.code:
        text += f"\n\n```python\n{clean_student_text(body.code)}\n```"
    if not text.strip():
        raise HTTPException(400, "Write an answer or submit some code.")
    return run_turn(sid, s, "answer", text, [r.model_dump() for r in body.code_results])


@app.post("/api/session/{sid}/hint", dependencies=[Depends(rate_limit)])
def hint(sid: str, student: str = Query(...)):
    s = get_owned_session(sid, _check_student(student))
    require_active(s)
    if s.get("hint_level", 0) >= 3:
        raise HTTPException(400, "No more hints. Try again or ask to see the solution.")
    return run_turn(sid, s, "hint")


@app.post("/api/session/{sid}/visual", dependencies=[Depends(rate_limit)])
def visual(sid: str, student: str = Query(...)):
    s = get_owned_session(sid, _check_student(student))
    require_active(s)
    return run_turn(sid, s, "visual")


@app.post("/api/session/{sid}/quickcheck", dependencies=[Depends(rate_limit)])
def quickcheck(sid: str, student: str = Query(...)):
    s = get_owned_session(sid, _check_student(student))
    require_active(s)
    return run_turn(sid, s, "quickcheck")


@app.post("/api/session/{sid}/reveal", dependencies=[Depends(rate_limit)])
def reveal(sid: str, student: str = Query(...)):
    s = get_owned_session(sid, _check_student(student))
    require_active(s)
    return run_turn(sid, s, "reveal")


@app.get("/api/session/{sid}", dependencies=[Depends(rate_limit)])
def get_session(sid: str, student: str = Query(...)):
    return public_view(sid, get_owned_session(sid, _check_student(student)))


@app.get("/api/sessions/{student}", dependencies=[Depends(rate_limit)])
def list_sessions(student: str):
    return {"sessions": db.list_sessions(_check_student(student))}


@app.delete("/api/session/{sid}", dependencies=[Depends(rate_limit)])
def remove_session(sid: str, student: str = Query(...)):
    student = _check_student(student)
    get_owned_session(sid, student)          # 404 if it isn't this student's chat
    db.delete_session(sid, student)
    return {"deleted": True}


@app.get("/api/progress/{student}", dependencies=[Depends(rate_limit)])
def progress(student: str):
    student = _check_student(student)
    stats = db.topic_stats(student)
    return {"student": student, "topics": stats,
            "weak_topics": [s["topic"] for s in stats
                            if s["avg_score"] is not None and s["avg_score"] < 0.6]}

@app.get("/api/dataset/practice/{student}", dependencies=[Depends(rate_limit)])
def practice_problem(student: str):
    student = _check_student(student)
    stats = db.topic_stats(student)
    weak = [s["topic"] for s in stats if s["avg_score"] is not None and s["avg_score"] < 0.6]
    rec = recommend_practice(weak)
    if not rec:
        raise HTTPException(404, "Dataset not available")
    return {"student": student, "weak_topics": weak, "recommendation": rec}


@app.get("/api/dataset/stats")
def dataset_stats():
    items = load_dataset()
    topics = sorted({it.get("topic", "general") for it in items})
    return {"dataset": "GSM8K-Socratic (OpenAI)", "total_problems": len(items), "topics": topics}