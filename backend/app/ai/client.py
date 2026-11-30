"""The ONE place that talks to the AI provider (Groq today).

Everything else in the app uses the small `AIClient` shape below, so changing provider later
means changing only this file. The AI never does money maths and never sees the user's name
or email: callers send it facts the server has already worked out, and check what comes back.
"""
import json
import logging
from typing import Annotated, Any, Protocol

import httpx
from fastapi import Depends

from app.config import Settings, get_settings

logger = logging.getLogger("arthsaathi.ai")

MAX_ANSWER_TOKENS = 2000  # room for the model's thinking plus a short JSON answer


class AIError(Exception):
    """The AI could not give a usable answer. Callers fall back to the app's own plain rules."""


class AIClient(Protocol):
    model: str

    def complete_json(self, *, system: str, user: str, schema_name: str, schema: dict[str, Any]) -> Any:
        """Returns the AI's answer as parsed JSON that follows `schema`, or raises AIError."""


class GroqClient:
    """Groq's chat API (it follows the widely used OpenAI format)."""

    def __init__(self, settings: Settings):
        self.model = settings.ai_model
        self._url = f"{settings.ai_base_url.rstrip('/')}/chat/completions"
        self._timeout = settings.ai_timeout_seconds
        self._headers = {"Authorization": f"Bearer {settings.groq_api_key.strip()}", "Content-Type": "application/json"}

    def complete_json(self, *, system: str, user: str, schema_name: str, schema: dict[str, Any]) -> Any:
        body = {
            "model": self.model,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
            # strict: the answer must match our schema exactly, or the request fails.
            "response_format": {"type": "json_schema", "json_schema": {"name": schema_name, "strict": True, "schema": schema}},
            "reasoning_effort": "low",
            "include_reasoning": False,
            "temperature": 0.3,
            "max_completion_tokens": MAX_ANSWER_TOKENS,
        }
        try:
            r = httpx.post(self._url, json=body, headers=self._headers, timeout=self._timeout)
        except httpx.HTTPError as exc:
            # Only the kind of error is logged. Never the key, the prompt or the answer.
            logger.error("AI unreachable: %s", type(exc).__name__)
            raise AIError("unreachable") from None
        if r.status_code != 200:
            # 429 means the provider's own limit (free plans have a daily one) was reached.
            logger.error("AI request failed: status %s", r.status_code)
            raise AIError(f"status {r.status_code}")
        try:
            return json.loads(r.json()["choices"][0]["message"]["content"])
        except (ValueError, TypeError, KeyError, IndexError, AttributeError):
            logger.error("AI answer was not readable JSON")
            raise AIError("unreadable answer") from None


def get_ai_client(settings: Annotated[Settings, Depends(get_settings)]) -> AIClient | None:
    """None when no key is set: the app then simply keeps using its own rules."""
    return GroqClient(settings) if settings.groq_api_key.strip() else None
