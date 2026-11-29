from dataclasses import dataclass
from datetime import date

import pytest

from app.dashboard.insights import build_actions, build_insights, inr, month_and_year, month_name, one_decimal
from app.money.calc import Entry, Limit, summarize

TODAY = date(2026, 11, 26)


@dataclass
class G:
    name: str = "Laptop"
    completed: bool = False
    overdue: bool = False
    monthly_contribution: int | None = None
    estimated_completion: str | None = None


def inc(amount, category="salary"):
    return Entry("income", amount, category)


def exp(amount, category="food"):
    return Entry("expense", amount, category)


def nov(entries, limits=(), previous=None):
    return summarize("2026-11", entries, limits, previous)


def ids(items):
    return [i.id for i in items]


# ---------- formatting ----------

@pytest.mark.parametrize("amount,text", [
    (0, "₹0"), (950, "₹950"), (1000, "₹1,000"), (28000, "₹28,000"), (150000, "₹1,50,000"),
    (12345678, "₹1,23,45,678"), (10_000_000_000, "₹10,00,00,00,000"), (-2500, "-₹2,500"),
])
def test_inr_uses_indian_grouping(amount, text):
    assert inr(amount) == text


def test_month_names():
    assert month_name("2026-11") == "November"
    assert month_and_year("2027-08") == "August 2027"


@pytest.mark.parametrize("part,whole,text", [(50000, 20000, "2.5"), (60000, 20000, "3"), (20000, 20000, "1"), (5000, 20000, "0.3"), (45000, 20000, "2.3")])
def test_one_decimal_rounds_half_up_and_drops_point_zero(part, whole, text):
    assert one_decimal(part, whole) == text


# ---------- insights ----------

def test_nothing_recorded_and_no_goals_or_profile_gives_no_insights():
    assert build_insights(nov([]), [], None, TODAY) == []


def test_spec_examples_kept_and_spent_more_than_last_month():
    # Spec: "You spent ₹2,000 more this month than last month."
    s = nov([inc(28000), exp(12000)], previous=[exp(10000)])
    out = {i.id: i for i in build_insights(s, [], None, TODAY)}
    assert out["kept"].text == "You've kept ₹16,000 of the ₹28,000 you received in November (57.1%)."
    assert out["kept"].tone == "good"
    assert out["more-than-last-month"].text == "You've spent ₹2,000 more than in October."
    assert "November isn't over yet" in out["more-than-last-month"].basis


def test_less_than_last_month_says_so_far_while_the_month_is_running():
    s = nov([inc(28000), exp(7000)], previous=[exp(10000)])
    i = next(i for i in build_insights(s, [], None, TODAY) if i.id == "less-than-last-month")
    assert i.text == "So far you've spent ₹3,000 less than in October."
    assert i.tone == "good"


def test_a_finished_month_is_stated_plainly():
    later = date(2027, 1, 5)
    more = next(i for i in build_insights(nov([exp(12000)], previous=[exp(10000)]), [], None, later) if i.id == "more-than-last-month")
    assert more.text == "You spent ₹2,000 more than in October."
    assert "isn't over yet" not in more.basis
    less = next(i for i in build_insights(nov([exp(7000)], previous=[exp(10000)]), [], None, later) if i.id == "less-than-last-month")
    assert less.text == "You spent ₹3,000 less than in October."


def test_january_compares_with_december():
    s = summarize("2027-01", [exp(12000)], (), [exp(10000)])
    i = next(i for i in build_insights(s, [], None, date(2027, 1, 20)) if i.id == "more-than-last-month")
    assert i.text == "You've spent ₹2,000 more than in December."


def test_no_comparison_without_last_month_data_or_when_equal():
    assert "more-than-last-month" not in ids(build_insights(nov([exp(500)]), [], None, TODAY))
    same = build_insights(nov([exp(500)], previous=[exp(500)]), [], None, TODAY)
    assert not {"more-than-last-month", "less-than-last-month"} & set(ids(same))


def test_overspending_comes_first_and_no_kept_message():
    s = nov([inc(10000), exp(12500, "shopping")])
    out = build_insights(s, [], None, TODAY)
    assert out[0].id == "overspent"
    assert out[0].text == "You've spent ₹2,500 more than you received in November."
    assert out[0].tone == "warn"
    assert "kept" not in ids(out)


def test_budget_insights_use_real_amounts():
    s = nov([inc(40000), exp(3800, "shopping"), exp(4500, "food"), exp(1500, "transport")],
            [Limit("shopping", 3000), Limit("food", 5000), Limit("transport", 3000)])
    out = {i.id: i for i in build_insights(s, [], None, TODAY)}
    assert out["over-shopping"].text == "Shopping is ₹800 over its ₹3,000 budget."
    assert out["near-food"].text == "Food has ₹500 left of its ₹5,000 budget."
    assert "over-transport" not in out and "near-transport" not in out


def test_a_budget_used_exactly_is_not_reported_as_having_zero_left():
    s = nov([inc(40000), exp(8000, "rent")], [Limit("rent", 8000)])
    assert not any(i.id.startswith(("near-", "over-")) for i in build_insights(s, [], None, TODAY))


