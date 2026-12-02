from datetime import date

import httpx
import pytest
from fastapi.testclient import TestClient

from app import db as db_module
from app.auth import CurrentUser, get_current_user
from app.config import Settings
from app.db import Database
from app.main import app
from app.schemas.money import today_in_india
from app.udhaar.repo import UdhaarRepo, get_udhaar_repo

USER = CurrentUser(id="11111111-1111-1111-1111-111111111111", email="r@example.com", token="tok")
TODAY = date(2026, 12, 2)
SHOP = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
OTHER = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"
MISSING = "cccccccc-cccc-cccc-cccc-cccccccccccc"


class FakeRepo:
    """Stands in for the database tables behind Udhaar."""

    def __init__(self):
        self.shop_rows = [{"id": SHOP, "name": "Sharma Kirana", "created_at": "1"}]
        self.lines: list[dict] = []
        self.monthly_limit: int | None = None
        self.payments: list[tuple] = []
        self.n = 0

    def _id(self):
        self.n += 1
        return f"00000000-0000-0000-0000-{self.n:012d}"

    def shops(self):
        return self.shop_rows

    def shop(self, shop_id):
        return next((s for s in self.shop_rows if s["id"] == shop_id), None)

    def create_shop(self, name):
        row = {"id": self._id(), "name": name, "created_at": "2"}
        self.shop_rows.append(row)
        return row

    def rename_shop(self, shop_id, name):
        s = self.shop(shop_id)
        if s:
            s["name"] = name
        return s

    def delete_shop(self, shop_id):
        before = len(self.shop_rows)
        self.shop_rows = [s for s in self.shop_rows if s["id"] != shop_id]
        self.lines = [x for x in self.lines if x["shop_id"] != shop_id]
        return len(self.shop_rows) < before

    def all_lines(self):
        return self.lines

    def shop_lines(self, shop_id):
        return sorted((x for x in self.lines if x["shop_id"] == shop_id), key=lambda x: (x["occurred_on"], x["created_at"]), reverse=True)

    def purchases_between(self, start, end):
        return [x for x in self.lines if x["kind"] == "purchase" and start.isoformat() <= x["occurred_on"] < end.isoformat()]

    def add_purchase(self, shop_id, row):
        line = {"id": self._id(), "shop_id": shop_id, "kind": "purchase", "created_at": f"t{self.n:04d}", "edited_at": None, "transaction_id": None, **row}
        self.lines.append(line)
        return line

    def change_purchase(self, entry_id, row):
        line = next((x for x in self.lines if x["id"] == entry_id and x["kind"] == "purchase"), None)
        if line:
            line.update(row, edited_at="2026-12-02T10:00:00+00:00")
        return line

    def pay(self, shop_id, amount, on, category):
        self.payments.append((shop_id, amount, on.isoformat(), category))
        line = {"id": self._id(), "shop_id": shop_id, "kind": "payment", "amount": amount, "item": None, "occurred_on": on.isoformat(),
                "created_at": f"t{self.n:04d}", "edited_at": None, "transaction_id": "tx" if category else None}
        self.lines.append(line)
        return line["id"]

    def delete_line(self, entry_id):
        before = len(self.lines)
        self.lines = [x for x in self.lines if x["id"] != entry_id]
        return len(self.lines) < before

    def limit(self):
        return self.monthly_limit

    def set_limit(self, value):
        self.monthly_limit = value


@pytest.fixture
def repo():
    fake = FakeRepo()
    app.dependency_overrides[get_current_user] = lambda: USER
    app.dependency_overrides[get_udhaar_repo] = lambda: fake
    app.dependency_overrides[today_in_india] = lambda: TODAY
    yield fake
    app.dependency_overrides.clear()


client = TestClient(app)


def buy(amount, item="Maggi", day="2026-12-02", shop=SHOP):
    return client.post(f"/api/udhaar/shops/{shop}/purchases", json={"item": item, "amount": amount, "occurred_on": day})


# ---------- overview ----------

