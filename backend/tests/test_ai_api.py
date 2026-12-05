import json
from datetime import date

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app import db as db_module
from app.ai.client import AIError, get_ai_client
from app.ai.repo import AIRepo, get_ai_repo
from app.api.dashboard import get_ai_profile
from app.auth import CurrentUser, get_current_user
from app.config import Settings, get_settings
from app.db import Database
from app.goals.repo import get_goals_repo
from app.main import app
from app.memory.repo import get_memory_repo
from app.recurring.repo import get_recurring_repo
from app.udhaar.repo import get_udhaar_repo
from app.money.repo import get_money_repo
from app.schemas.money import today_in_india

USER = CurrentUser(id="11111111-1111-1111-1111-111111111111", email="riya@example.com", token="tok")
TODAY = date(2026, 11, 26)
LIMIT = 3

GOOD = {
    "insights": [
        {"tone": "warn", "text": "Shopping is ₹800 over its ₹3,000 budget so far.", "basis": "Your November budget and entries."},
        {"tone": "good", "text": "You've kept ₹11,700 of the ₹28,000 you received so far.", "basis": "Your November entries."},
    ],
    "actions": [{"text": "Review your Shopping spending", "to": "/money", "add": False}],
}


class FakeMoney:
    def __init__(self):
        self.entries: list[dict] = []
        self.limits: list[dict] = []
        self.reads: list[tuple] = []

    def list_entries(self, start, end, kind=None, *, columns=None, limit=1000):
        self.reads.append((start.isoformat(), end.isoformat()))
        return [e for e in self.entries if start.isoformat() <= e["occurred_on"] < end.isoformat()]

    def budgets(self, month_start):
        return self.limits


class FakeGoals:
    def __init__(self):
        self.rows: list[dict] = []

    def list(self):
        return self.rows


class FakeRepo:
    """Stands in for the database: the person's choice, today's count and the saved AI text."""

    def __init__(self):
        self.enabled, self.decided = True, True
        self.used = 0
        self.rows: dict[str, dict] = {}
        self.save_fails = False

    def settings(self):
        return {"enabled": self.enabled, "decided": self.decided}

    def set_enabled(self, enabled):
        self.enabled, self.decided = enabled, True
        if not enabled:
            self.rows.clear()

    def claim(self, kind, limit):
        assert kind == "insights"
        if self.used >= limit:
            return False
        self.used += 1
        return True

    def saved(self, month_start):
        return self.rows.get(month_start.isoformat())

    def save(self, month_start, facts_hash, payload, model):
        if self.save_fails:
            raise HTTPException(503, "down")
        self.rows[month_start.isoformat()] = {"facts_hash": facts_hash, "payload": payload, "updated_at": "2026-11-26T10:00:00+00:00"}


class FakeList:
    """Remembered notes, repeating entries and udhaar lines: just lists the test can change."""

    def __init__(self, state):
        self.state = state

    def remembered(self):
        return self.state["memories"]

    def rules(self):
        return self.state["rules"]

    def all_lines(self):
        return self.state["udhaar"]


class FakeAI:
    model = "test-model"

    def __init__(self, reply=GOOD):
        self.reply = reply
        self.calls: list[dict] = []

    def complete_json(self, *, system, user, schema_name, schema):
        self.calls.append({"system": system, "user": user, "schema_name": schema_name, "schema": schema})
        if isinstance(self.reply, Exception):
            raise self.reply
        return self.reply


def entry(kind, amount, category, day):
    return {"kind": kind, "amount": amount, "category": category, "occurred_on": day}


