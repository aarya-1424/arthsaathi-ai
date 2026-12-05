import logging
from dataclasses import asdict
from datetime import date
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query

from app.ai.client import AIClient, AIError, get_ai_client
from app.ai.repo import AIRepo, get_ai_repo
from app.api.goals import PRIORITY_ORDER, with_progress
from app.config import Settings, get_settings
from app.i18n import Lang, get_lang
from app.dashboard import ai_insights
from app.dashboard.insights import build_actions, build_insights
from app.db import Database, get_db
from app.goals.repo import GoalsRepo, get_goals_repo
from app.memory.repo import MemoryRepo, get_memory_repo
from app.recurring.repo import RecurringRepo, get_recurring_repo
from app.udhaar.calc import shop_totals, total_owed
from app.udhaar.repo import UdhaarRepo, get_udhaar_repo
from app.money.calc import Entry, Limit, MonthSummary, month_bounds, month_list, monthly_totals, previous_month, summarize
from app.money.repo import SUMMARY_LIMIT, MoneyRepo, get_money_repo
from app.schemas.goals import GoalOut
from app.schemas.money import MonthStr, today_in_india

logger = logging.getLogger("arthsaathi.dashboard")

router = APIRouter(tags=["dashboard"])

TREND_MONTHS = 6
GOALS_SHOWN = 3
PROFILE_COLUMNS = "monthly_income,monthly_expenses,monthly_savings,monthly_emi,emergency_fund"


def get_profile_numbers(db: Annotated[Database, Depends(get_db)]) -> dict[str, Any] | None:
    """The money numbers from the user's profile (the database only ever returns the user's own row)."""
    rows = db.select("financial_profiles", PROFILE_COLUMNS, [], limit=1)
    return rows[0] if rows else None


def get_ai_profile(db: Annotated[Database, Depends(get_db)]) -> dict[str, Any] | None:
    """The parts of the user's profile the AI may see (no name, no email, no state, no free text)."""
    rows = db.select("financial_profiles", ai_insights.AI_PROFILE_COLUMNS, [], limit=1)
    return rows[0] if rows else None


def load_month(month: str, money: MoneyRepo, months: list[str]) -> tuple[MonthSummary, list[dict[str, Any]]]:
    """Reads the entries for `months` (oldest first, ending with `month`) in one go and sums up `month`."""
    start, _ = month_bounds(months[0])
    _, stop = month_bounds(months[-1])
    rows = money.list_entries(start, stop, columns="kind,amount,category,occurred_on", limit=SUMMARY_LIMIT)

    def entries_of(m: str) -> list[Entry]:
        return [Entry(r["kind"], r["amount"], r["category"]) for r in rows if r["occurred_on"].startswith(m)]

    limits = [Limit(b["category"], b["amount"]) for b in money.budgets(month_bounds(month)[0])]
    return summarize(month, entries_of(month), limits, entries_of(previous_month(month))), rows


def load_goals(goals_repo: GoalsRepo, today: date) -> list[GoalOut]:
    """All goals with their progress worked out: unfinished first, most important first."""
    return sorted(
        (with_progress(r, today) for r in goals_repo.list()),
        key=lambda g: (g.completed, PRIORITY_ORDER[g.priority], g.created_at),
    )


@router.get("/dashboard")
def dashboard(
    month: Annotated[MonthStr, Query(description="Month as YYYY-MM, e.g. 2026-11")],
    money: Annotated[MoneyRepo, Depends(get_money_repo)],
    goals_repo: Annotated[GoalsRepo, Depends(get_goals_repo)],
    profile: Annotated[dict[str, Any] | None, Depends(get_profile_numbers)],
    today: Annotated[date, Depends(today_in_india)],
    lang: Annotated[Lang, Depends(get_lang)],
) -> dict[str, Any]:
    """Everything the Home page needs, in one request: this month, the trend, goals, insights and next steps."""
    months = month_list(month, TREND_MONTHS)
    # One read covers this month, last month and the 6-month trend.
    summary, rows = load_month(month, money, months)
    trend = monthly_totals(((r["occurred_on"], r["kind"], r["amount"]) for r in rows), months)
    goals = load_goals(goals_repo, today)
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
        "insights": [asdict(i) for i in build_insights(summary, goals, profile, today, lang)],
        "actions": [asdict(a) for a in build_actions(summary, goals, profile, lang)],
    }


