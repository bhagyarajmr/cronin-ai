"""SQLite: saved sessions + learning progress. All queries are parameterised."""
import json
import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).parent / "cronin.db"


def _conn():
    c = sqlite3.connect(DB_PATH)
    c.row_factory = sqlite3.Row
    return c


def init_db():
    with _conn() as c:
        c.execute("""CREATE TABLE IF NOT EXISTS attempts (
            id INTEGER PRIMARY KEY AUTOINCREMENT, student TEXT NOT NULL,
            subject TEXT, topic TEXT, kind TEXT, difficulty INTEGER,
            score REAL, verdict TEXT, mistake TEXT,
            hints_used INTEGER DEFAULT 0, revealed INTEGER DEFAULT 0,
            ts TEXT DEFAULT CURRENT_TIMESTAMP)""")
        c.execute("""CREATE TABLE IF NOT EXISTS sessions (
            id TEXT PRIMARY KEY, student TEXT NOT NULL, state TEXT NOT NULL,
            updated TEXT DEFAULT CURRENT_TIMESTAMP)""")


def save_session(sid, student, state):
    with _conn() as c:
        c.execute("""INSERT INTO sessions (id, student, state) VALUES (?,?,?)
                     ON CONFLICT(id) DO UPDATE SET state=excluded.state,
                     updated=CURRENT_TIMESTAMP""", (sid, student, json.dumps(state)))


def load_session(sid):
    with _conn() as c:
        r = c.execute("SELECT student, state FROM sessions WHERE id=?", (sid,)).fetchone()
    return (r["student"], json.loads(r["state"])) if r else None


def log_attempt(student, a, score, verdict, mistake="", hints_used=0, revealed=0):
    with _conn() as c:
        c.execute("""INSERT INTO attempts (student, subject, topic, kind, difficulty, score,
                     verdict, mistake, hints_used, revealed) VALUES (?,?,?,?,?,?,?,?,?,?)""",
                  (student, a.get("subject"), a.get("topic"), a.get("kind"), a.get("difficulty"),
                   score, verdict, mistake, hints_used, revealed))


def topic_stats(student):
    with _conn() as c:
        rows = c.execute("""SELECT subject, topic, COUNT(*) AS attempts,
                ROUND(AVG(score),2) AS avg_score, SUM(hints_used) AS hints,
                SUM(revealed) AS reveals FROM attempts WHERE student=?
                GROUP BY subject, topic ORDER BY avg_score ASC""", (student,)).fetchall()
    return [dict(r) for r in rows]


def recent_mistakes(student, limit=5):
    with _conn() as c:
        rows = c.execute("""SELECT mistake FROM attempts WHERE student=? AND mistake!=''
                            ORDER BY id DESC LIMIT ?""", (student, limit)).fetchall()
    return [r["mistake"] for r in rows]


def list_sessions(student, limit=30):
    """Newest chats first, with just enough info for the sidebar list."""
    with _conn() as c:
        rows = c.execute("""SELECT id, state, updated FROM sessions WHERE student=?
                            ORDER BY updated DESC, rowid DESC LIMIT ?""", (student, limit)).fetchall()
    out = []
    for r in rows:
        try:
            s = json.loads(r["state"])
        except ValueError:
            continue
        a = s.get("analysis") or {}
        title = (s.get("problem") or "").strip().split("\n")[0][:70] or "Untitled"
        status = "solved" if s.get("solved") else "revealed" if s.get("revealed") else "active"
        out.append({"id": r["id"], "updated": r["updated"], "title": title,
                    "subject": a.get("subject"), "topic": a.get("topic"), "status": status})
    return out


def delete_session(sid, student):
    with _conn() as c:
        cur = c.execute("DELETE FROM sessions WHERE id=? AND student=?", (sid, student))
    return cur.rowcount > 0
