from dataclasses import asdict
from datetime import date
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query

from app.api.goals import PRIORITY_ORDER, with_progress
from app.dashboard.insights import build_actions, build_insights
from app.db import Database, get_db
from app.goals.repo import GoalsRepo, get_goals_repo
from app.money.calc import Entry, Limit, month_bounds, month_list, monthly_totals, previous_month, summarize
from app.money.repo import SUMMARY_LIMIT, MoneyRepo, get_money_repo
from app.schemas.money import MonthStr, today_in_india

router = APIRouter(tags=["dashboard"])

TREND_MONTHS = 6
GOALS_SHOWN = 3
PROFILE_COLUMNS = "monthly_income,monthly_expenses,monthly_savings,monthly_emi,emergency_fund"


def get_profile_numbers(db: Annotated[Database, Depends(get_db)]) -> dict[str, Any] | None:
    """The money numbers from the user's profile (the database only ever returns the user's own row)."""
    rows = db.select("financial_profiles", PROFILE_COLUMNS, [], limit=1)
    return rows[0] if rows else None


@router.get("/dashboard")
def dashboard(
    month: Annotated[MonthStr, Query(description="Month as YYYY-MM, e.g. 2026-11")],
    money: Annotated[MoneyRepo, Depends(get_money_repo)],
    goals_repo: Annotated[GoalsRepo, Depends(get_goals_repo)],
    profile: Annotated[dict[str, Any] | None, Depends(get_profile_numbers)],
    today: Annotated[date, Depends(today_in_india)],
) -> dict[str, Any]:
    """Everything the Home page needs, in one request: this month, the trend, goals, insights and next steps."""
    months = month_list(month, TREND_MONTHS)
    start, _ = month_bounds(months[0])
    _, stop = month_bounds(months[-1])
    # One read covers this month, last month and the 6-month trend.
    rows = money.list_entries(start, stop, columns="kind,amount,category,occurred_on", limit=SUMMARY_LIMIT)

    def entries_of(m: str) -> list[Entry]:
        return [Entry(r["kind"], r["amount"], r["category"]) for r in rows if r["occurred_on"].startswith(m)]

    limits = [Limit(b["category"], b["amount"]) for b in money.budgets(month_bounds(month)[0])]
    summary = summarize(month, entries_of(month), limits, entries_of(previous_month(month)))
    trend = monthly_totals(((r["occurred_on"], r["kind"], r["amount"]) for r in rows), months)

    goals = sorted(
        (with_progress(r, today) for r in goals_repo.list()),
        key=lambda g: (g.completed, PRIORITY_ORDER[g.priority], g.created_at),
    )
    active = [g for g in goals if not g.completed]

    return {
        "month": month,
        "summary": asdict(summary),
        "trend": [asdict(t) for t in trend],
        "goals": {
            "active": [g.model_dump(mode="json") for g in active[:GOALS_SHOWN]],
            "active_count": len(active),
            "reached_count": len(goals) - len(active),
        },
        "profile": profile,
        "insights": [asdict(i) for i in build_insights(summary, goals, profile, today)],
        "actions": [asdict(a) for a in build_actions(summary, goals, profile)],
    }
