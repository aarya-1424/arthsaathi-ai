"""Repeating entries: salary, rent, EMIs and bills that come every month.

A rule adds a normal My Money entry each month on its day. The adding is done by the
database (apply_recurring), which is safe to call any number of times: nothing is added twice.
The website calls POST /recurring/apply when it opens, so entries appear without anyone typing them.
"""
from datetime import date
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.recurring.calc import next_date_after_change
from app.recurring.repo import RecurringRepo, get_recurring_repo
from app.schemas.money import EntryOut, today_in_india
from app.schemas.recurring import MAX_RULES, RecurringChange, RecurringIn

router = APIRouter(tags=["recurring"])

Repo = Annotated[RecurringRepo, Depends(get_recurring_repo)]
Today = Annotated[date, Depends(today_in_india)]


def _not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "We couldn't find that repeating entry. It may have been deleted.")


def _rule_out(row: dict[str, Any]) -> dict[str, Any]:
    return {k: row[k] for k in ("id", "kind", "amount", "category", "description", "day_of_month", "next_on", "active")}


def _added(repo: RecurringRepo) -> list[dict[str, Any]]:
    rows = repo.apply()
    return [EntryOut.model_validate(r).model_dump(mode="json") for r in rows]


@router.get("/recurring")
def list_rules(repo: Repo) -> dict[str, Any]:
    rules = sorted(repo.rules(), key=lambda r: (not r["active"], r["next_on"]))
    return {"rules": [_rule_out(r) for r in rules]}


@router.post("/recurring", status_code=status.HTTP_201_CREATED)
def add_rule(body: RecurringIn, repo: Repo) -> dict[str, Any]:
    if len(repo.rules()) >= MAX_RULES:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "You can have up to 50 repeating entries.")
    row = body.model_dump(mode="json", exclude={"start_on"})
    rule = repo.create({**row, "day_of_month": body.start_on.day, "next_on": body.start_on.isoformat()})
    added = _added(repo)  # if the first date is today or earlier, its entry is added straight away
    return {"rule": _rule_out(repo.rule(rule["id"]) or rule), "added": added}


@router.put("/recurring/{rule_id}")
def change_rule(rule_id: UUID, body: RecurringChange, repo: Repo, today: Today) -> dict[str, Any]:
    """Changes what future entries will look like. Entries already added stay as they are."""
    current = repo.rule(str(rule_id))
    if current is None:
        raise _not_found()
    next_on = next_date_after_change(
        next_on=date.fromisoformat(str(current["next_on"])), old_day=current["day_of_month"], new_day=body.day_of_month,
        was_active=current["active"], now_active=body.active, today=today,
    )
    rule = repo.change(str(rule_id), {**body.model_dump(mode="json"), "next_on": next_on.isoformat()})
    if rule is None:
        raise _not_found()
    added = _added(repo)
    return {"rule": _rule_out(repo.rule(str(rule_id)) or rule), "added": added}


@router.delete("/recurring/{rule_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_rule(rule_id: UUID, repo: Repo) -> Response:
    """Stops the rule. Entries it already added stay in My Money."""
    if not repo.delete(str(rule_id)):
        raise _not_found()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/recurring/apply")
def apply_rules(repo: Repo) -> dict[str, Any]:
    """Adds every repeating entry that is due up to today. Returns what was added (usually nothing)."""
    return {"added": _added(repo)}
