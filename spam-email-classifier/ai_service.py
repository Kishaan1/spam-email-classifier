"""
ai_service.py
-------------
Optional external AI security analysis service for SENTINEL AI.
Supports auto-detection and direct configuration for:
- Google Gemini (AIza... AI Studio & AQ.... Vertex Express)
- OpenAI (sk-...)
- Anthropic Claude (sk-ant-...)
- Groq (gsk_...)
- OpenRouter (sk-or-...)
- Any OpenAI-compatible custom endpoint (base_url)

Standard ML Analysis never calls this module.
All API keys remain strictly on the backend and are never logged or returned.
"""

import json
import os
from pathlib import Path
import socket
from typing import Any, Dict, Optional
import urllib.error
import urllib.request

BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = BASE_DIR / ".env"

SUPPORTED_MODELS = {
    "auto": ["auto (best default for key)"],
    "gemini": ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"],
    "openai": ["gpt-4o-mini", "gpt-4o"],
    "anthropic": ["claude-3-5-haiku-latest", "claude-3-5-sonnet-latest"],
    "groq": ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"],
    "openrouter": ["openai/gpt-4o-mini", "google/gemini-2.0-flash-001"],
    "custom": ["gpt-4o-mini"],
}

DEFAULT_MODEL_FOR_PROVIDER = {
    "gemini": "gemini-2.5-flash",
    "openai": "gpt-4o-mini",
    "anthropic": "claude-3-5-haiku-latest",
    "groq": "llama-3.3-70b-versatile",
    "openrouter": "openai/gpt-4o-mini",
    "custom": "gpt-4o-mini",
}


def _load_env_file() -> None:
    """Load key=value pairs from local .env into os.environ if present."""
    if not ENV_PATH.exists():
        return
    try:
        for line in ENV_PATH.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k and k not in os.environ:
                os.environ[k] = v
    except OSError:
        pass


_load_env_file()

_ai_config: Dict[str, str] = {
    "provider": os.environ.get("SENTINEL_AI_PROVIDER", "auto").lower(),
    "model": os.environ.get("SENTINEL_AI_MODEL", "auto (best default for key)"),
    "base_url": os.environ.get("SENTINEL_AI_BASE_URL", ""),
    "api_key": os.environ.get("SENTINEL_AI_KEY", ""),
}


def detect_provider_from_key(api_key: str) -> str:
    """Infer AI provider from standard API key prefixes."""
    k = api_key.strip()
    if k.startswith("AIza") or k.startswith("AQ."):
        return "gemini"
    if k.startswith("sk-ant-"):
        return "anthropic"
    if k.startswith("sk-or-"):
        return "openrouter"
    if k.startswith("gsk_"):
        return "groq"
    if k.startswith("sk-"):
        return "openai"
    return "openai"


def _persist_env_file() -> None:
    """Persist current config to local .env (gitignored)."""
    lines = [
        f"SENTINEL_AI_PROVIDER={_ai_config['provider']}",
        f"SENTINEL_AI_MODEL={_ai_config['model']}",
    ]
    if _ai_config.get("base_url"):
        lines.append(f"SENTINEL_AI_BASE_URL={_ai_config['base_url']}")
    if _ai_config.get("api_key"):
        lines.append(f"SENTINEL_AI_KEY={_ai_config['api_key']}")
    ENV_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")


def _resolved_provider_and_model() -> tuple[str, str]:
    key = _ai_config.get("api_key", "").strip()
    prov = _ai_config.get("provider", "auto").lower()
    mod = _ai_config.get("model", "").strip()

    if prov == "auto":
        prov = detect_provider_from_key(key) if key else "gemini"
    if not mod or mod.startswith("auto"):
        mod = DEFAULT_MODEL_FOR_PROVIDER.get(prov, "gpt-4o-mini")
    return prov, mod


