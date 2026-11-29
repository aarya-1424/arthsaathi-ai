from datetime import date

import httpx
import pytest
from fastapi.testclient import TestClient

from app import db as db_module
from app.api.dashboard import get_profile_numbers
from app.auth import CurrentUser, get_current_user
from app.config import Settings
from app.db import Database
from app.goals.repo import get_goals_repo
from app.main import app
from app.money.repo import get_money_repo
from app.schemas.money import today_in_india

USER = CurrentUser(id="11111111-1111-1111-1111-111111111111", email="r@example.com", token="tok")
TODAY = date(2026, 11, 26)


class FakeMoney:
    def __init__(self):
        self.entries: list[dict] = []
        self.limits: dict[str, list[dict]] = {}
        self.reads: list[tuple] = []

    def list_entries(self, start, end, kind=None, *, columns=None, limit=1000):
        self.reads.append((start.isoformat(), end.isoformat()))
        return [e for e in self.entries if start.isoformat() <= e["occurred_on"] < end.isoformat()]

    def budgets(self, month_start):
        return self.limits.get(month_start.isoformat(), [])


class FakeGoals:
    def __init__(self):
        self.rows: list[dict] = []

    def list(self):
        return self.rows


def entry(kind, amount, category, day):
    return {"kind": kind, "amount": amount, "category": category, "occurred_on": day}


def goal(name, target, saved, n, **over):
    return {"id": f"00000000-0000-0000-0000-00000000000{n}", "name": name, "target_amount": target, "saved_amount": saved, "target_date": None,
            "monthly_contribution": None, "priority": "medium", "notes": None, "created_at": f"2026-11-0{n}T00:00:00+00:00", **over}


@pytest.fixture
def world():
    money, goals = FakeMoney(), FakeGoals()
    state = {"money": money, "goals": goals, "profile": None}
    app.dependency_overrides[get_current_user] = lambda: USER
    app.dependency_overrides[get_money_repo] = lambda: money
    app.dependency_overrides[get_goals_repo] = lambda: goals
    app.dependency_overrides[get_profile_numbers] = lambda: state["profile"]
    app.dependency_overrides[today_in_india] = lambda: TODAY
    yield state
    app.dependency_overrides.clear()


client = TestClient(app)


def get(month="2026-11"):
    return client.get("/api/dashboard", params={"month": month})


def test_brand_new_user_gets_an_honest_empty_dashboard(world):
    r = get()
    assert r.status_code == 200
    d = r.json()
    assert (d["summary"]["total_income"], d["summary"]["total_expenses"], d["summary"]["entry_count"]) == (0, 0, 0)
    assert [t["month"] for t in d["trend"]] == ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]
    assert all(t["income"] == 0 and t["expenses"] == 0 for t in d["trend"])
    assert d["goals"] == {"active": [], "active_count": 0, "reached_count": 0}
    assert d["profile"] is None
    assert d["insights"] == []
    assert [a["id"] for a in d["actions"]] == ["first-entry", "first-goal"]


def test_full_dashboard_uses_real_numbers_everywhere(world):
    world["money"].entries = [
        entry("income", 28000, "salary", "2026-11-01"),
        entry("expense", 8000, "rent", "2026-11-02"),
        entry("expense", 4500, "food", "2026-11-10"),
        entry("expense", 10000, "rent", "2026-10-05"),
        entry("expense", 999, "food", "2026-05-31"),  # older than the 6-month window: not read
    ]
    world["money"].limits = {"2026-11-01": [{"category": "food", "amount": 5000}]}
    world["goals"].rows = [
        goal("Laptop", 60000, 15000, 1, monthly_contribution=5000),
        goal("Trip", 5000, 5000, 2),
        goal("Emergency fund", 100000, 20000, 3, priority="high"),
    ]
    world["profile"] = {"monthly_income": 28000, "monthly_expenses": 20000, "monthly_savings": 3000, "monthly_emi": 2000, "emergency_fund": 50000}

    d = get().json()
    s = d["summary"]
    assert (s["total_income"], s["total_expenses"], s["remaining"], s["savings_rate_percent"]) == (28000, 12500, 15500, 55.4)
    assert s["comparison"] == {"previous_income": 0, "previous_expenses": 10000, "expense_change": 2500}
    assert (s["budget_total"], s["budget_remaining"]) == (5000, 500)
    assert d["trend"][-1] == {"month": "2026-11", "income": 28000, "expenses": 12500, "remaining": 15500}
    assert d["trend"][-2]["expenses"] == 10000

    assert [g["name"] for g in d["goals"]["active"]] == ["Emergency fund", "Laptop"]  # important first, reached left out
    assert (d["goals"]["active_count"], d["goals"]["reached_count"]) == (2, 1)
    assert d["goals"]["active"][1]["progress_percent"] == 25.0
    assert d["profile"]["monthly_emi"] == 2000

    texts = [i["text"] for i in d["insights"]]
    assert "Food has ₹500 left of its ₹5,000 budget." in texts
    assert "You've kept ₹15,500 of the ₹28,000 you received in November (55.4%)." in texts
    assert "You've spent ₹2,500 more than in October." in texts
    assert len(d["insights"]) <= 4
    assert all(i["basis"] for i in d["insights"])
    assert [a["id"] for a in d["actions"]] == ["profile"]  # nothing urgent: one gentle step


def test_only_three_goals_are_shown_but_all_are_counted(world):
    world["goals"].rows = [goal(f"Goal {n}", 1000, 0, n) for n in range(1, 6)]
    d = get().json()
    assert len(d["goals"]["active"]) == 3
    assert d["goals"]["active_count"] == 5


def test_one_read_covers_this_month_last_month_and_the_trend(world):
    get("2027-01")
    assert world["money"].reads == [("2026-08-01", "2027-02-01")]


def test_a_past_month_can_be_viewed(world):
    world["money"].entries = [entry("expense", 700, "food", "2026-09-10")]
    d = get("2026-09").json()
    assert d["summary"]["total_expenses"] == 700
    assert d["trend"][-1]["month"] == "2026-09"


@pytest.mark.parametrize("month", ["2026-13", "26-11", "abc", ""])
def test_bad_month_is_rejected(world, month):
    assert get(month).status_code == 422


def test_month_is_required(world):
    assert client.get("/api/dashboard").status_code == 422


def test_dashboard_needs_login():
    app.dependency_overrides.clear()
    assert get().status_code == 401


def test_profile_numbers_come_from_the_users_own_row(monkeypatch):
    seen = {}

    def fake_request(method, url, **kw):
        seen.update(url=url, params=kw["params"], auth=kw["headers"]["Authorization"])
        return httpx.Response(200, json=[{"monthly_income": 28000, "monthly_expenses": 20000, "monthly_savings": None, "monthly_emi": None, "emergency_fund": None}])

    monkeypatch.setattr(db_module.httpx, "request", fake_request)
    db = Database(Settings(supabase_url="https://x.supabase.co", supabase_publishable_key="p"), USER)
    assert get_profile_numbers(db)["monthly_income"] == 28000
    assert seen["url"] == "https://x.supabase.co/rest/v1/financial_profiles"
    assert seen["auth"] == "Bearer tok"  # the user's own login, so the database's privacy rules pick the row
    monkeypatch.setattr(db_module.httpx, "request", lambda *a, **k: httpx.Response(200, json=[]))
    assert get_profile_numbers(db) is None