@router.get("/dashboard/ai")
def ai_dashboard(
    month: Annotated[MonthStr, Query(description="Month as YYYY-MM, e.g. 2026-11")],
    money: Annotated[MoneyRepo, Depends(get_money_repo)],
    goals_repo: Annotated[GoalsRepo, Depends(get_goals_repo)],
    profile: Annotated[dict[str, Any] | None, Depends(get_ai_profile)],
    repo: Annotated[AIRepo, Depends(get_ai_repo)],
    memory: Annotated[MemoryRepo, Depends(get_memory_repo)],
    recurring: Annotated[RecurringRepo, Depends(get_recurring_repo)],
    udhaar: Annotated[UdhaarRepo, Depends(get_udhaar_repo)],
    ai: Annotated[AIClient | None, Depends(get_ai_client)],
    settings: Annotated[Settings, Depends(get_settings)],
    today: Annotated[date, Depends(today_in_india)],
    lang: Annotated[Lang, Depends(get_lang)],
) -> dict[str, Any]:
    """Insights and next steps written by AI for this person, from facts our own code worked out.

    The Home page loads this separately, after the normal dashboard, and keeps its plain-rule
    insights whenever the answer here is anything other than "ready".

    status:
      off          the person has not turned AI on (nothing is sent anywhere)
      empty        there is nothing personal to write about yet
      ready        `insights` and `actions` are safe to show
      limit        today's AI limit is used up
      unavailable  AI is not set up, did not answer, or nothing it wrote passed our checks
    """
    prefs = repo.settings()
    if not prefs["enabled"]:
        return {"status": "off", "decided": prefs["decided"], "available": ai is not None}

    summary, _ = load_month(month, money, month_list(month, 2))
    owed = total_owed(shop_totals((r["shop_id"], r["kind"], r["amount"], str(r["occurred_on"])) for r in udhaar.all_lines()).values())
    facts = ai_insights.build_facts(
        summary, load_goals(goals_repo, today), profile, today,
        memories=memory.remembered(), fixed=recurring.rules(), udhaar_owed=owed,
    )
    if not ai_insights.has_content(facts):
        return {"status": "empty"}

    month_start = month_bounds(month)[0]
    saved = repo.saved(month_start)

    def answer(payload: Any, generated_at: str | None, otherwise: str) -> dict[str, Any]:
        # Saved text is checked again against today's numbers, so anything out of date is dropped.
        insights, actions = ai_insights.validate(payload, facts, lang=lang)
        if not insights:
            return {"status": otherwise}
        return {"status": "ready", **ai_insights.as_payload(insights, actions), "generated_at": generated_at}

    def saved_or(otherwise: str) -> dict[str, Any]:
        return answer(saved["payload"], saved["updated_at"], otherwise) if saved else {"status": otherwise}

    if ai is None:
        return saved_or("unavailable")

    digest = ai_insights.facts_hash(facts, ai.model, lang)
    if saved and saved["facts_hash"] == digest:
        return saved_or("unavailable")  # same numbers as before: no new AI request

    if not repo.claim("insights", settings.ai_insights_daily_limit):
        return saved_or("limit")

    def ask(prompt: str) -> Any:
        return ai.complete_json(system=ai_insights.system_prompt(lang), user=prompt, schema_name="dashboard_insights", schema=ai_insights.OUTPUT_SCHEMA)

    try:
        raw = ask(ai_insights.user_prompt(facts))
    except AIError:
        return saved_or("unavailable")
    check = ai_insights.Checker(facts)
    insights, actions = ai_insights.validate(raw, facts, check, lang=lang)
    # Counts and reasons only. What the AI wrote is never logged.
    logger.info("AI insights: kept %d, dropped %s", len(insights), check.reason_counts() or "none")

    if len(insights) < ai_insights.MIN_GOOD_INSIGHTS and check.rejected:
        # One more try, telling the AI what was wrong with its own sentences. Part of the same daily allowance.
        try:
            raw2 = ask(ai_insights.retry_prompt(facts, check.rejected))
            check2 = ai_insights.Checker(facts)
            insights2, actions2 = ai_insights.validate(raw2, facts, check2, lang=lang)
            logger.info("AI insights retry: kept %d, dropped %s", len(insights2), check2.reason_counts() or "none")
            if len(insights2) > len(insights):
                insights, actions = insights2, actions2 or actions
        except AIError:
            pass
    payload = ai_insights.as_payload(insights, actions)
    try:
        # Saved even when nothing passed, so the same numbers are not sent to the AI again today.
        repo.save(month_start, digest, payload, ai.model)
    except HTTPException:
        logger.warning("AI insights could not be saved")
    if not insights:
        return {"status": "unavailable"}
    return {"status": "ready", **payload, "generated_at": None}
