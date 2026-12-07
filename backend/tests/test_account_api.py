import logging

import httpx
import pytest
from fastapi.testclient import TestClient

from app import db as db_module
from app.auth import CurrentUser, get_current_user
from app.config import Settings, get_settings
from app.db import Database
from app.main import app

USER = CurrentUser(id="11111111-1111-1111-1111-111111111111", email="riya@example.com", token="tok")
BASE = "https://x.supabase.co/rest/v1"


class FakeSupabase:
    """Answers the database calls the way Supabase would, and remembers what was asked."""

    def __init__(self):
        self.tables: dict[str, list[dict]] = {
            "profiles": [{"display_name": "Riya", "created_at": "2026-11-01T00:00:00+00:00", "ai_insights_enabled": True, "udhaar_monthly_limit": 1000}],
            "financial_profiles": [{"occupation": "salaried", "monthly_income": 28000, "monthly_expenses": 20000, "knowledge_level": "beginner"}],
            "transactions": [{"kind": "expense", "amount": 450, "occurred_on": "2026-11-10", "category": "food", "description": "Lunch", "notes": None, "created_at": "x"}],
            "budgets": [{"month": "2026-11-01", "category": "food", "amount": 5000}],
            "recurring_entries": [{"kind": "expense", "amount": 9000, "category": "rent", "description": "Room rent", "day_of_month": 5, "next_on": "2026-12-05", "active": True, "created_at": "x"}],
            "memories": [{"source": "you", "text": "I send money home", "forgotten": False, "created_at": "x"}],
            "goals": [{"name": "Laptop", "target_amount": 60000, "saved_amount": 15000, "target_date": None, "monthly_contribution": 5000, "priority": "medium", "notes": None, "created_at": "x"}],
            "ai_insights": [{"month": "2026-11-01", "payload": {"insights": []}, "updated_at": "x"}],
            "ai_usage": [{"day": "2026-11-26", "kind": "insights", "count": 2}],
            "scheme_answers": [{"gender": "female", "income_tax_payer": False, "area": "urban", "work": [], "pf_or_esic": None, "updated_at": "x"}],
            "udhaar_shops": [{"id": "shop-internal-id", "name": "Sharma Kirana", "created_at": "x"}],
            "udhaar_entries": [{"shop_id": "shop-internal-id", "kind": "purchase", "amount": 30, "item": "Maggi", "occurred_on": "2026-11-20", "created_at": "x", "edited_at": None}],
        }
        self.calls: list[dict] = []
        self.rpc_answer: httpx.Response = httpx.Response(200, json="deleted")

    def __call__(self, method, url, **kw):
        params = dict(kw.get("params") or [])
        self.calls.append({"method": method, "url": url, "params": params, "json": kw.get("json"), "auth": kw["headers"]["Authorization"]})
        name = url.removeprefix(BASE + "/")
        if name.startswith("rpc/"):
            return self.rpc_answer
        rows = self.tables[name]
        offset, limit = int(params.get("offset", 0)), int(params.get("limit", 1000))
        return httpx.Response(200, json=rows[offset:offset + limit])


@pytest.fixture
def supabase(monkeypatch):
    fake = FakeSupabase()
    monkeypatch.setattr(db_module.httpx, "request", fake)
    app.dependency_overrides[get_current_user] = lambda: USER
    app.dependency_overrides[get_settings] = lambda: Settings(supabase_url="https://x.supabase.co", supabase_publishable_key="p")
    yield fake
    app.dependency_overrides.clear()


client = TestClient(app)


# ---------- download my data ----------

def test_export_contains_everything_stored_for_the_person(supabase):
    r = client.get("/api/account/export")
    assert r.status_code == 200
    d = r.json()
    assert (d["app"], d["format_version"]) == ("ArthSaathi", 1)
    assert d["exported_at"] and "whole rupees" in d["note"]
    assert d["account"] == {"email": "riya@example.com", "name": "Riya", "created_at": "2026-11-01T00:00:00+00:00"}
    assert d["profile"]["monthly_income"] == 28000
    assert d["entries"] == supabase.tables["transactions"]
    assert d["budgets"] == supabase.tables["budgets"]
    assert d["repeating_entries"] == supabase.tables["recurring_entries"]
    assert d["goals"] == supabase.tables["goals"]
    assert d["remembered"] == supabase.tables["memories"]
    assert d["scheme_answers"] == supabase.tables["scheme_answers"][0]
    assert d["udhaar"] == {
        "monthly_limit": 1000,
        "shops": [{"name": "Sharma Kirana", "created_at": "x"}],
        "lines": [{"shop": "Sharma Kirana", "kind": "purchase", "amount": 30, "item": "Maggi", "occurred_on": "2026-11-20", "created_at": "x", "edited_at": None}],
    }
    assert d["ai"] == {"insights_turned_on": True, "saved_insights": supabase.tables["ai_insights"], "daily_use": supabase.tables["ai_usage"]}


