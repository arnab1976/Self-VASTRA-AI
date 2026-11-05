"""Model gateway: one interface, swappable providers.

Providers
- demo:               offline, deterministic fallbacks (no key, no cost)
- gemini:             Google Gemini API (default model gemini-2.5-flash-lite)
- openrouter:         OpenRouter, OpenAI-compatible (e.g. meta-llama/llama-3.2-11b-vision-instruct)
- openai_compatible:  any /chat/completions endpoint, e.g. Ollama or vLLM serving Llama 3.2 Vision

Every call: one image at most, JSON reply, at most 2 schema-repair attempts, timeout, token + cost accounting.
On any failure the caller's deterministic fallback is used and the result is flagged so it goes to review.
"""
from __future__ import annotations

import base64
import io
import json
import logging
import re
import time
from dataclasses import dataclass, field
from typing import Callable

import httpx
from PIL import Image

from ..config import Settings, get_settings

log = logging.getLogger("vastra.llm")
IMAGE_TOKENS_EST = 258  # one <=768px tile on Gemini-class models


@dataclass
class LLMResult:
    data: dict
    live: bool
    tokens_in: int = 0
    tokens_out: int = 0
    cost_usd: float = 0.0
    estimated: bool = True
    error: str | None = None
    attempts: int = 0
    latency_ms: int = 0
    notes: list[str] = field(default_factory=list)


def parse_json(text: str) -> dict:
    t = re.sub(r"```(?:json)?", "", text or "", flags=re.I).strip()
    a, b = t.find("{"), t.rfind("}")
    if a < 0 or b < a:
        raise ValueError("No JSON object in reply")
    return json.loads(t[a : b + 1])


def downscale_jpeg(path: str, max_px: int) -> tuple[str, str]:
    with Image.open(path) as im:
        im = im.convert("RGB")
        im.thumbnail((max_px, max_px), Image.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=85)
    return "image/jpeg", base64.b64encode(buf.getvalue()).decode()


class ModelGateway:
    def __init__(self, settings: Settings | None = None):
        self.s = settings or get_settings()

    @property
    def live(self) -> bool:
        return self.s.llm_provider != "demo"

    def _cost(self, tin: int, tout: int) -> float:
        return tin / 1e6 * self.s.llm_price_in_per_m + tout / 1e6 * self.s.llm_price_out_per_m

    def _raw(self, prompt: str, image: tuple[str, str] | None) -> tuple[str, int, int]:
        s = self.s
        base = s.resolved_base_url
        with httpx.Client(timeout=s.llm_timeout_s) as client:
            if s.llm_provider == "gemini":
                parts: list[dict] = [{"text": prompt}]
                if image:
                    parts.append({"inline_data": {"mime_type": image[0], "data": image[1]}})
                r = client.post(f"{base}/models/{s.llm_model}:generateContent",
                                headers={"x-goog-api-key": s.llm_api_key},
                                json={"contents": [{"role": "user", "parts": parts}],
                                      "generationConfig": {"temperature": 0.1, "responseMimeType": "application/json"}})
                r.raise_for_status()
                j = r.json()
                text = "".join(p.get("text", "") for p in j.get("candidates", [{}])[0].get("content", {}).get("parts", []))
                u = j.get("usageMetadata", {})
                return text, u.get("promptTokenCount", 0), u.get("candidatesTokenCount", 0)
            content: object = prompt
            if image:
                content = [{"type": "text", "text": prompt},
                           {"type": "image_url", "image_url": {"url": f"data:{image[0]};base64,{image[1]}"}}]
            headers = {"Content-Type": "application/json"}
            if s.llm_api_key:
                headers["Authorization"] = f"Bearer {s.llm_api_key}"
            if s.llm_provider == "openrouter":
                headers["X-Title"] = "VASTRA AI"
            r = client.post(f"{base}/chat/completions", headers=headers,
                            json={"model": s.llm_model, "temperature": 0.1, "messages": [{"role": "user", "content": content}]})
            r.raise_for_status()
            j = r.json()
            u = j.get("usage", {})
            return j["choices"][0]["message"]["content"] or "", u.get("prompt_tokens", 0), u.get("completion_tokens", 0)

    def json_call(self, prompt: str, image_path: str | None, fallback: Callable[[], dict], max_px: int | None = None) -> LLMResult:
        t0 = time.time()
        est_in = len(prompt) // 4 + (IMAGE_TOKENS_EST if image_path else 0)
        if not self.live:
            data = fallback()
            est_out = len(json.dumps(data)) // 4
            return LLMResult(data=data, live=False, tokens_in=est_in, tokens_out=est_out,
                             cost_usd=self._cost(est_in, est_out), estimated=True, latency_ms=int((time.time() - t0) * 1000))
        image = downscale_jpeg(image_path, max_px or self.s.llm_image_max_px) if image_path else None
        p, tin_total, tout_total, notes = prompt, 0, 0, []
        for attempt in (1, 2):
            try:
                text, tin, tout = self._raw(p, image)
                tin_total += tin or est_in
                tout_total += tout or len(text) // 4
                try:
                    return LLMResult(data=parse_json(text), live=True, tokens_in=tin_total, tokens_out=tout_total,
                                     cost_usd=self._cost(tin_total, tout_total), estimated=not tin, attempts=attempt,
                                     latency_ms=int((time.time() - t0) * 1000), notes=notes)
                except (ValueError, json.JSONDecodeError):
                    notes.append(f"Reply was not valid JSON (attempt {attempt}/2): schema repair")
                    p = prompt + "\n\nYour previous reply was not valid JSON. Return only the JSON object, with no prose."
            except Exception as e:  # network, auth, quota, provider error
                log.warning("model call failed: %s", e)
                return LLMResult(data=fallback(), live=False, tokens_in=tin_total, tokens_out=tout_total,
                                 cost_usd=self._cost(tin_total, tout_total), error=f"{type(e).__name__}: {str(e)[:200]}",
                                 attempts=attempt, latency_ms=int((time.time() - t0) * 1000), notes=notes)
        notes.append("Schema repair limit reached (2); using fallback")
        return LLMResult(data=fallback(), live=False, tokens_in=tin_total, tokens_out=tout_total,
                         cost_usd=self._cost(tin_total, tout_total), error="invalid_json", attempts=2,
                         latency_ms=int((time.time() - t0) * 1000), notes=notes)

    def ping(self) -> dict:
        if not self.live:
            return {"ok": True, "provider": "demo"}
        try:
            text, tin, tout = self._raw('Reply with JSON only: {"ok": true}', None)
            return {"ok": True, "provider": self.s.llm_provider, "model": self.s.llm_model, "reply": text[:120], "tokens": tin + tout}
        except Exception as e:
            return {"ok": False, "provider": self.s.llm_provider, "error": str(e)[:200]}