def test_a_new_person_has_an_empty_notebook(repo):
    repo.shop_rows = []
    assert client.get("/api/udhaar").json() == {"month": "2026-12", "total_owed": 0, "taken_this_month": 0, "limit": None, "shops": []}


def test_overview_shows_each_shop_and_the_total(repo):
    repo.shop_rows.append({"id": OTHER, "name": "Canteen", "created_at": "2"})
    buy(300), buy(450, "Rice"), buy(200, "Tea", shop=OTHER), buy(999, "Old", day="2026-11-20")
    client.post(f"/api/udhaar/shops/{SHOP}/payments", json={"amount": 500, "occurred_on": "2026-12-02"})
    d = client.get("/api/udhaar").json()
    assert d["total_owed"] == 1449 and d["taken_this_month"] == 950
    assert d["shops"][0] == {"id": SHOP, "name": "Sharma Kirana", "bought": 1749, "paid": 500, "balance": 1249, "entry_count": 4, "last_on": "2026-12-02"}
    assert d["shops"][1]["balance"] == 200
    assert d["limit"] is None


# ---------- the monthly limit and its alerts ----------

def test_the_limit_story_from_start_to_overshoot(repo):
    assert client.put("/api/udhaar/limit", json={"monthly_limit": 1000}).json()["limit"]["status"] == "ok"
    assert buy(500).json()["alert"] is None
    assert buy(200).json()["alert"] is None
    r = buy(100).json()  # 800: ₹200 below the limit
    assert r["alert"] == "You're close to your udhaar limit for December: only ₹200 left of ₹1,000."
    assert (r["limit"]["status"], r["limit"]["left"]) == ("near", 200)
    assert buy(100).json()["alert"] is None  # 900: already warned
    assert buy(100).json()["alert"] == "You've reached your ₹1,000 udhaar limit for December."
    assert buy(200).json()["alert"] == "You planned ₹1,000 of udhaar for December. You're now at ₹1,200, which is ₹200 over."
    r = buy(300).json()
    assert r["alert"] == "You planned ₹1,000 of udhaar for December. You're now at ₹1,500, which is ₹500 over."
    assert (r["limit"]["status"], r["limit"]["over_by"], r["limit"]["used_percent"]) == ("over", 500, 150.0)
    d = client.get("/api/udhaar").json()
    assert d["limit"]["message"] == r["alert"] and d["taken_this_month"] == 1500


def test_without_a_limit_there_are_no_alerts(repo):
    r = buy(5000).json()
    assert r["alert"] is None and r["limit"] is None


def test_last_months_udhaar_does_not_use_this_months_limit(repo):
    client.put("/api/udhaar/limit", json={"monthly_limit": 1000})
    assert buy(900, day="2026-11-28").json()["alert"] is None
    assert buy(100).json()["limit"]["taken"] == 100


def test_paying_does_not_change_this_months_limit(repo):
    client.put("/api/udhaar/limit", json={"monthly_limit": 1000})
    buy(900)
    client.post(f"/api/udhaar/shops/{SHOP}/payments", json={"amount": 900, "occurred_on": "2026-12-02"})
    assert client.get("/api/udhaar").json()["limit"]["taken"] == 900


def test_the_limit_can_be_changed_and_removed(repo):
    buy(900)
    assert client.put("/api/udhaar/limit", json={"monthly_limit": 1000}).json()["limit"]["status"] == "near"
    assert client.put("/api/udhaar/limit", json={"monthly_limit": 500}).json()["limit"]["over_by"] == 400
    assert client.put("/api/udhaar/limit", json={"monthly_limit": None}).json() == {"limit": None}
    assert repo.monthly_limit is None


@pytest.mark.parametrize("value", [0, -100, 1.5, "1000", True, 10_000_001])
def test_bad_limits_are_rejected(repo, value):
    assert client.put("/api/udhaar/limit", json={"monthly_limit": value}).status_code == 422
    assert client.put("/api/udhaar/limit", json={}).status_code == 422