def test_export_is_read_with_the_persons_own_login_and_is_not_cached(supabase):
    r = client.get("/api/account/export")
    assert r.headers["cache-control"] == "no-store"
    assert {c["auth"] for c in supabase.calls} == {"Bearer tok"}  # so the database's privacy rules pick the rows
    assert all(c["method"] == "GET" for c in supabase.calls)  # downloading never changes anything
    entries_call = next(c for c in supabase.calls if c["url"].endswith("/transactions"))
    assert "id" not in entries_call["params"]["select"].split(",")
    assert "user_id" not in r.text and USER.id not in r.text and "shop-internal-id" not in r.text  # internal ids are not part of the file


def test_export_reads_every_entry_even_past_the_databases_page_size(supabase):
    supabase.tables["transactions"] = [{"kind": "expense", "amount": n + 1, "occurred_on": "2026-11-10", "category": "food"} for n in range(2300)]
    d = client.get("/api/account/export").json()
    assert len(d["entries"]) == 2300
    assert d["entries"][-1]["amount"] == 2300
    pages = [c["params"]["offset"] for c in supabase.calls if c["url"].endswith("/transactions")]
    assert pages == ["0", "1000", "2000"]


def test_export_for_a_brand_new_account_is_mostly_empty(supabase):
    for name in supabase.tables:
        supabase.tables[name] = []
    d = client.get("/api/account/export").json()
    assert d["account"] == {"email": "riya@example.com", "name": None, "created_at": None}
    assert d["profile"] is None and d["scheme_answers"] is None
    assert (d["entries"], d["budgets"], d["goals"], d["remembered"]) == ([], [], [], [])
    assert d["udhaar"] == {"monthly_limit": None, "shops": [], "lines": []}
    assert d["ai"]["insights_turned_on"] is False


def test_select_all_stops_at_its_cap(monkeypatch):
    monkeypatch.setattr(db_module.httpx, "request", lambda *a, **k: httpx.Response(200, json=[{"n": 1}] * 10))
    db = Database(Settings(supabase_url="https://x.supabase.co", supabase_publishable_key="p"), USER)
    assert len(db.select_all("transactions", "n", order="n.asc", page=10, cap=25)) == 25


# ---------- delete my account ----------

def test_delete_asks_the_database_to_delete_only_the_signed_in_person(supabase):
    r = client.post("/api/account/delete", json={"confirm": "DELETE"})
    assert r.status_code == 200 and r.json() == {"deleted": True}
    assert len(supabase.calls) == 1
    call = supabase.calls[0]
    assert (call["method"], call["url"]) == ("POST", f"{BASE}/rpc/delete_my_account")
    assert call["json"] == {}  # no id is sent: the database deletes whoever the login belongs to
    assert call["auth"] == "Bearer tok"


@pytest.mark.parametrize("body", [{}, {"confirm": "delete"}, {"confirm": "yes"}, {"confirm": True}, {"confirm": "DELETE", "user_id": "someone-else"}, None])
def test_delete_needs_the_exact_word_and_nothing_else(supabase, body):
    r = client.post("/api/account/delete", json=body)
    assert r.status_code == 422
    assert supabase.calls == []  # the database was never asked


def test_delete_is_refused_without_a_fresh_password(supabase):
    supabase.rpc_answer = httpx.Response(200, json="password_needed")
    r = client.post("/api/account/delete", json={"confirm": "DELETE"})
    assert r.status_code == 403
    assert r.json()["detail"] == "Please enter your password again to delete your account."


@pytest.mark.parametrize("answer", [httpx.Response(200, json="something else"), httpx.Response(200, json=None), httpx.Response(500, text="boom")])
def test_delete_never_claims_success_unless_the_database_said_so(supabase, answer):
    supabase.rpc_answer = answer
    r = client.post("/api/account/delete", json={"confirm": "DELETE"})
    assert r.status_code == 503
    assert "deleted" not in r.json()


def test_deleting_logs_no_personal_details(supabase, caplog):
    caplog.set_level(logging.DEBUG)
    client.post("/api/account/delete", json={"confirm": "DELETE"})
    assert "An account was deleted" in caplog.text
    assert USER.id not in caplog.text and "riya" not in caplog.text


def test_account_endpoints_need_login():
    app.dependency_overrides.clear()
    assert client.get("/api/account/export").status_code == 401
    assert client.post("/api/account/delete", json={"confirm": "DELETE"}).status_code == 401
    assert client.delete("/api/account/delete").status_code in (401, 405)
