import pytest

from app.udhaar.calc import alert_after_change, limit_status, shop_totals, taken_in_month, total_owed

DEC = "2026-12"


# ---------- what is owed ----------

def test_balance_is_bought_minus_paid_for_each_shop():
    totals = shop_totals([
        ("a", "purchase", 30, "2026-12-01"), ("a", "purchase", 120, "2026-12-03"), ("a", "payment", 50, "2026-12-05"),
        ("b", "purchase", 400, "2026-11-20"),
    ])
    a, b = totals["a"], totals["b"]
    assert (a.bought, a.paid, a.balance, a.entry_count, a.last_on) == (150, 50, 100, 3, "2026-12-05")
    assert (b.bought, b.paid, b.balance, b.entry_count, b.last_on) == (400, 0, 400, 1, "2026-11-20")
    assert total_owed(totals.values()) == 500


def test_the_boyfriend_story_adds_up():
    # He thought ₹1,500, the shopkeeper said ₹1,800. His own list settles it.
    lines = [("shop", "purchase", amount, "2026-12-0%d" % day) for day, amount in [(1, 300), (2, 450), (3, 250), (4, 500)]]
    assert shop_totals(lines)["shop"].balance == 1500


def test_nothing_recorded_means_nothing_owed():
    assert shop_totals([]) == {}
    assert total_owed([]) == 0


def test_paying_in_advance_at_one_shop_does_not_hide_a_debt_at_another():
    totals = shop_totals([("a", "payment", 200, "2026-12-01"), ("b", "purchase", 300, "2026-12-01")])
    assert totals["a"].balance == -200
    assert total_owed(totals.values()) == 300


def test_fully_paid_is_zero():
    totals = shop_totals([("a", "purchase", 1800, "2026-12-01"), ("a", "payment", 1800, "2026-12-07")])
    assert totals["a"].balance == 0 and total_owed(totals.values()) == 0


# ---------- credit taken this month ----------

def test_only_this_months_purchases_count_towards_the_limit():
    lines = [("purchase", 300, "2026-12-01"), ("purchase", 200, "2026-12-31"), ("purchase", 999, "2026-11-30"),
             ("purchase", 999, "2027-01-01"), ("payment", 400, "2026-12-10")]
    assert taken_in_month(lines, DEC) == 500
    assert taken_in_month([], DEC) == 0


# ---------- the limit the person set ----------

@pytest.mark.parametrize("taken,status,left,over_by,percent", [
    (0, "ok", 1000, 0, 0.0),
    (799, "ok", 201, 0, 79.9),
    (800, "near", 200, 0, 80.0),  # ₹200 below the limit: the first warning
    (999, "near", 1, 0, 99.9),
    (1000, "reached", 0, 0, 100.0),
    (1001, "over", 0, 1, 100.1),
    (1500, "over", 0, 500, 150.0),
])
def test_limit_status_at_every_stage(taken, status, left, over_by, percent):
    s = limit_status(1000, taken, DEC)
    assert (s.status, s.left, s.over_by, s.used_percent, s.limit, s.taken) == (status, left, over_by, percent, 1000, taken)


def test_messages_use_real_amounts_and_the_month():
    assert limit_status(1000, 400, DEC).message == "₹600 left of your ₹1,000 udhaar limit for December."
    assert limit_status(1000, 800, DEC).message == "You're close to your udhaar limit for December: only ₹200 left of ₹1,000."
    assert limit_status(1000, 1000, DEC).message == "You've reached your ₹1,000 udhaar limit for December."
    assert limit_status(1000, 1500, DEC).message == "You planned ₹1,000 of udhaar for December. You're now at ₹1,500, which is ₹500 over."
    assert limit_status(150000, 120000, "2027-01").message == "You're close to your udhaar limit for January: only ₹30,000 left of ₹1,50,000."


@pytest.mark.parametrize("limit", [None, 0, -5])
def test_no_limit_means_no_status(limit):
    assert limit_status(limit, 500, DEC) is None


def test_small_limits_work_too():
    assert limit_status(1, 0, DEC).status == "ok"
    assert limit_status(1, 1, DEC).status == "reached"
    assert limit_status(5, 4, DEC).status == "near"


# ---------- when to speak up ----------

def step(before, after, limit=1000):
    return alert_after_change(limit_status(limit, before, DEC), limit_status(limit, after, DEC))


def test_alerts_follow_the_story_the_founder_described():
    assert step(0, 500) is None  # well under: stay quiet
    assert step(500, 700) is None
    assert step(700, 800) == "You're close to your udhaar limit for December: only ₹200 left of ₹1,000."
    assert step(800, 900) is None  # already warned: no nagging
    assert step(900, 1000) == "You've reached your ₹1,000 udhaar limit for December."
    assert step(1000, 1200) == "You planned ₹1,000 of udhaar for December. You're now at ₹1,200, which is ₹200 over."
    # every further purchase shows the growing overshoot
    assert step(1200, 1500) == "You planned ₹1,000 of udhaar for December. You're now at ₹1,500, which is ₹500 over."


def test_one_big_purchase_can_jump_straight_past_the_limit():
    assert "₹800 over" in step(0, 1800)
    assert step(700, 1000).startswith("You've reached")


def test_corrections_that_help_are_quiet():
    assert step(1500, 1200) is None  # still over, but less than before
    assert step(1500, 900) is None
    assert step(1500, 1500) is None


def test_no_limit_no_alert():
    assert alert_after_change(None, None) is None
    assert alert_after_change(limit_status(1000, 1500, DEC), None) is None


def test_setting_a_limit_when_already_past_it_speaks_up():
    assert "₹500 over" in alert_after_change(None, limit_status(1000, 1500, DEC))
    assert alert_after_change(None, limit_status(1000, 100, DEC)) is None