# ---------- shops ----------

def test_adding_renaming_and_deleting_a_shop(repo):
    r = client.post("/api/udhaar/shops", json={"name": "  Gupta   Stores  "})
    assert r.status_code == 201
    shop = r.json()
    assert (shop["name"], shop["balance"], shop["entry_count"]) == ("Gupta Stores", 0, 0)
    assert client.put(f"/api/udhaar/shops/{shop['id']}", json={"name": "Gupta General Store"}).json()["name"] == "Gupta General Store"
    assert client.delete(f"/api/udhaar/shops/{shop['id']}").status_code == 204
    assert client.delete(f"/api/udhaar/shops/{shop['id']}").status_code == 404


@pytest.mark.parametrize("body", [{}, {"name": ""}, {"name": "   "}, {"name": "x" * 61}, {"name": "Shop", "user_id": "someone"}])
def test_bad_shop_names_are_rejected(repo, body):
    assert client.post("/api/udhaar/shops", json=body).status_code == 422


def test_there_is_a_cap_on_the_number_of_shops(repo):
    repo.shop_rows = [{"id": f"{n:08d}-0000-0000-0000-000000000000", "name": f"Shop {n}", "created_at": str(n)} for n in range(20)]
    r = client.post("/api/udhaar/shops", json={"name": "One more"})
    assert r.status_code == 422 and "up to 20 shops" in r.json()["detail"]


def test_a_shop_that_is_missing_or_someone_elses_is_not_found(repo):
    assert client.get(f"/api/udhaar/shops/{MISSING}").status_code == 404
    assert buy(100, shop=MISSING).status_code == 404
    assert client.post(f"/api/udhaar/shops/{MISSING}/payments", json={"amount": 10, "occurred_on": "2026-12-02"}).status_code == 404
    assert client.put(f"/api/udhaar/shops/{MISSING}", json={"name": "X"}).status_code == 404
    assert client.get("/api/udhaar/shops/not-an-id").status_code == 422
    assert repo.lines == [] and repo.payments == []


# ---------- the notebook of one shop ----------

def test_shop_notebook_lists_lines_newest_first_with_totals(repo):
    buy(30, "Maggi", "2026-12-01"), buy(120, "Rice 2kg", "2026-12-02")
    client.post(f"/api/udhaar/shops/{SHOP}/payments", json={"amount": 50, "occurred_on": "2026-12-02"})
    d = client.get(f"/api/udhaar/shops/{SHOP}").json()
    assert d["shop"] == {"id": SHOP, "name": "Sharma Kirana", "bought": 150, "paid": 50, "balance": 100, "entry_count": 3, "last_on": "2026-12-02"}
    assert [(e["kind"], e["amount"], e["item"]) for e in d["entries"]] == [("payment", 50, None), ("purchase", 120, "Rice 2kg"), ("purchase", 30, "Maggi")]
    assert d["entries"][0]["in_money"] is True and d["entries"][1]["in_money"] is False
    assert set(d["entries"][0]) == {"id", "kind", "amount", "item", "occurred_on", "created_at", "edited_at", "in_money"}


def test_a_purchase_can_be_just_an_amount(repo):
    r = client.post(f"/api/udhaar/shops/{SHOP}/purchases", json={"amount": 45, "occurred_on": "2026-12-02"})
    assert r.status_code == 201 and r.json()["entry"]["item"] is None
    assert buy(45, "   ").json()["entry"]["item"] is None


