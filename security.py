"""Small security helpers: rate limit, input cleaning, answer-leak check."""
import re
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request

LIMIT, WINDOW = 60, 60          # 60 requests per minute per IP
_hits = defaultdict(deque)
STUDENT_RE = re.compile(r"^[A-Za-z0-9 _.\-]{1,40}$")
SESSION_RE = re.compile(r"^[0-9a-f]{32}$")


def rate_limit(request: Request):
    ip = request.client.host if request.client else "unknown"
    now, q = time.time(), _hits[ip]
    while q and now - q[0] > WINDOW:
        q.popleft()
    if len(q) >= LIMIT:
        raise HTTPException(429, "Too many requests. Please slow down.")
    q.append(now)


def clean_student_text(text: str) -> str:
    """Remove our delimiter tags so students can't break out of the data block."""
    return re.sub(r"</?\s*(student_message|problem)\s*>", "", text or "", flags=re.I).strip()


def norm(s) -> str:
    return re.sub(r"[^a-z0-9./\-]+", " ", str(s).lower()).strip()


def leaks_answer(reply: str, answer) -> bool:
    """True if a short final answer appears as a whole word/phrase in the reply.
    Very short answers (<4 chars) and long text answers are skipped (too many false hits)."""
    a = norm(answer)
    if len(a) < 4 or len(a) > 60:
        return False
    return re.search(r"(?<![a-z0-9])" + re.escape(a) + r"(?![a-z0-9])", norm(reply)) is not None