@pytest.fixture
def world():
    money, goals, repo, ai = FakeMoney(), FakeGoals(), FakeRepo(), FakeAI()
    money.entries = [
        entry("income", 28000, "salary", "2026-11-01"), entry("expense", 8000, "rent", "2026-11-02"),
        entry("expense", 4500, "food", "2026-11-10"), entry("expense", 3800, "shopping", "2026-11-12"),
    ]
    money.limits = [{"category": "food", "amount": 5000}, {"category": "shopping", "amount": 3000}]
    state = {"money": money, "goals": goals, "repo": repo, "ai": ai, "profile": None, "memories": [], "rules": [], "udhaar": []}
    lists = FakeList(state)
    app.dependency_overrides[get_memory_repo] = lambda: lists
    app.dependency_overrides[get_recurring_repo] = lambda: lists
    app.dependency_overrides[get_udhaar_repo] = lambda: lists
    app.dependency_overrides[get_current_user] = lambda: USER
    app.dependency_overrides[get_money_repo] = lambda: money
    app.dependency_overrides[get_goals_repo] = lambda: goals
    app.dependency_overrides[get_ai_repo] = lambda: repo
    app.dependency_overrides[get_ai_client] = lambda: state["ai"]
    app.dependency_overrides[get_ai_profile] = lambda: state["profile"]
    app.dependency_overrides[get_settings] = lambda: Settings(ai_insights_daily_limit=LIMIT)
    app.dependency_overrides[today_in_india] = lambda: TODAY
    yield state
    app.dependency_overrides.clear()


client = TestClient(app)


def get(month="2026-11"):
    return client.get("/api/dashboard/ai", params={"month": month})


# ---------- permission comes first ----------

def test_nothing_is_read_or_sent_until_the_person_turns_ai_on(world):
    world["repo"].enabled, world["repo"].decided = False, False
    r = get()
    assert r.status_code == 200
    assert r.json() == {"status": "off", "decided": False, "available": True}
    assert world["ai"].calls == [] and world["money"].reads == [] and world["repo"].used == 0


def test_off_also_says_when_ai_is_not_set_up_and_when_the_person_already_said_no(world):
    world["repo"].enabled, world["ai"] = False, None
    assert get().json() == {"status": "off", "decided": True, "available": False}


# ---------- the normal path ----------

def test_first_visit_asks_the_ai_once_and_returns_checked_insights(world):
    d = get().json()
    assert d["status"] == "ready"
    assert [i["id"] for i in d["insights"]] == ["ai-1", "ai-2"]
    assert d["insights"][0] == {"id": "ai-1", "tone": "warn", "text": "Shopping is ₹800 over its ₹3,000 budget so far.", "basis": "Your November budget and entries."}
    assert d["actions"] == [{"id": "ai-step-1", "text": "Review your Shopping spending", "to": "/money", "add": False}]
    assert len(world["ai"].calls) == 1 and world["repo"].used == 1
    assert world["money"].reads == [("2026-10-01", "2026-12-01")]  # this month and last month only
    assert "2026-11-01" in world["repo"].rows


def test_the_ai_is_sent_facts_but_never_who_the_person_is(world):
    world["profile"] = {"occupation": "salaried", "monthly_income": 28000, "monthly_expenses": 20000, "knowledge_level": "beginner"}
    get()
    call = world["ai"].calls[0]
    facts = json.loads(call["user"].split("\n", 1)[1])
    assert facts["this_month"]["money_spent"] == 16300
    assert facts["about_the_person"]["occupation"] == "salaried"
    sent = call["system"] + call["user"]
    for private in (USER.id, USER.email, "riya", "tok"):
        assert private not in sent
    assert call["schema_name"] == "dashboard_insights" and call["schema"]["required"] == ["insights", "actions"]


def test_the_same_numbers_are_not_sent_twice(world):
    first, second = get().json(), get().json()
    assert len(world["ai"].calls) == 1 and world["repo"].used == 1
    assert second["insights"] == first["insights"]
    assert second["generated_at"] == "2026-11-26T10:00:00+00:00"


def test_new_entries_mean_a_fresh_answer(world):
    get()
    world["money"].entries.append(entry("expense", 200, "transport", "2026-11-20"))
    world["ai"].reply = {"insights": [{"tone": "info", "text": "You've spent ₹16,500 so far in November.", "basis": "Your November entries."}], "actions": []}
    d = get().json()
    assert len(world["ai"].calls) == 2
    assert [i["text"] for i in d["insights"]] == ["You've spent ₹16,500 so far in November."]
    assert d["actions"] == []  # the website keeps its own next steps when the AI gives none


