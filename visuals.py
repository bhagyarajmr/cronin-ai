"""Validation for the interactive visuals and quick-check options the tutor may produce.
Gemini's output is never trusted: only these exact shapes, with clamped numbers and
short plain-text strings, ever reach the browser."""
import re

FUNCS = {"sin", "cos", "tan", "sqrt", "abs", "ln", "log", "exp", "asin", "acos", "atan"}
NAMES = FUNCS | {"x", "y", "f", "pi", "e"}
EXPR_RE = re.compile(r"^[0-9a-zA-Z+\-*/^().,\s=]{1,80}$")


def _num(v, default, lo, hi):
    try:
        v = float(v)
    except (TypeError, ValueError):
        return default
    if v != v or v in (float("inf"), float("-inf")):
        return default
    return max(lo, min(hi, v))


def _text(v, n):
    return str(v or "").strip()[:n]


def _good_expr(e):
    if not isinstance(e, str) or not EXPR_RE.match(e):
        return False
    return all(w in NAMES for w in re.findall(r"[a-zA-Z]+", e.lower()))


def validate_visual(v):
    if not isinstance(v, dict):
        return None
    kind, title = v.get("type"), _text(v.get("title"), 80)

    if kind == "function_plot":
        raw = v.get("expressions") if isinstance(v.get("expressions"), list) else []
        exprs = [e.strip() for e in raw if _good_expr(e)][:3]
        if not exprs:
            return None
        lo, hi = _num(v.get("x_min"), -10, -1000, 1000), _num(v.get("x_max"), 10, -1000, 1000)
        if hi <= lo:
            lo, hi = -10.0, 10.0
        return {"type": kind, "title": title, "expressions": exprs, "x_min": lo, "x_max": hi}

    if kind == "timeline":
        raw = v.get("events") if isinstance(v.get("events"), list) else []
        events, hidden_used = [], False
        for ev in raw[:8]:
            if not isinstance(ev, dict) or not _text(ev.get("label"), 100):
                continue
            hide = bool(ev.get("hidden")) and not hidden_used      # at most ONE hidden event
            hidden_used = hidden_used or hide
            events.append({"date": _text(ev.get("date"), 40), "label": _text(ev.get("label"), 100),
                           "detail": _text(ev.get("detail"), 240), "hidden": hide})
        return {"type": kind, "title": title, "events": events} if len(events) >= 3 else None

    if kind == "projectile":
        return {"type": kind, "title": title,
                "angle": _num(v.get("angle"), 45, 5, 85), "speed": _num(v.get("speed"), 20, 5, 60)}
    return None


def clean_options(opts):
    if not isinstance(opts, list):
        return []
    out = []
    for o in opts:
        t = _text(o, 80)
        if t and t not in out:
            out.append(t)
    return out[:4]
