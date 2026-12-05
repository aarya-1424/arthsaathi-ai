from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from app.auth import CurrentUser, get_current_user
from app.main import app
from app.recurring.calc import date_in_month, first_on_or_after, next_date_after_change, next_month_date
from app.recurring.repo import get_recurring_repo
from app.schemas.money import today_in_india

USER = CurrentUser(id="11111111-1111-1111-1111-111111111111", email="r@example.com", token="tok")
MISSING = "cccccccc-cccc-cccc-cccc-cccccccccccc"


# ---------- the date rules ----------

@pytest.mark.parametrize("day, year, month, expected", [
    (5, 2026, 12, date(2026, 12, 5)),
    (31, 2026, 2, date(2026, 2, 28)),   # short month: last day
    (31, 2028, 2, date(2028, 2, 29)),   # leap year
    (31, 2026, 4, date(2026, 4, 30)),
    (30, 2026, 1, date(2026, 1, 30)),
])
def test_day_in_a_month(day, year, month, expected):
    assert date_in_month(day, year, month) == expected


def test_next_month_keeps_the_chosen_day_after_a_short_month():
    feb = next_month_date(31, date(2026, 1, 31))
    assert feb == date(2026, 2, 28)
    assert next_month_date(31, feb) == date(2026, 3, 31)  # back to the 31st, not stuck on the 28th
    assert next_month_date(1, date(2026, 12, 1)) == date(2027, 1, 1)  # across the year


def test_first_date_today_or_later():
    assert first_on_or_after(10, date(2026, 12, 5)) == date(2026, 12, 10)
    assert first_on_or_after(5, date(2026, 12, 5)) == date(2026, 12, 5)
    assert first_on_or_after(1, date(2026, 12, 5)) == date(2027, 1, 1)


def change(**kw):
    base = dict(next_on=date(2027, 1, 1), old_day=1, new_day=1, was_active=True, now_active=True, today=date(2026, 12, 5))
    return next_date_after_change(**{**base, **kw})


def test_changing_the_day_moves_the_pending_date_in_the_same_month():
    assert change() == date(2027, 1, 1)  # nothing changed
    assert change(new_day=10) == date(2027, 1, 10)
    assert change(next_on=date(2026, 12, 20), old_day=20, new_day=3) == date(2026, 12, 3)  # December not added yet: added now


def test_resuming_after_a_pause_never_fills_in_the_paused_months():
    # Paused since September; resumed on 5 Dec. Next entry is 10 Dec, not Sep/Oct/Nov.
    assert change(next_on=date(2026, 9, 10), old_day=10, new_day=10, was_active=False) == date(2026, 12, 10)
    assert change(next_on=date(2026, 9, 1), was_active=False) == date(2027, 1, 1)
    # Paused and resumed before the next date: nothing moves.
    assert change(next_on=date(2027, 1, 1), was_active=False) == date(2027, 1, 1)
    # Still paused: the date stays where it was.
    assert change(next_on=date(2026, 9, 1), was_active=False, now_active=False) == date(2026, 9, 1)


# ---------- the API ----------

TODAY = today_in_india()


class FakeRepo:
    """Stands in for the database. apply() follows the same steps as public.apply_recurring()."""

    def __init__(self):
        self.rows: list[dict] = []
        self.entries: list[dict] = []
        self.n = 0

    def _id(self):
        self.n += 1
        return f"00000000-0000-0000-0000-{self.n:012d}"

    def rules(self):
        return [dict(r) for r in self.rows]

    def rule(self, rule_id):
        return next((dict(r) for r in self.rows if r["id"] == rule_id), None)

    def create(self, row):
        r = {"id": self._id(), "active": True, "created_at": f"t{self.n}", **row}
        self.rows.append(r)
        return dict(r)

    def change(self, rule_id, row):
        r = next((r for r in self.rows if r["id"] == rule_id), None)
        if r:
            r.update(row)
        return dict(r) if r else None

    def delete(self, rule_id):
        before = len(self.rows)
        self.rows = [r for r in self.rows if r["id"] != rule_id]
        return len(self.rows) < before

    def apply(self):
        added = []
        for r in self.rows:
            d = date.fromisoformat(r["next_on"])
            if not r["active"]:
                continue
            while d <= TODAY - timedelta(days=365):
                d = next_month_date(r["day_of_month"], d)
            while d <= TODAY:
                e = {"id": self._id(), "kind": r["kind"], "amount": r["amount"], "occurred_on": d.isoformat(), "category": r["category"],
                     "description": r["description"], "notes": None, "created_at": "2026-12-05T10:00:00+00:00", "recurring_id": r["id"]}
                self.entries.append(e)
                added.append(e)
                d = next_month_date(r["day_of_month"], d)
            r["next_on"] = d.isoformat()
        return added


@pytest.fixture
def repo():
    fake = FakeRepo()
    app.dependency_overrides[get_current_user] = lambda: USER
    app.dependency_overrides[get_recurring_repo] = lambda: fake
    app.dependency_overrides[today_in_india] = lambda: TODAY
    yield fake
    app.dependency_overrides.clear()


client = TestClient(app)


def months_ago(n: int, day: int) -> date:
    y, m = TODAY.year, TODAY.month - n
    while m < 1:
        y, m = y - 1, m + 12
    return date_in_month(day, y, m)


def salary(start: date, **kw):
    body = {"kind": "income", "amount": 30000, "category": "salary", "description": " Salary ", "start_on": start.isoformat(), **kw}
    return client.post("/api/recurring", json=body)