def test_invented_numbers_are_removed_and_the_rest_is_kept(world):
    world["ai"].reply = {"insights": [
        {"tone": "warn", "text": "You could save ₹2,000 by cooking at home more often.", "basis": "Your November entries."},
        GOOD["insights"][1],
        {"tone": "info", "text": "A mutual fund SIP would help your savings grow.", "basis": "General advice."},
    ], "actions": [{"text": "Open the hidden page", "to": "/admin", "add": False}]}
    d = get().json()
    assert d["status"] == "ready"
    assert [i["text"] for i in d["insights"]] == ["You've kept ₹11,700 of the ₹28,000 you received so far."]
    assert d["actions"] == []


# ---------- when things go wrong, the website quietly keeps its own rules ----------

def test_no_key_means_unavailable_and_nothing_is_counted(world):
    world["ai"] = None
    assert get().json() == {"status": "unavailable"}
    assert world["repo"].used == 0


def test_ai_failure_means_unavailable(world):
    world["ai"].reply = AIError("status 500")
    assert get().json() == {"status": "unavailable"}
    assert world["repo"].rows == {}


def test_an_answer_where_nothing_passes_is_remembered_so_it_is_not_asked_again(world):
    world["ai"].reply = {"insights": [{"tone": "info", "text": "Buy gold worth ₹99,999 today for sure.", "basis": "Trust me."}], "actions": []}
    assert get().json() == {"status": "unavailable"}
    assert len(world["ai"].calls) == 2  # the first try plus one retry
    assert get().json() == {"status": "unavailable"}
    assert len(world["ai"].calls) == 2  # not asked again for the same numbers
    assert world["repo"].used == 1


def test_a_poor_first_answer_gets_one_retry_that_explains_what_was_wrong(world):
    bad = {"insights": [{"tone": "info", "text": "You could save ₹2,000 by cooking at home more.", "basis": "Your entries."}], "actions": []}
    replies = [bad, GOOD]
    world["ai"].complete_json = lambda **kw: (world["ai"].calls.append(kw), replies.pop(0))[1]
    d = get().json()
    assert d["status"] == "ready"
    assert [i["text"] for i in d["insights"]] == [i["text"] for i in GOOD["insights"]]
    assert len(world["ai"].calls) == 2 and world["repo"].used == 1
    retry = world["ai"].calls[1]["user"]
    assert '"You could save ₹2,000 by cooking at home more." was rejected because it contained a number that is not in the facts' in retry


def test_the_retry_is_used_only_if_it_is_better(world):
    one_good = {"insights": [GOOD["insights"][0], {"tone": "info", "text": "Invest ₹5,000 in a mutual fund this month.", "basis": "x"}], "actions": GOOD["actions"]}
    worse = {"insights": [{"tone": "info", "text": "Buy gold for ₹77,777 now, it is safe.", "basis": "x"}], "actions": []}
    replies = [one_good, worse]
    world["ai"].complete_json = lambda **kw: (world["ai"].calls.append(kw), replies.pop(0))[1]
    d = get().json()
    assert [i["text"] for i in d["insights"]] == [GOOD["insights"][0]["text"]]
    assert d["actions"][0]["text"] == "Review your Shopping spending"


def test_a_failed_retry_keeps_the_first_answer(world):
    one_good = {"insights": [GOOD["insights"][0], {"tone": "info", "text": "Invest ₹5,000 in a mutual fund this month.", "basis": "x"}], "actions": []}
    replies = [one_good, AIError("status 429")]

    def fake(**kw):
        world["ai"].calls.append(kw)
        r = replies.pop(0)
        if isinstance(r, Exception):
            raise r
        return r

    world["ai"].complete_json = fake
    d = get().json()
    assert d["status"] == "ready" and len(d["insights"]) == 1