def get_public_ai_status() -> Dict[str, Any]:
    """Return safe, non-secret status for the frontend UI."""
    key = _ai_config.get("api_key", "").strip()
    configured = bool(key and key != "your_api_key_here")
    masked = f"••••{key[-4:]}" if configured and len(key) >= 4 else ("••••" if configured else "")
    resolved_prov, resolved_mod = _resolved_provider_and_model()

    return {
        "configured": configured,
        "provider": _ai_config.get("provider", "auto"),
        "resolved_provider": resolved_prov,
        "model": _ai_config.get("model", "auto (best default for key)"),
        "resolved_model": resolved_mod,
        "base_url": _ai_config.get("base_url", ""),
        "masked_key": masked,
        "status": "connected" if configured else "not_configured",
        "supported_models": SUPPORTED_MODELS,
    }


def save_ai_config(
    provider: str,
    model: str,
    api_key: Optional[str] = None,
    base_url: Optional[str] = None,
) -> Dict[str, Any]:
    """Update provider, model, optional base_url, and optionally API key on the backend."""
    prov = (provider or "auto").strip().lower()
    if prov not in SUPPORTED_MODELS:
        raise ValueError(f"Unsupported AI provider: {prov}")

    mod = (model or SUPPORTED_MODELS[prov][0]).strip()
    _ai_config["provider"] = prov
    _ai_config["model"] = mod
    if base_url is not None:
        _ai_config["base_url"] = base_url.strip()
    if api_key is not None and api_key.strip():
        _ai_config["api_key"] = api_key.strip()
        # If user kept provider on auto or mismatched prefix while pasting a new key, auto-select matching provider if auto
        if prov == "auto":
            _ai_config["model"] = "auto (best default for key)"

    _persist_env_file()
    return get_public_ai_status()


def remove_ai_key() -> Dict[str, Any]:
    """Remove stored API key from backend memory and .env."""
    _ai_config["api_key"] = ""
    os.environ.pop("SENTINEL_AI_KEY", None)
    _persist_env_file()
    return get_public_ai_status()


def _extract_json_block(raw_text: str) -> Dict[str, Any]:
    """Parse JSON from model output, stripping markdown code fences if present."""
    text = raw_text.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return json.loads(text)


def _call_provider(prompt: str, timeout: int = 12) -> str:
    """Invoke the configured external AI provider over HTTPS with a strict timeout."""
    key = _ai_config.get("api_key", "").strip()
    if not key or key == "your_api_key_here":
        raise RuntimeError("No AI API key is configured.")

    provider, model = _resolved_provider_and_model()
    custom_url = _ai_config.get("base_url", "").strip()

    if provider == "gemini":
        if key.startswith("AQ."):
            url = f"https://aiplatform.googleapis.com/v1/publishers/google/models/{model}:generateContent?key={key}"
        else:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
        payload = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.2, "responseMimeType": "application/json"},
        }
        headers = {"Content-Type": "application/json"}
    elif provider == "anthropic":
        url = "https://api.anthropic.com/v1/messages"
        payload = {
            "model": model,
            "max_tokens": 700,
            "system": "You are an email security analyst. Respond only with valid JSON.",
            "messages": [{"role": "user", "content": prompt}],
        }
        headers = {
            "Content-Type": "application/json",
            "x-api-key": key,
            "anthropic-version": "2023-06-01",
        }
    else:
        # OpenAI, Groq, OpenRouter, or Custom OpenAI-compatible
        endpoint_map = {
            "openai": "https://api.openai.com/v1/chat/completions",
            "groq": "https://api.groq.com/openai/v1/chat/completions",
            "openrouter": "https://openrouter.ai/api/v1/chat/completions",
        }
        url = custom_url if (provider == "custom" and custom_url) else endpoint_map.get(provider, endpoint_map["openai"])
        payload = {
            "model": model,
            "temperature": 0.2,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": "You are an email security analyst. Respond only with valid JSON."},
                {"role": "user", "content": prompt},
            ],
        }
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {key}",
        }

    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        if err.code in (400, 401, 403):
            raise RuntimeError(f"AI API key was rejected or is invalid (HTTP {err.code}).")
        if err.code == 429:
            raise RuntimeError("AI provider rate limit exceeded (HTTP 429). Please try again shortly.")
        raise RuntimeError(f"AI provider returned HTTP {err.code}.")
    except (urllib.error.URLError, socket.timeout, TimeoutError):
        raise RuntimeError("AI provider request timed out or could not be reached.")

    if provider == "gemini":
        candidates = body.get("candidates") or []
        if not candidates:
            raise RuntimeError("AI provider returned an empty response.")
        parts = candidates[0].get("content", {}).get("parts") or []
        return str(parts[0].get("text", "")) if parts else ""
    if provider == "anthropic":
        content = body.get("content") or []
        if not content:
            raise RuntimeError("AI provider returned an empty response.")
        return str(content[0].get("text", ""))
    choices = body.get("choices") or []
    if not choices:
        raise RuntimeError("AI provider returned an empty response.")
    return str(choices[0].get("message", {}).get("content", ""))