def test_a_rule_starting_today_adds_its_entry_straight_away(repo):
    r = salary(TODAY)
    assert r.status_code == 201
    body = r.json()
    assert body["rule"]["day_of_month"] == TODAY.day and body["rule"]["description"] == "Salary"
    assert body["rule"]["next_on"] == next_month_date(TODAY.day, TODAY).isoformat()
    assert [(e["amount"], e["occurred_on"], e["recurring_id"]) for e in body["added"]] == [(30000, TODAY.isoformat(), body["rule"]["id"])]


def test_a_rule_starting_later_adds_nothing_yet(repo):
    r = salary(TODAY + timedelta(days=10)).json()
    assert r["added"] == [] and r["rule"]["next_on"] == (TODAY + timedelta(days=10)).isoformat()


def test_a_rule_started_in_the_past_fills_in_every_month_since(repo):
    added = salary(months_ago(3, 1)).json()["added"]
    assert [e["occurred_on"] for e in added] == [months_ago(n, 1).isoformat() for n in (3, 2, 1, 0)]


def test_apply_never_adds_twice(repo):
    salary(TODAY)
    assert client.post("/api/recurring/apply").json() == {"added": []}
    assert client.post("/api/recurring/apply").json() == {"added": []}
    assert len(repo.entries) == 1


def test_list_shows_active_rules_first_by_next_date(repo):
    a = salary(TODAY + timedelta(days=20)).json()["rule"]["id"]
    b = client.post("/api/recurring", json={"kind": "expense", "amount": 9000, "category": "rent", "start_on": (TODAY + timedelta(days=2)).isoformat()}).json()["rule"]["id"]
    c = client.post("/api/recurring", json={"kind": "expense", "amount": 500, "category": "utilities", "start_on": (TODAY + timedelta(days=1)).isoformat()}).json()["rule"]
    client.put(f"/api/recurring/{c['id']}", json={"kind": "expense", "amount": 500, "category": "utilities", "day_of_month": c["day_of_month"], "active": False})
    assert [r["id"] for r in client.get("/api/recurring").json()["rules"]] == [b, a, c["id"]]


def test_changing_a_rule_changes_only_future_entries(repo):
    rule = salary(TODAY).json()["rule"]
    r = client.put(f"/api/recurring/{rule['id']}", json={"kind": "income", "amount": 32000, "category": "salary", "description": "Salary", "day_of_month": rule["day_of_month"], "active": True})
    assert r.status_code == 200 and r.json()["rule"]["amount"] == 32000 and r.json()["added"] == []
    assert repo.entries[0]["amount"] == 30000  # this month's entry is not touched


def test_pausing_and_resuming(repo):
    rule = salary(months_ago(0, 1)).json()["rule"]
    paused = {"kind": "income", "amount": 30000, "category": "salary", "day_of_month": 1, "active": False}
    client.put(f"/api/recurring/{rule['id']}", json=paused)
    repo.rows[0]["next_on"] = months_ago(2, 1).isoformat()  # pretend it was paused two months ago
    assert client.post("/api/recurring/apply").json()["added"] == []
    resumed = client.put(f"/api/recurring/{rule['id']}", json={**paused, "active": True}).json()
    assert resumed["added"] == []  # the paused months are not filled in
    assert resumed["rule"]["next_on"] == first_on_or_after(1, TODAY).isoformat()


def test_deleting_a_rule_keeps_its_past_entries(repo):
    rule = salary(TODAY).json()["rule"]
    assert client.delete(f"/api/recurring/{rule['id']}").status_code == 204
    assert client.get("/api/recurring").json() == {"rules": []}
    assert len(repo.entries) == 1
    assert client.delete(f"/api/recurring/{rule['id']}").status_code == 404


def test_unknown_rule_gives_a_clear_message(repo):
    body = {"kind": "income", "amount": 1, "category": "salary", "day_of_month": 1, "active": True}
    r = client.put(f"/api/recurring/{MISSING}", json=body, headers={"X-Lang": "hi"})
    assert r.status_code == 404 and r.json()["detail"] == "ये हर महीने वाली एंट्री नहीं मिली। शायद डिलीट हो चुकी है।"


@pytest.mark.parametrize("bad", [
    {"category": "rent"},                                  # rent is not money received
    {"amount": 0}, {"amount": "30000"}, {"amount": 100_000_001},
    {"start_on": (TODAY + timedelta(days=400)).isoformat()},
    {"start_on": (TODAY - timedelta(days=400)).isoformat()},
    {"description": "x" * 121},
    {"user_id": USER.id},                                  # never taken from the browser
])
def test_bad_rules_are_refused(repo, bad):
    assert salary(TODAY, **bad).status_code == 422
    assert repo.rows == []


@pytest.mark.parametrize("day", [0, 32, "5"])
def test_day_must_be_1_to_31(repo, day):
    rule = salary(TODAY).json()["rule"]
    r = client.put(f"/api/recurring/{rule['id']}", json={"kind": "income", "amount": 1, "category": "salary", "day_of_month": day, "active": True})
    assert r.status_code == 422


def test_at_most_50_rules(repo):
    for _ in range(50):
        assert salary(TODAY + timedelta(days=1)).status_code == 201
    r = salary(TODAY + timedelta(days=1))
    assert r.status_code == 422 and r.json()["detail"] == "You can have up to 50 repeating entries."


def test_signed_out_people_get_nothing():
    app.dependency_overrides.clear()
    assert client.get("/api/recurring").status_code == 401
    assert client.post("/api/recurring/apply").status_code == 401