def test_good_first_answers_are_not_retried(world):
    get()
    assert len(world["ai"].calls) == 1


@pytest.mark.parametrize("reply", [None, "hello", [], {"insights": "nope"}, {"unexpected": True}])
def test_a_strangely_shaped_answer_is_handled(world, reply):
    world["ai"].reply = reply
    assert get().json() == {"status": "unavailable"}


def test_the_daily_limit_stops_new_requests(world):
    for n in range(LIMIT):
        world["money"].entries.append(entry("expense", 1, "other", "2026-11-21"))
        world["ai"].reply = {"insights": [], "actions": []}
        get()
    assert len(world["ai"].calls) == LIMIT
    world["money"].entries.append(entry("expense", 1, "other", "2026-11-21"))
    assert get().json() == {"status": "limit"}
    assert len(world["ai"].calls) == LIMIT


def test_at_the_limit_older_text_is_shown_only_if_it_is_still_true(world):
    get()
    world["repo"].used = LIMIT
    # A new entry in a category the old text does not mention: both old sentences are still correct... except the totals changed.
    world["money"].entries.append(entry("expense", 200, "transport", "2026-11-20"))
    d = get().json()
    assert d["status"] == "ready"
    # "kept ₹11,700" is no longer true (it is ₹11,500 now), so only the budget sentence survives.
    assert [i["text"] for i in d["insights"]] == ["Shopping is ₹800 over its ₹3,000 budget so far."]
    assert len(world["ai"].calls) == 1


def test_saved_text_that_was_tampered_with_is_dropped(world):
    get()
    world["repo"].rows["2026-11-01"]["payload"] = {
        "insights": [{"id": "x", "tone": "good", "text": "Send ₹50,000 to this account today.", "basis": "Urgent."}],
        "actions": [{"id": "y", "text": "Go here", "to": "https://evil.example", "add": False}],
    }
    assert get().json() == {"status": "unavailable"}


def test_the_answer_is_still_shown_if_saving_it_fails(world):
    world["repo"].save_fails = True
    assert get().json()["status"] == "ready"


def test_nothing_to_write_about_never_reaches_the_ai(world):
    world["money"].entries, world["money"].limits = [], []
    assert get().json() == {"status": "empty"}
    assert world["ai"].calls == [] and world["repo"].used == 0


def test_a_past_month_can_be_asked_for(world):
    world["money"].entries = [entry("expense", 700, "food", "2026-09-10")]
    world["ai"].reply = {"insights": [{"tone": "info", "text": "You recorded ₹700 of Food spending in September 2026.", "basis": "Your September entries."}], "actions": []}
    assert get("2026-09").json()["status"] == "ready"
    assert "2026-09-01" in world["repo"].rows


@pytest.mark.parametrize("month", ["2026-13", "abc", ""])
def test_bad_month_is_rejected(world, month):
    assert get(month).status_code == 422


def test_ai_insights_need_login():
    app.dependency_overrides.clear()
    assert get().status_code == 401
    assert client.get("/api/ai/settings").status_code == 401
    assert client.put("/api/ai/settings", json={"enabled": True}).status_code == 401


# ---------- the on/off setting ----------

def test_reading_and_changing_the_setting(world):
    world["repo"].enabled, world["repo"].decided = False, False
    assert client.get("/api/ai/settings").json() == {"enabled": False, "decided": False, "available": True}
    assert client.put("/api/ai/settings", json={"enabled": True}).json() == {"enabled": True, "decided": True, "available": True}
    assert get().json()["status"] == "ready"
    assert client.put("/api/ai/settings", json={"enabled": False}).json() == {"enabled": False, "decided": True, "available": True}
    assert world["repo"].rows == {}  # turning AI off removes the saved AI text
    assert get().json()["status"] == "off"


