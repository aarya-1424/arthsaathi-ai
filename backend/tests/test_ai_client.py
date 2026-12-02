import logging

import httpx
import pytest

from app.ai import client as ai_client
from app.ai.client import AIError, GroqClient, get_ai_client
from app.config import Settings

KEY = "gsk-test-key-never-real"
SETTINGS = Settings(groq_api_key=KEY, ai_model="test-model", ai_base_url="https://ai.example/v1/", ai_timeout_seconds=7)
SCHEMA = {"type": "object", "properties": {"ok": {"type": "boolean"}}, "required": ["ok"], "additionalProperties": False}


def reply(text):
    return {"choices": [{"index": 0, "message": {"role": "assistant", "content": text}, "finish_reason": "stop"}]}


def ask(monkeypatch, response=None, error=None):
    seen = {}

    def fake_post(url, **kw):
        seen.update(url=url, **kw)
        if error:
            raise error
        return response

    monkeypatch.setattr(ai_client.httpx, "post", fake_post)
    return seen, lambda: GroqClient(SETTINGS).complete_json(system="rules", user="facts", schema_name="thing", schema=SCHEMA)


def test_no_key_means_no_ai_client():
    assert get_ai_client(Settings(groq_api_key="")) is None
    assert get_ai_client(Settings(groq_api_key="   ")) is None
    assert isinstance(get_ai_client(SETTINGS), GroqClient)


def test_the_default_setup_points_at_groq(monkeypatch):
    # This computer may have its own key set; the test is about what the code itself contains.
    for name in ("GROQ_API_KEY", "AI_BASE_URL", "AI_MODEL"):
        monkeypatch.delenv(name, raising=False)
    s = Settings(_env_file=None)
    assert s.groq_api_key == ""  # no key is ever written in code
    assert s.ai_base_url == "https://api.groq.com/openai/v1"
    assert s.ai_model == "openai/gpt-oss-120b"


def test_request_goes_to_the_provider_with_the_key_and_asks_for_strict_json(monkeypatch):
    seen, call = ask(monkeypatch, httpx.Response(200, json=reply('{"ok": true}')))
    assert call() == {"ok": True}
    assert seen["url"] == "https://ai.example/v1/chat/completions"
    assert seen["headers"]["Authorization"] == f"Bearer {KEY}"
    assert seen["timeout"] == 7
    body = seen["json"]
    assert body["model"] == "test-model"
    assert body["messages"] == [{"role": "system", "content": "rules"}, {"role": "user", "content": "facts"}]
    assert body["response_format"] == {"type": "json_schema", "json_schema": {"name": "thing", "strict": True, "schema": SCHEMA}}
    assert body["include_reasoning"] is False
    assert body["max_completion_tokens"] == ai_client.MAX_ANSWER_TOKENS


def test_a_key_pasted_with_spaces_still_works(monkeypatch):
    seen = {}
    monkeypatch.setattr(ai_client.httpx, "post", lambda url, **kw: seen.update(kw) or httpx.Response(200, json=reply("{}")))
    GroqClient(Settings(groq_api_key=f"  {KEY}\n")).complete_json(system="s", user="u", schema_name="n", schema=SCHEMA)
    assert seen["headers"]["Authorization"] == f"Bearer {KEY}"


@pytest.mark.parametrize("response", [
    httpx.Response(401, json={"error": "bad key"}),
    httpx.Response(429, json={"error": "slow down"}),
    httpx.Response(400, json={"error": "Generated JSON does not match the expected schema."}),
    httpx.Response(500, text="oops"),
    httpx.Response(200, text="not json at all"),
    httpx.Response(200, json={"choices": []}),
    httpx.Response(200, json={"nothing": "here"}),
    httpx.Response(200, json=reply("this is not json")),
    httpx.Response(200, json=reply(None)),
    httpx.Response(200, json=[1, 2, 3]),
])
def test_any_bad_answer_becomes_one_clear_error(monkeypatch, response):
    _, call = ask(monkeypatch, response)
    with pytest.raises(AIError):
        call()


def test_network_problems_become_the_same_error(monkeypatch):
    _, call = ask(monkeypatch, error=httpx.ConnectTimeout("too slow"))
    with pytest.raises(AIError):
        call()


def test_logs_never_contain_the_key_the_prompt_or_the_answer(monkeypatch, caplog):
    caplog.set_level(logging.DEBUG)
    for response in (httpx.Response(401, text=f"key {KEY} rejected"), httpx.Response(200, json=reply("secret answer text"))):
        _, call = ask(monkeypatch, response)
        with pytest.raises(AIError):
            call()
    _, call = ask(monkeypatch, error=httpx.ConnectError(f"cannot reach with {KEY}"))
    with pytest.raises(AIError):
        call()
    assert caplog.text  # something was logged
    for private in (KEY, "rules", "facts", "secret answer text"):
        assert private not in caplog.text