def test_top_category():
    s = nov([exp(8000, "rent"), exp(5000, "family"), exp(4500, "food"), exp(1500, "emi")])
    i = next(i for i in build_insights(s, [], None, TODAY) if i.id == "top-category")
    assert i.text == "Rent is your biggest expense in November: ₹8,000 (42.1% of your spending)."


def test_goal_pace_uses_the_first_unfinished_goal_with_an_estimate():
    goals = [G("Trip", completed=True, monthly_contribution=1000, estimated_completion="2026-12"), G("No plan"),
             G("Laptop", monthly_contribution=5000, estimated_completion="2027-08")]
    i = next(i for i in build_insights(nov([]), goals, None, TODAY) if i.id == "goal-pace")
    assert i.text == 'At ₹5,000 a month, you could reach "Laptop" around August 2027.'
    assert "same amount every month" in i.basis and "interest" in i.basis


def test_emergency_cover_comes_from_the_profile():
    profile = {"emergency_fund": 50000, "monthly_expenses": 20000}
    i = next(i for i in build_insights(nov([]), [], profile, TODAY) if i.id == "emergency-cover")
    assert i.text == "Your emergency savings of ₹50,000 would cover about 2.5 months of your usual expenses."
    assert i.basis == "Uses the ₹20,000 monthly expenses from your profile."
    one = next(i for i in build_insights(nov([]), [], {"emergency_fund": 20000, "monthly_expenses": 20000}, TODAY) if i.id == "emergency-cover")
    assert "about 1 month of" in one.text


@pytest.mark.parametrize("profile", [None, {}, {"emergency_fund": None, "monthly_expenses": 20000}, {"emergency_fund": 0, "monthly_expenses": 20000},
                                      {"emergency_fund": 50000, "monthly_expenses": 0}])
def test_no_emergency_cover_without_both_numbers(profile):
    assert "emergency-cover" not in ids(build_insights(nov([]), [], profile, TODAY))


def test_never_more_than_four_insights_and_warnings_first():
    s = nov([inc(20000), exp(9000, "shopping"), exp(9000, "food"), exp(9000, "rent")],
            [Limit("shopping", 3000), Limit("food", 5000), Limit("rent", 8000)], previous=[exp(1000)])
    out = build_insights(s, [G(monthly_contribution=5000, estimated_completion="2027-08")], {"emergency_fund": 50000, "monthly_expenses": 20000}, TODAY)
    assert len(out) == 4
    assert out[0].id == "overspent"
    assert [i.tone for i in out[:3]] == ["warn", "warn", "warn"]  # overspent + the two worst budgets


def test_every_insight_says_what_it_is_based_on():
    s = nov([inc(28000), exp(12000)], [Limit("food", 13000)], previous=[exp(10000)])
    for i in build_insights(s, [G(monthly_contribution=5000, estimated_completion="2027-08")], {"emergency_fund": 5000, "monthly_expenses": 20000}, TODAY):
        assert i.basis.strip()


# ---------- recommended actions ----------

def test_brand_new_user_gets_first_entry_and_first_goal():
    out = build_actions(nov([]), [], None)
    assert [(a.id, a.to, a.add) for a in out] == [("first-entry", "/money", True), ("first-goal", "/goals", False)]
    assert out[0].text == "Add what you received and spent in November"


def test_entries_without_a_budget_suggest_setting_one():
    assert "set-budget" in ids(build_actions(nov([exp(500)]), [G()], {"emergency_fund": 1000}))
    assert "set-budget" not in ids(build_actions(nov([exp(500)], [Limit("food", 5000)]), [G()], {"emergency_fund": 1000}))


def test_over_budget_suggests_reviewing_that_category():
    out = build_actions(nov([exp(3800, "shopping")], [Limit("shopping", 3000)]), [G("Emergency fund")], None)
    assert out[0].text == "Review your Shopping spending"


def test_emergency_goal_is_suggested_only_when_there_is_no_goal_and_no_savings():
    # Spec: "You have not created an emergency fund goal yet."
    s = nov([exp(500)], [Limit("food", 5000)])
    assert "emergency-goal" in ids(build_actions(s, [G("Laptop")], None))
    assert "emergency-goal" not in ids(build_actions(s, [G("My EMERGENCY fund")], None))
    assert "emergency-goal" not in ids(build_actions(s, [G("Laptop")], {"emergency_fund": 50000}))


def test_overdue_goal_asks_for_a_new_date():
    s = nov([exp(500)], [Limit("food", 5000)])
    out = build_actions(s, [G("Emergency fund"), G("Laptop", overdue=True)], None)
    assert out[0].text == 'Set a new date for "Laptop"'


def test_all_in_order_falls_back_to_one_gentle_action():
    s = nov([exp(500)], [Limit("food", 5000)])
    out = build_actions(s, [G("Emergency fund")], None)
    assert [(a.id, a.to) for a in out] == [("profile", "/profile")]


def test_never_more_than_three_actions():
    out = build_actions(nov([exp(3800, "shopping")], [Limit("shopping", 3000)]), [G("Laptop", overdue=True)], None)
    assert len(out) <= 3
    assert len(build_actions(nov([]), [G("Laptop", overdue=True)], None)) == 3