@pytest.mark.parametrize("body", [
    {"item": "Tea", "occurred_on": "2026-12-02"},
    {"item": "Tea", "amount": 0, "occurred_on": "2026-12-02"},
    {"item": "Tea", "amount": -10, "occurred_on": "2026-12-02"},
    {"item": "Tea", "amount": 10.5, "occurred_on": "2026-12-02"},
    {"item": "Tea", "amount": "10", "occurred_on": "2026-12-02"},
    {"item": "Tea", "amount": 10_000_001, "occurred_on": "2026-12-02"},
    {"item": "Tea", "amount": 10, "occurred_on": "2026-12-10"},  # the future
    {"item": "Tea", "amount": 10, "occurred_on": "1999-12-31"},
    {"item": "Tea", "amount": 10},
    {"item": "x" * 121, "amount": 10, "occurred_on": "2026-12-02"},
    {"item": "Tea", "amount": 10, "occurred_on": "2026-12-02", "kind": "payment"},
    {"item": "Tea", "amount": 10, "occurred_on": "2026-12-02", "created_at": "2020-01-01"},
])
def test_bad_purchases_are_rejected(repo, body):
    assert client.post(f"/api/udhaar/shops/{SHOP}/purchases", json=body).status_code == 422
    assert repo.lines == []


def test_tomorrow_is_allowed_for_late_night_entries(repo):
    assert buy(10, day="2026-12-03").status_code == 201


def test_correcting_a_purchase_marks_it_edited_and_rechecks_the_limit(repo):
    client.put("/api/udhaar/limit", json={"monthly_limit": 1000})
    entry = buy(300).json()["entry"]
    assert entry["edited_at"] is None
    r = client.put(f"/api/udhaar/purchases/{entry['id']}", json={"item": "Maggi x2", "amount": 1300, "occurred_on": "2026-12-02"})
    assert r.status_code == 200
    d = r.json()
    assert (d["entry"]["amount"], d["entry"]["item"]) == (1300, "Maggi x2") and d["entry"]["edited_at"]
    assert "₹300 over" in d["alert"]
    quiet = client.put(f"/api/udhaar/purchases/{entry['id']}", json={"item": "Maggi", "amount": 100, "occurred_on": "2026-12-02"}).json()
    assert quiet["alert"] is None and quiet["limit"]["status"] == "ok"


def test_payments_cannot_be_edited_only_deleted(repo):
    pay = client.post(f"/api/udhaar/shops/{SHOP}/payments", json={"amount": 100, "occurred_on": "2026-12-02"}).json()
    assert client.put(f"/api/udhaar/purchases/{pay['id']}", json={"item": "x", "amount": 1, "occurred_on": "2026-12-02"}).status_code == 404
    assert client.put(f"/api/udhaar/purchases/{MISSING}", json={"item": "x", "amount": 1, "occurred_on": "2026-12-02"}).status_code == 404
    assert client.delete(f"/api/udhaar/entries/{pay['id']}").status_code == 204
    assert client.delete(f"/api/udhaar/entries/{pay['id']}").status_code == 404


# ---------- paying ----------

def test_a_payment_is_also_added_to_my_money_by_default(repo):
    r = client.post(f"/api/udhaar/shops/{SHOP}/payments", json={"amount": 1800, "occurred_on": "2026-12-01"})
    assert r.status_code == 201 and r.json()["added_to_money"] is True
    assert repo.payments == [(SHOP, 1800, "2026-12-01", "groceries")]


def test_the_person_can_choose_the_category_or_keep_it_out_of_my_money(repo):
    client.post(f"/api/udhaar/shops/{SHOP}/payments", json={"amount": 300, "occurred_on": "2026-12-01", "category": "food"})
    r = client.post(f"/api/udhaar/shops/{SHOP}/payments", json={"amount": 200, "occurred_on": "2026-12-01", "add_to_money": False})
    assert r.json()["added_to_money"] is False
    assert repo.payments == [(SHOP, 300, "2026-12-01", "food"), (SHOP, 200, "2026-12-01", None)]


@pytest.mark.parametrize("body", [
    {"occurred_on": "2026-12-01"}, {"amount": 0, "occurred_on": "2026-12-01"}, {"amount": 100},
    {"amount": 100, "occurred_on": "2026-12-01", "category": "salary"}, {"amount": 100, "occurred_on": "2026-12-01", "add_to_money": "yes"},
    {"amount": 100, "occurred_on": "2027-01-01"},
])
def test_bad_payments_are_rejected(repo, body):
    assert client.post(f"/api/udhaar/shops/{SHOP}/payments", json=body).status_code == 422
    assert repo.payments == []