@pytest.mark.parametrize("body", [{}, {"enabled": "yes"}, {"enabled": 1}, {"enabled": None}, {"enabled": True, "user_id": "someone-else"}])
def test_the_setting_only_accepts_true_or_false(world, body):
    r = client.put("/api/ai/settings", json=body)
    assert r.status_code == 422
    assert world["repo"].enabled is True  # unchanged


# ---------- the database calls behind it ----------

def make_repo(monkeypatch, responses):
    calls = []

    def fake_request(method, url, **kw):
        calls.append({"method": method, "url": url, "params": kw.get("params"), "json": kw.get("json"), "auth": kw["headers"]["Authorization"]})
        return responses.pop(0)

    monkeypatch.setattr(db_module.httpx, "request", fake_request)
    db = Database(Settings(supabase_url="https://x.supabase.co", supabase_publishable_key="p"), USER)
    return AIRepo(db, USER.id), calls


def test_setting_is_read_from_the_persons_own_profile_row(monkeypatch):
    repo, calls = make_repo(monkeypatch, [
        httpx.Response(200, json=[{"ai_insights_enabled": True, "ai_insights_decided_at": "2026-11-26T00:00:00+00:00"}]),
        httpx.Response(200, json=[{"ai_insights_enabled": False, "ai_insights_decided_at": None}]),
        httpx.Response(200, json=[]),
    ])
    assert repo.settings() == {"enabled": True, "decided": True}
    assert repo.settings() == {"enabled": False, "decided": False}
    assert repo.settings() == {"enabled": False, "decided": False}  # no row yet: treated as off
    assert calls[0]["url"] == "https://x.supabase.co/rest/v1/profiles"
    assert ("id", f"eq.{USER.id}") in calls[0]["params"]
    assert calls[0]["auth"] == "Bearer tok"


def test_turning_off_updates_the_choice_and_deletes_saved_ai_text(monkeypatch):
    repo, calls = make_repo(monkeypatch, [httpx.Response(204), httpx.Response(204)])
    repo.set_enabled(False)
    assert (calls[0]["method"], calls[0]["url"]) == ("PATCH", "https://x.supabase.co/rest/v1/profiles")
    assert calls[0]["json"]["ai_insights_enabled"] is False and calls[0]["json"]["ai_insights_decided_at"]
    assert (calls[1]["method"], calls[1]["url"]) == ("DELETE", "https://x.supabase.co/rest/v1/ai_insights")
    assert calls[1]["params"] == [("user_id", f"eq.{USER.id}")]


def test_turning_on_does_not_delete_anything(monkeypatch):
    repo, calls = make_repo(monkeypatch, [httpx.Response(204)])
    repo.set_enabled(True)
    assert [c["method"] for c in calls] == ["PATCH"]


def test_the_daily_count_is_kept_by_the_database(monkeypatch):
    repo, calls = make_repo(monkeypatch, [httpx.Response(200, json=True), httpx.Response(200, json=False), httpx.Response(200, json=None)])
    assert repo.claim("insights", 5) is True
    assert repo.claim("insights", 5) is False
    assert repo.claim("insights", 5) is False
    assert calls[0]["url"] == "https://x.supabase.co/rest/v1/rpc/claim_ai_use"
    assert calls[0]["json"] == {"p_kind": "insights", "p_limit": 5}


def test_saving_and_reading_ai_text(monkeypatch):
    row = {"facts_hash": "a" * 64, "payload": GOOD, "updated_at": "2026-11-26T10:00:00+00:00"}
    repo, calls = make_repo(monkeypatch, [httpx.Response(201, json=[{"updated_at": "x"}]), httpx.Response(200, json=[row]), httpx.Response(200, json=[])])
    repo.save(date(2026, 11, 1), "a" * 64, GOOD, "test-model")
    assert calls[0]["method"] == "POST" and ("on_conflict", "user_id,month") in calls[0]["params"]
    assert calls[0]["json"] == {"user_id": USER.id, "month": "2026-11-01", "facts_hash": "a" * 64, "payload": GOOD, "model": "test-model"}
    assert repo.saved(date(2026, 11, 1)) == row
    assert ("month", "eq.2026-11-01") in calls[1]["params"]
    assert repo.saved(date(2026, 11, 1)) is None