def test_ai_connection() -> Dict[str, Any]:
    """Verify that the currently configured API key can reach the AI provider."""
    status = get_public_ai_status()
    if not status["configured"]:
        return {"ok": False, "message": "No API key configured."}

    try:
        raw = _call_provider('Return JSON: {"status": "ok"}', timeout=10)
        parsed = _extract_json_block(raw)
        if isinstance(parsed, dict):
            return {
                "ok": True,
                "message": f"Connected to {status['resolved_provider']} ({status['resolved_model']}).",
            }
        return {"ok": False, "message": "Unexpected response format from provider."}
    except Exception as err:
        return {"ok": False, "message": str(err)}


def analyze_with_ai(subject: str, body: str, ml_label: str, ml_confidence_pct: float) -> Dict[str, Any]:
    """
    Run secondary AI security analysis without altering the local ML prediction.
    Returns structured findings or raises RuntimeError on failure.
    """
    provider, model = _resolved_provider_and_model()
    prompt = f"""Analyze this email for spam, phishing, urgency, impersonation, and social engineering.
Local ML classifier result (for comparison only): {ml_label.upper()} ({ml_confidence_pct:.1f}% model confidence).

Subject: {subject[:300]}
Body: {body[:3000]}

Respond ONLY with valid JSON using this exact schema:
{{
  "ai_verdict": "SPAM" or "NOT SPAM" or "SUSPICIOUS",
  "summary": "2-sentence security explanation",
  "suspicious_phrases": ["phrase1", "phrase2"],
  "phishing_indicators": ["indicator1"],
  "social_engineering_indicators": ["indicator1"],
  "recommendations": ["actionable tip 1", "actionable tip 2"]
}}"""

    raw = _call_provider(prompt, timeout=12)
    data = _extract_json_block(raw)

    verdict = str(data.get("ai_verdict", "SUSPICIOUS")).strip().upper()
    if verdict not in ("SPAM", "NOT SPAM", "SUSPICIOUS"):
        verdict = "SUSPICIOUS"

    ml_norm = "SPAM" if ml_label == "spam" else "NOT SPAM"
    if verdict == ml_norm:
        agreement = "agree"
    elif verdict == "SUSPICIOUS":
        agreement = "caution"
    else:
        agreement = "disagree"

    return {
        "ai_verdict": verdict,
        "agreement": agreement,
        "summary": str(data.get("summary", "")).strip(),
        "suspicious_phrases": [str(x) for x in (data.get("suspicious_phrases") or [])][:6],
        "phishing_indicators": [str(x) for x in (data.get("phishing_indicators") or [])][:5],
        "social_engineering_indicators": [str(x) for x in (data.get("social_engineering_indicators") or [])][:5],
        "recommendations": [str(x) for x in (data.get("recommendations") or [])][:5],
        "provider": provider,
        "model": model,
    }
