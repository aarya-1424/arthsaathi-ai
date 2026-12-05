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

from app.i18n import MONTHS_HI, Lang, tr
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


def month_name(month: str, lang: Lang = "en") -> str:
    """'2026-11' -> 'November' (or 'नवंबर')"""
    number = int(month.split("-")[1])
    return MONTHS_HI[number - 1] if lang == "hi" else calendar.month_name[number]


def month_and_year(month: str, lang: Lang = "en") -> str:
    """'2027-08' -> 'August 2027' (or 'अगस्त 2027')"""
    return f"{month_name(month, lang)} {month.split('-')[0]}"


def one_decimal(part: int, whole: int) -> str:
    """part / whole to one decimal place, half up, without a trailing '.0' (2.5, 3, 0.4)."""
    value = (Decimal(part) / Decimal(whole)).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
    return str(value).removesuffix(".0")


def label(category: str, lang: Lang = "en") -> str:
    english = EXPENSE_LABELS.get(category)
    return tr(english, lang) if english else category.capitalize()


def build_insights(
    summary: MonthSummary,
    goals: list[GoalLike],
    profile: dict[str, Any] | None,
    today: date,
    lang: Lang = "en",
) -> list[Insight]:
    """Up to four insights, the most important first, in the person's language."""
    out: list[Insight] = []
    this = month_name(summary.month, lang)
    in_progress = summary.month == today.strftime("%Y-%m")
    entries_basis = tr("Based on the entries you recorded for {month}.", lang, month=this)
    budget_basis = tr("Your {month} budget and the spending you recorded.", lang, month=this)

    if summary.entry_count > 0:
        if summary.remaining < 0:
            out.append(Insight("overspent", "warn", tr("You've spent {amount} more than you received in {month}.", lang, amount=inr(-summary.remaining), month=this), entries_basis))

        for b in [b for b in summary.budgets if b.status == "over"][:2]:
            out.append(Insight(f"over-{b.category}", "warn",
                               tr("{category} is {amount} over its {limit} budget.", lang, category=label(b.category, lang), amount=inr(-b.remaining), limit=inr(b.limit)),
                               budget_basis))
        for b in [b for b in summary.budgets if b.status == "near" and b.remaining > 0][:1]:
            out.append(Insight(f"near-{b.category}", "info",
                               tr("{category} has {amount} left of its {limit} budget.", lang, category=label(b.category, lang), amount=inr(b.remaining), limit=inr(b.limit)),
                               budget_basis))

        if summary.total_income > 0 and summary.remaining > 0:
            out.append(Insight(
                "kept", "good",
                tr("You've kept {amount} of the {income} you received in {month} ({percent}%).", lang,
                   amount=inr(summary.remaining), income=inr(summary.total_income), month=this, percent=summary.savings_rate_percent),
                tr("Money received minus money spent, from your recorded entries.", lang),
            ))

        if summary.comparison and summary.comparison.expense_change != 0:
            last = month_name(previous_month(summary.month), lang)
            change = summary.comparison.expense_change
            note = tr(" {month} isn't over yet, so this can still change.", lang, month=this) if in_progress else ""
            basis = tr("Compares your recorded spending in {month} and {last}.{note}", lang, month=this, last=last, note=note)
            if change > 0:
                text = tr("You've spent {amount} more than in {last}." if in_progress else "You spent {amount} more than in {last}.", lang, amount=inr(change), last=last)
                out.append(Insight("more-than-last-month", "info", text, basis))
            else:
                text = tr("So far you've spent {amount} less than in {last}." if in_progress else "You spent {amount} less than in {last}.", lang, amount=inr(-change), last=last)
                out.append(Insight("less-than-last-month", "good", text, basis))

        if summary.categories and summary.total_expenses > 0:
            top = summary.categories[0]
            out.append(Insight(
                "top-category", "info",
                tr("{category} is your biggest expense in {month}: {amount} ({percent}% of your spending).", lang,
                   category=label(top.category, lang), month=this, amount=inr(top.spent), percent=top.share_percent),
                entries_basis,
            ))

    paced = next((g for g in goals if not g.completed and g.monthly_contribution and g.estimated_completion), None)
    if paced:
        out.append(Insight(
            "goal-pace", "info",
            tr("At {amount} a month, you could reach \"{goal}\" around {when}.", lang,
               amount=inr(paced.monthly_contribution), goal=paced.name, when=month_and_year(paced.estimated_completion, lang)),
            tr("Assumes you save the same amount every month, and doesn't count any interest.", lang),
        ))

    fund = (profile or {}).get("emergency_fund") or 0
    usual = (profile or {}).get("monthly_expenses") or 0
    if fund > 0 and usual > 0:
        months = one_decimal(fund, usual)
        unit = tr("month" if months == "1" else "months", lang)
        out.append(Insight(
            "emergency-cover", "info",
            tr("Your emergency savings of {amount} would cover about {months} {unit} of your usual expenses.", lang, amount=inr(fund), months=months, unit=unit),
            tr("Uses the {amount} monthly expenses from your profile.", lang, amount=inr(usual)),
        ))

    return out[:MAX_INSIGHTS]


def build_actions(summary: MonthSummary, goals: list[GoalLike], profile: dict[str, Any] | None, lang: Lang = "en") -> list[Action]:
    """Up to three useful next steps. Never a long list."""
    out: list[Action] = []
    this = month_name(summary.month, lang)

    if summary.entry_count == 0:
        out.append(Action("first-entry", tr("Add what you received and spent in {month}", lang, month=this), "/money", add=True))
    over = [b for b in summary.budgets if b.status == "over"]
    if over:
        out.append(Action(f"review-{over[0].category}", tr("Review your {category} spending", lang, category=label(over[0].category, lang)), "/money"))
    if summary.entry_count > 0 and not summary.budgets:
        out.append(Action("set-budget", tr("Set a monthly budget", lang), "/money"))

    if not goals:
        out.append(Action("first-goal", tr("Create your first savings goal", lang), "/goals"))
    else:
        has_emergency_goal = any("emergency" in g.name.lower() or "इमरजेंसी" in g.name for g in goals)
        has_emergency_savings = ((profile or {}).get("emergency_fund") or 0) > 0
        if not has_emergency_goal and not has_emergency_savings:
            out.append(Action("emergency-goal", tr("Create an emergency fund goal", lang), "/goals"))
        late = next((g for g in goals if g.overdue), None)
        if late:
            out.append(Action("overdue-goal", tr("Set a new date for \"{goal}\"", lang, goal=late.name), "/goals"))

    if not out:
        out.append(Action("profile", tr("Keep your profile up to date", lang), "/profile"))
    return out[:MAX_ACTIONS]
