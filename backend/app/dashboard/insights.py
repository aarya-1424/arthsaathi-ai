"""Insights and recommended actions for the dashboard.

Plain, tested rules. No AI writes these sentences, and no number is ever invented:
every figure comes from the user's own entries, budgets, goals or profile, and each insight
says what it is based on.
"""
import calendar
from dataclasses import dataclass
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from typing import Any, Literal, Protocol

from app.money.calc import MonthSummary, previous_month

MAX_INSIGHTS = 4
MAX_ACTIONS = 3

EXPENSE_LABELS = {
    "rent": "Rent", "food": "Food", "groceries": "Groceries", "transport": "Transport", "education": "Education",
    "medical": "Medical", "utilities": "Bills and utilities", "shopping": "Shopping", "family": "Family",
    "entertainment": "Entertainment", "emi": "Loan EMIs", "other": "Other spending",
}


@dataclass
class Insight:
    id: str
    tone: Literal["good", "info", "warn"]
    text: str
    basis: str  # what this is based on, shown under the insight


@dataclass
class Action:
    id: str
    text: str
    to: str  # the page it opens
    add: bool = False  # open the "add entry" form straight away


class GoalLike(Protocol):
    name: str
    completed: bool
    overdue: bool
    monthly_contribution: int | None
    estimated_completion: str | None


def inr(amount: int) -> str:
    """₹1,50,000 style (Indian digit grouping)."""
    digits = str(abs(int(amount)))
    if len(digits) > 3:
        head, tail = digits[:-3], digits[-3:]
        groups = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        groups.insert(0, head)
        digits = ",".join(groups) + "," + tail
    return ("-" if amount < 0 else "") + "₹" + digits


def month_name(month: str) -> str:
    """'2026-11' -> 'November'"""
    return calendar.month_name[int(month.split("-")[1])]


def month_and_year(month: str) -> str:
    """'2027-08' -> 'August 2027'"""
    year, mon = month.split("-")
    return f"{calendar.month_name[int(mon)]} {year}"


def one_decimal(part: int, whole: int) -> str:
    """part / whole to one decimal place, half up, without a trailing '.0' (2.5, 3, 0.4)."""
    value = (Decimal(part) / Decimal(whole)).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
    return str(value).removesuffix(".0")


def label(category: str) -> str:
    return EXPENSE_LABELS.get(category, category.capitalize())


def build_insights(
    summary: MonthSummary,
    goals: list[GoalLike],
    profile: dict[str, Any] | None,
    today: date,
) -> list[Insight]:
    """Up to four insights, the most important first."""
    out: list[Insight] = []
    this = month_name(summary.month)
    in_progress = summary.month == today.strftime("%Y-%m")
    entries_basis = f"Based on the entries you recorded for {this}."

    if summary.entry_count > 0:
        if summary.remaining < 0:
            out.append(Insight("overspent", "warn", f"You've spent {inr(-summary.remaining)} more than you received in {this}.", entries_basis))

        for b in [b for b in summary.budgets if b.status == "over"][:2]:
            out.append(Insight(f"over-{b.category}", "warn", f"{label(b.category)} is {inr(-b.remaining)} over its {inr(b.limit)} budget.",
                               f"Your {this} budget and the spending you recorded."))
        for b in [b for b in summary.budgets if b.status == "near" and b.remaining > 0][:1]:
            out.append(Insight(f"near-{b.category}", "info", f"{label(b.category)} has {inr(b.remaining)} left of its {inr(b.limit)} budget.",
                               f"Your {this} budget and the spending you recorded."))

        if summary.total_income > 0 and summary.remaining > 0:
            out.append(Insight(
                "kept", "good",
                f"You've kept {inr(summary.remaining)} of the {inr(summary.total_income)} you received in {this} ({summary.savings_rate_percent}%).",
                "Money received minus money spent, from your recorded entries.",
            ))

        if summary.comparison and summary.comparison.expense_change != 0:
            last = month_name(previous_month(summary.month))
            change = summary.comparison.expense_change
            not_over = f" {this} isn't over yet, so this can still change." if in_progress else ""
            if change > 0:
                text = f"You've spent {inr(change)} more than in {last}." if in_progress else f"You spent {inr(change)} more than in {last}."
                out.append(Insight("more-than-last-month", "info", text, f"Compares your recorded spending in {this} and {last}.{not_over}"))
            else:
                text = f"So far you've spent {inr(-change)} less than in {last}." if in_progress else f"You spent {inr(-change)} less than in {last}."
                out.append(Insight("less-than-last-month", "good", text, f"Compares your recorded spending in {this} and {last}.{not_over}"))

        if summary.categories and summary.total_expenses > 0:
            top = summary.categories[0]
            out.append(Insight(
                "top-category", "info",
                f"{label(top.category)} is your biggest expense in {this}: {inr(top.spent)} ({top.share_percent}% of your spending).",
                entries_basis,
            ))

    paced = next((g for g in goals if not g.completed and g.monthly_contribution and g.estimated_completion), None)
    if paced:
        out.append(Insight(
            "goal-pace", "info",
            f"At {inr(paced.monthly_contribution)} a month, you could reach \"{paced.name}\" around {month_and_year(paced.estimated_completion)}.",
            "Assumes you save the same amount every month, and doesn't count any interest.",
        ))

    fund = (profile or {}).get("emergency_fund") or 0
    usual = (profile or {}).get("monthly_expenses") or 0
    if fund > 0 and usual > 0:
        months = one_decimal(fund, usual)
        unit = "month" if months == "1" else "months"
        out.append(Insight(
            "emergency-cover", "info",
            f"Your emergency savings of {inr(fund)} would cover about {months} {unit} of your usual expenses.",
            f"Uses the {inr(usual)} monthly expenses from your profile.",
        ))

    return out[:MAX_INSIGHTS]


def build_actions(summary: MonthSummary, goals: list[GoalLike], profile: dict[str, Any] | None) -> list[Action]:
    """Up to three useful next steps. Never a long list."""
    out: list[Action] = []
    this = month_name(summary.month)

    if summary.entry_count == 0:
        out.append(Action("first-entry", f"Add what you received and spent in {this}", "/money", add=True))
    over = [b for b in summary.budgets if b.status == "over"]
    if over:
        out.append(Action(f"review-{over[0].category}", f"Review your {label(over[0].category)} spending", "/money"))
    if summary.entry_count > 0 and not summary.budgets:
        out.append(Action("set-budget", "Set a monthly budget", "/money"))

    if not goals:
        out.append(Action("first-goal", "Create your first savings goal", "/goals"))
    else:
        has_emergency_goal = any("emergency" in g.name.lower() for g in goals)
        has_emergency_savings = ((profile or {}).get("emergency_fund") or 0) > 0
        if not has_emergency_goal and not has_emergency_savings:
            out.append(Action("emergency-goal", "Create an emergency fund goal", "/goals"))
        late = next((g for g in goals if g.overdue), None)
        if late:
            out.append(Action("overdue-goal", f"Set a new date for \"{late.name}\"", "/goals"))

    if not out:
        out.append(Action("profile", "Keep your profile up to date", "/profile"))
    return out[:MAX_ACTIONS]
