import httpx
import pytest
from fastapi.testclient import TestClient

from app import db as db_module
from app.auth import CurrentUser, get_current_user
from app.config import Settings, get_settings
from app.main import app

USER = CurrentUser(id="11111111-1111-1111-1111-111111111111", email="riya@example.com", token="tok")
SAVED = {"gender": "female", "income_tax_payer": False, "area": "rural", "work": ["farmer_with_land"], "pf_or_esic": None, "updated_at": "2026-12-06T10:00:00+00:00"}


class FakeSupabase:
    """Answers like Supabase would, and remembers every call."""

    def __init__(self):
        self.rows: list[dict] = []
        self.calls: list[dict] = []

    def __call__(self, method, url, **kw):
        self.calls.append({"method": method, "url": url, "params": dict(kw.get("params") or []), "json": kw.get("json"), "auth": kw["headers"]["Authorization"], "prefer": kw["headers"].get("Prefer")})
        if method == "POST":
            return httpx.Response(201, json=[{**{k: v for k, v in kw["json"].items() if k != "user_id"}, "updated_at": "now"}])
        if method == "DELETE":
            return httpx.Response(204)
        return httpx.Response(200, json=self.rows)


@pytest.fixture
def supabase(monkeypatch):
    fake = FakeSupabase()
    monkeypatch.setattr(db_module.httpx, "request", fake)
    app.dependency_overrides[get_current_user] = lambda: USER
    app.dependency_overrides[get_settings] = lambda: Settings(supabase_url="https://x.supabase.co", supabase_publishable_key="p")
    yield fake
    app.dependency_overrides.clear()


client = TestClient(app)


def test_nothing_answered_yet_gives_empty_answers(supabase):
    r = client.get("/api/schemes/answers")
    assert r.status_code == 200
    assert r.json() == {"gender": None, "income_tax_payer": None, "area": None, "work": [], "pf_or_esic": None, "updated_at": None}
    call = supabase.calls[0]
    assert call["url"].endswith("/scheme_answers") and call["auth"] == "Bearer tok"
    assert call["params"]["user_id"] == f"eq.{USER.id}"


def test_saved_answers_come_back(supabase):
    supabase.rows = [SAVED]
    assert client.get("/api/schemes/answers").json() == SAVED


def test_saving_answers_writes_one_row_for_the_person(supabase):
    body = {"gender": "female", "income_tax_payer": False, "area": "rural", "work": ["artisan", "artisan", "small_business"], "pf_or_esic": True}
    r = client.put("/api/schemes/answers", json=body)
    assert r.status_code == 200
    call = supabase.calls[0]
    assert call["method"] == "POST" and call["params"]["on_conflict"] == "user_id"
    assert "merge-duplicates" in call["prefer"]
    assert call["json"] == {**body, "work": ["artisan", "small_business"], "user_id": USER.id}  # repeats removed
    assert r.json()["work"] == ["artisan", "small_business"]


def test_every_answer_can_be_left_empty(supabase):
    r = client.put("/api/schemes/answers", json={})
    assert r.status_code == 200
    assert supabase.calls[0]["json"] == {"gender": None, "income_tax_payer": None, "area": None, "work": [], "pf_or_esic": None, "user_id": USER.id}


@pytest.mark.parametrize("bad", [
    {"gender": "unknown"},
    {"area": "metro"},
    {"income_tax_payer": "no"},
    {"pf_or_esic": 1},
    {"work": ["farmer_with_land", "doctor"]},
    {"work": "artisan"},
    {"caste": "general"},  # nothing else can be stored
    {"user_id": "22222222-2222-2222-2222-222222222222"},
])
def test_unknown_or_wrong_answers_are_refused(supabase, bad):
    assert client.put("/api/schemes/answers", json=bad).status_code == 422
    assert supabase.calls == []


def test_clearing_deletes_only_the_persons_row(supabase):
    r = client.delete("/api/schemes/answers")
    assert r.status_code == 204 and r.content == b""
    call = supabase.calls[0]
    assert call["method"] == "DELETE" and call["params"] == {"user_id": f"eq.{USER.id}"}


def test_signed_out_people_get_nothing():
    app.dependency_overrides.clear()
    for method in ("get", "put", "delete"):
        assert getattr(client, method)("/api/schemes/answers", **({"json": {}} if method == "put" else {})).status_code == 401
