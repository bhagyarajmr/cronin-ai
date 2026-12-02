"""Gemini wrapper. Every agent call includes guidelines.md.
Prints a timing line for each call so you can see what is slow."""
import json
import os
import re
import time
from pathlib import Path

from dotenv import load_dotenv
from google import genai
from google.genai import errors, types

load_dotenv()
MODEL = os.getenv("CRONIN_MODEL", "gemini-3.5-flash-lite")
FALLBACKS = [m.strip() for m in os.getenv("CRONIN_FALLBACK_MODELS", "").split(",") if m.strip()]
RETRY_CODES = {429, 500, 502, 503, 504}
WAITS = (0, 1, 3)                     # seconds to wait before each try on a busy model
_thinking_off = os.getenv("CRONIN_FAST", "1") == "1"   # skip slow "thinking" if the model allows
GUIDELINES = (Path(__file__).parent / "guidelines.md").read_text(encoding="utf-8")
_client = None


def _get_client():
    global _client
    if _client is None:
        key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
        if not key:
            raise RuntimeError("GEMINI_API_KEY is not set (see .env.example)")
        _client = genai.Client(api_key=key)
    return _client


def _config(system, temperature, json_mode):
    kw = dict(
        system_instruction=GUIDELINES + "\n\n---\n\n" + system,
        temperature=temperature,
        response_mime_type="application/json" if json_mode else "text/plain",
    )
    if _thinking_off:
        kw["thinking_config"] = types.ThinkingConfig(thinking_budget=0)
    return types.GenerateContentConfig(**kw)


def _call(model, system, prompt, temperature, json_mode):
    global _thinking_off
    try:
        return _get_client().models.generate_content(
            model=model, contents=prompt, config=_config(system, temperature, json_mode))
    except errors.APIError as e:
        if e.code == 400 and _thinking_off:      # this model doesn't accept the setting
            _thinking_off = False
            print("[llm] model rejected thinking setting, retrying without it", flush=True)
            return _get_client().models.generate_content(
                model=model, contents=prompt, config=_config(system, temperature, json_mode))
        raise


def _generate(system, prompt, temperature, json_mode):
    last = None
    for model in [MODEL] + FALLBACKS:
        for wait in WAITS:
            if wait:
                time.sleep(wait)
            t0 = time.time()
            try:
                resp = _call(model, system, prompt, temperature, json_mode)
                print(f"[llm] {model} ok in {time.time() - t0:.1f}s", flush=True)
                return resp
            except errors.APIError as e:
                last = e
                print(f"[llm] {model} error {e.code} after {time.time() - t0:.1f}s", flush=True)
                if e.code not in RETRY_CODES:
                    raise                      # wrong key / bad model name etc: don't retry
    raise last


def ask(system: str, prompt: str, json_mode: bool = False, temperature: float = 0.4):
    for attempt in (1, 2):
        resp = _generate(system, prompt, temperature, json_mode)
        text = (resp.text or "").strip()
        if not json_mode:
            return text
        try:
            text = re.sub(r"^```(?:json)?|```$", "", text, flags=re.M).strip()
            data = json.loads(text)
            if isinstance(data, dict):
                return data
        except json.JSONDecodeError:
            pass
        if attempt == 2:
            raise ValueError("Model did not return valid JSON")
