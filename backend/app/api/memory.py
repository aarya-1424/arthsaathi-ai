"""What ArthSaathi remembers about the person, so AI insights fit their life.

The person can see, add, change and delete everything here. Things ArthSaathi noticed in their
entries are only suggestions until the person says "Yes, remember".
Remembered things are used only to write AI insights, and only while AI insights are turned on.
"""
from datetime import date
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.i18n import Lang, get_lang
from app.memory.notice import MONTHS_LOOKED_AT, Notice, notice
from app.memory.repo import MemoryRepo, get_memory_repo
from app.money.calc import month_bounds, month_list
from app.money.repo import SUMMARY_LIMIT, MoneyRepo, get_money_repo
from app.recurring.repo import RecurringRepo, get_recurring_repo
from app.schemas.memory import MAX_NOTES, MemoryIn, NoticeAnswer
from app.schemas.money import today_in_india

router = APIRouter(tags=["memory"])

Repo = Annotated[MemoryRepo, Depends(get_memory_repo)]
Money = Annotated[MoneyRepo, Depends(get_money_repo)]
Recurring = Annotated[RecurringRepo, Depends(get_recurring_repo)]
Today = Annotated[date, Depends(today_in_india)]
Language = Annotated[Lang, Depends(get_lang)]


def _not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "We couldn't find that. It may have been deleted.")


def _out(row: dict[str, Any]) -> dict[str, Any]:
    return {k: row[k] for k in ("id", "source", "text", "created_at")}


def current_notices(money: MoneyRepo, recurring: RecurringRepo, today: date, lang: Lang) -> list[Notice]:
    """What we can notice right now from the last few months of entries and the repeating entries."""
    months = month_list(today.strftime("%Y-%m"), MONTHS_LOOKED_AT)
    start, stop = month_bounds(months[0])[0], month_bounds(months[-1])[1]
    entries = money.list_entries(start, stop, columns="kind,amount,category,occurred_on", limit=SUMMARY_LIMIT)
    return notice(entries, recurring.rules(), lang)


@router.get("/memory")
def get_memory(repo: Repo, money: Money, recurring: Recurring, today: Today, lang: Language) -> dict[str, Any]:
    rows = repo.all()
    answered = {r["notice_key"] for r in rows if r["notice_key"]}
    suggestions = [n for n in current_notices(money, recurring, today, lang) if n.key not in answered]
    return {
        "memories": [_out(r) for r in rows if not r["forgotten"]],
        "suggestions": [{"key": n.key, "text": n.text} for n in suggestions],
        "limit": MAX_NOTES,
    }


@router.post("/memory", status_code=status.HTTP_201_CREATED)
def add_memory(body: MemoryIn, repo: Repo) -> dict[str, Any]:
    notes = [r for r in repo.all() if r["source"] == "you"]
    if len(notes) >= MAX_NOTES:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "You can keep up to 30 notes. Delete one to add another.")
    return _out(repo.add({"source": "you", "text": body.text}))


@router.put("/memory/{memory_id}")
def change_memory(memory_id: UUID, body: MemoryIn, repo: Repo) -> dict[str, Any]:
    current = repo.one(str(memory_id))
    if current is None or current["forgotten"]:
        raise _not_found()
    row = repo.change(str(memory_id), {"text": body.text})
    if row is None:
        raise _not_found()
    return _out(row)


@router.delete("/memory/{memory_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_memory(memory_id: UUID, repo: Repo) -> Response:
    """A note is deleted. A noticed thing is forgotten: its text is deleted, and it is not suggested again."""
    current = repo.one(str(memory_id))
    if current is None or current["forgotten"]:
        raise _not_found()
    if current["source"] == "you":
        if not repo.delete(str(memory_id)):
            raise _not_found()
    elif repo.change(str(memory_id), {"text": None, "forgotten": True}) is None:
        raise _not_found()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/memory", status_code=status.HTTP_204_NO_CONTENT)
def forget_everything(repo: Repo) -> Response:
    repo.forget_everything()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/memory/suggestions")
def answer_suggestion(body: NoticeAnswer, repo: Repo, money: Money, recurring: Recurring, today: Today, lang: Language) -> dict[str, Any]:
    """Yes or no to something ArthSaathi noticed. Only things we can notice right now can be answered,
    and the remembered text is always our own wording, never something sent by the website."""
    found = next((n for n in current_notices(money, recurring, today, lang) if n.key == body.key), None)
    if found is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "That suggestion is no longer available.")
    row = repo.answer_notice(found.key, found.text if body.keep else None)
    return {"memory": _out(row) if body.keep else None}
