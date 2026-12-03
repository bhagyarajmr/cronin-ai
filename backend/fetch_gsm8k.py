"""Fetch official OpenAI GSM8K-Socratic rows via Hugging Face REST API (zero external libraries).
Usage:
  cd backend
  python fetch_gsm8k.py
"""
import json
import re
import urllib.parse
import urllib.request
from pathlib import Path

API_BASE = "https://datasets-server.huggingface.co/rows"
OUT_PATH = Path(__file__).parent / "data" / "gsm8k_socratic.json"


def _infer_topic(question: str) -> str:
    q = question.lower()
    if "%" in q or "percent" in q or "half" in q or "third" in q or "fraction" in q:
        return "percentages and fractions"
    if "hour" in q or "minute" in q or "speed" in q or "mph" in q or "mile" in q:
        return "distance speed time"
    if "ratio" in q or "twice" in q or "triple" in q or "times as many" in q:
        return "ratios and proportions"
    if "$" in q or "cost" in q or "price" in q or "earn" in q or "profit" in q:
        return "rates and earnings"
    return "linear equations"


def build_dataset(split: str = "test", total: int = 200):
    """Fetch `total` official GSM8K-Socratic rows in batches of 100 using standard library only."""
    print(f"Fetching {total} rows from openai/gsm8k (socratic/{split})...")
    records = []

    for offset in range(0, total, 100):
        length = min(100, total - offset)
        params = urllib.parse.urlencode({
            "dataset": "openai/gsm8k",
            "config": "socratic",
            "split": split,
            "offset": offset,
            "length": length,
        })
        url = f"{API_BASE}?{params}"
        req = urllib.request.Request(url, headers={"User-Agent": "CRONIN-Ai/1.0"})
        with urllib.request.urlopen(req, timeout=30) as resp:
            payload = json.loads(resp.read().decode("utf-8"))

        for entry in payload.get("rows", []):
            idx = entry["row_idx"]
            row = entry["row"]
            question = str(row["question"]).strip()
            raw_answer = str(row["answer"]).strip()

            final_match = re.search(r"####\s*(.+)$", raw_answer)
            final_answer = final_match.group(1).strip() if final_match else ""

            lines = [
                ln.strip() for ln in raw_answer.splitlines()
                if ln.strip() and not ln.strip().startswith("####")
            ]
            clean_steps = [re.sub(r"<<[^>]+>>", "", ln) for ln in lines]

            records.append({
                "id": f"gsm8k_{split}_{idx:04d}",
                "split": split,
                "subject": "Mathematics",
                "topic": _infer_topic(question),
                "difficulty": min(5, max(2, len(clean_steps))),
                "question": question,
                "socratic_steps": clean_steps,
                "final_answer": final_answer,
            })

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(records, f, indent=2, ensure_ascii=False)

    print(f"Saved {len(records)} official GSM8K-Socratic problems to {OUT_PATH}")


if __name__ == "__main__":
    build_dataset(split="test", total=200)