def test_paying_everything_clears_the_balance(repo):
    buy(300), buy(450), buy(250), buy(500)
    assert client.get("/api/udhaar").json()["total_owed"] == 1500
    client.post(f"/api/udhaar/shops/{SHOP}/payments", json={"amount": 1500, "occurred_on": "2026-12-02"})
    d = client.get("/api/udhaar").json()
    assert d["total_owed"] == 0 and d["shops"][0]["balance"] == 0


def test_udhaar_needs_login():
    app.dependency_overrides.clear()
    assert client.get("/api/udhaar").status_code == 401
    assert buy(10).status_code == 401
    assert client.put("/api/udhaar/limit", json={"monthly_limit": 1000}).status_code == 401
    assert client.delete(f"/api/udhaar/shops/{SHOP}").status_code == 401


# ---------- the database calls behind it ----------

def make_repo(monkeypatch, responses):
    calls = []

    def fake_request(method, url, **kw):
        calls.append({"method": method, "url": url, "params": kw.get("params"), "json": kw.get("json"), "auth": kw["headers"]["Authorization"]})
        return responses.pop(0)

    monkeypatch.setattr(db_module.httpx, "request", fake_request)
    return UdhaarRepo(Database(Settings(supabase_url="https://x.supabase.co", supabase_publishable_key="p"), USER), USER.id), calls


def test_a_purchase_is_saved_without_an_owner_so_the_database_fills_it_in(monkeypatch):
    repo, calls = make_repo(monkeypatch, [httpx.Response(201, json=[{"id": "e1"}])])
    repo.add_purchase(SHOP, {"item": "Maggi", "amount": 30, "occurred_on": "2026-12-02"})
    assert calls[0]["url"] == "https://x.supabase.co/rest/v1/udhaar_entries"
    assert calls[0]["json"] == {"item": "Maggi", "amount": 30, "occurred_on": "2026-12-02", "shop_id": SHOP, "kind": "purchase"}
    assert calls[0]["auth"] == "Bearer tok"


def test_only_purchases_can_be_changed(monkeypatch):
    repo, calls = make_repo(monkeypatch, [httpx.Response(200, json=[])])
    assert repo.change_purchase("e1", {"amount": 5}) is None
    assert ("id", "eq.e1") in calls[0]["params"] and ("kind", "eq.purchase") in calls[0]["params"]


def test_paying_and_deleting_use_the_all_or_nothing_database_steps(monkeypatch):
    repo, calls = make_repo(monkeypatch, [httpx.Response(200, json="new-id"), httpx.Response(200, json=None), httpx.Response(200, json=True), httpx.Response(200, json=False)])
    assert repo.pay(SHOP, 1800, date(2026, 12, 1), "groceries") == "new-id"
    assert calls[0]["url"].endswith("/rpc/udhaar_pay")
    assert calls[0]["json"] == {"p_shop": SHOP, "p_amount": 1800, "p_on": "2026-12-01", "p_category": "groceries"}
    assert repo.pay(SHOP, 1, date(2026, 12, 1), None) is None  # an empty answer is never treated as saved
    assert repo.delete_line("e1") is True and repo.delete_line("e2") is False
    assert calls[2]["json"] == {"p_entry": "e1"}


def test_the_limit_lives_on_the_persons_own_profile_row(monkeypatch):
    repo, calls = make_repo(monkeypatch, [httpx.Response(200, json=[{"udhaar_monthly_limit": 1000}]), httpx.Response(200, json=[]), httpx.Response(204)])
    assert repo.limit() == 1000
    assert repo.limit() is None
    repo.set_limit(None)
    assert ("id", f"eq.{USER.id}") in calls[0]["params"]
    assert (calls[2]["method"], calls[2]["json"]) == ("PATCH", {"udhaar_monthly_limit": None})