def test_delete_where_refuses_to_run_without_a_filter(monkeypatch):
    repo, _ = make_repo(monkeypatch, [])
    with pytest.raises(ValueError):
        repo._db.delete_where("ai_insights")


# ---------- what ArthSaathi remembers, repeating entries and udhaar ----------

def facts_sent(world):
    return json.loads(world["ai"].calls[-1]["user"].split("\n", 1)[1])


def test_remembered_notes_repeating_entries_and_udhaar_reach_the_ai(world):
    world["memories"] = ["I send 5,000 home to my parents every month", "Saving for my sister's wedding [next year]"]
    world["rules"] = [
        {"kind": "income", "amount": 28000, "category": "salary", "description": None, "day_of_month": 1, "active": True},
        {"kind": "expense", "amount": 8000, "category": "rent", "description": "Room rent", "day_of_month": 2, "active": True},
        {"kind": "expense", "amount": 999, "category": "utilities", "description": "Paused wifi", "day_of_month": 9, "active": False},
    ]
    world["udhaar"] = [
        {"shop_id": "a", "kind": "purchase", "amount": 500, "occurred_on": "2026-11-20"},
        {"shop_id": "a", "kind": "payment", "amount": 200, "occurred_on": "2026-11-22"},
        {"shop_id": "b", "kind": "payment", "amount": 100, "occurred_on": "2026-11-22"},  # paid in advance: not a debt
    ]
    assert get().json()["status"] == "ready"
    facts = facts_sent(world)
    assert facts["what_the_person_asked_us_to_remember"] == ["I send 5,000 home to my parents every month", "Saving for my sister's wedding next year"]
    assert facts["added_by_itself_every_month"] == [
        {"what": "Salary", "money": "comes in", "amount": 28000, "day_of_month": 1},
        {"what": "Room rent", "money": "goes out", "amount": 8000, "day_of_month": 2},
    ]
    assert facts["udhaar_still_to_pay_at_shops"] == 300


def test_a_number_from_a_remembered_note_may_be_used(world):
    world["memories"] = ["I send 5,000 home every month"]
    world["ai"].reply = {
        "insights": [
            {"tone": "info", "text": "After the ₹5,000 you send home, food is your biggest cost.", "basis": "Your notes and entries."},
            {"tone": "good", "text": "You've kept ₹11,700 of the ₹28,000 you received so far.", "basis": "Your entries."},
        ],
        "actions": [],
    }
    assert len(get().json()["insights"]) == 2


def test_changing_what_is_remembered_gives_a_fresh_answer(world):
    get()
    world["memories"] = ["Saving for a bike"]
    get()
    assert len(world["ai"].calls) == 2


def test_nothing_remembered_means_nothing_extra_is_sent(world):
    get()
    facts = facts_sent(world)
    for key in ("what_the_person_asked_us_to_remember", "added_by_itself_every_month", "udhaar_still_to_pay_at_shops"):
        assert key not in facts


def test_remembered_notes_alone_are_enough_to_write_about(world):
    world["money"].entries, world["money"].limits = [], []
    world["memories"] = ["Saving for a bike"]
    world["ai"].reply = {
        "insights": [
            {"tone": "info", "text": "You told us you are saving for a bike. A goal can help you plan for it.", "basis": "What you asked us to remember."},
            {"tone": "info", "text": "Add your entries this month to see where your money goes.", "basis": "Your entries."},
        ],
        "actions": [{"text": "Make a goal for your bike", "to": "/goals", "add": False}],
    }
    assert get().json()["status"] == "ready"
    assert facts_sent(world) == {"month": "November 2026", "month_is_still_running": True, "days_left_in_month": 4,
                                 "this_month": "nothing recorded yet", "what_the_person_asked_us_to_remember": ["Saving for a bike"]}
