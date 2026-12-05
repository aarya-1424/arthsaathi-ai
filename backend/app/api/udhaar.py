"""Udhaar: the person's own notebook of things bought on credit from local shops."""
from dataclasses import asdict
from datetime import date
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.i18n import Lang, get_lang
from app.money.calc import month_bounds
from app.schemas.money import today_in_india
from app.schemas.udhaar import MAX_SHOPS, LimitIn, PaymentIn, PurchaseIn, ShopIn
from app.udhaar.calc import LimitStatus, ShopTotal, alert_after_change, limit_status, shop_totals, taken_in_month, total_owed
from app.udhaar.repo import UdhaarRepo, get_udhaar_repo

router = APIRouter(tags=["udhaar"])

Repo = Annotated[UdhaarRepo, Depends(get_udhaar_repo)]
Today = Annotated[date, Depends(today_in_india)]
Language = Annotated[Lang, Depends(get_lang)]


def _no_shop() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "We couldn't find that shop. It may have been deleted.")


def _no_line() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "We couldn't find that line. It may have been deleted.")


def _shop_out(shop: dict[str, Any], total: ShopTotal | None) -> dict[str, Any]:
    return {"id": shop["id"], "name": shop["name"], **asdict(total or ShopTotal())}


def _line_out(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"], "kind": row["kind"], "amount": row["amount"], "item": row.get("item"),
        "occurred_on": row["occurred_on"], "created_at": row["created_at"], "edited_at": row.get("edited_at"),
        "in_money": row.get("transaction_id") is not None,  # this payment is also an expense in My Money
    }


def _limit_out(s: LimitStatus | None) -> dict[str, Any] | None:
    return asdict(s) if s else None


def _month_limit(repo: UdhaarRepo, today: date, limit: int | None = None, lang: Lang = "en") -> LimitStatus | None:
    """This month's credit against the person's limit, read fresh from the database."""
    limit = limit if limit is not None else repo.limit()
    if not limit:
        return None
    month = today.strftime("%Y-%m")
    start, end = month_bounds(month)
    taken = sum(r["amount"] for r in repo.purchases_between(start, end))
    return limit_status(limit, taken, month, lang)


# ---------- overview ----------

@router.get("/udhaar")
def overview(repo: Repo, today: Today, lang: Language) -> dict[str, Any]:
    """Every shop with what is owed, the total, and this month's credit against the person's own limit."""
    month = today.strftime("%Y-%m")
    lines = repo.all_lines()
    totals = shop_totals((r["shop_id"], r["kind"], r["amount"], r["occurred_on"]) for r in lines)
    taken = taken_in_month(((r["kind"], r["amount"], r["occurred_on"]) for r in lines), month)
    return {
        "month": month,
        "total_owed": total_owed(totals.values()),
        "taken_this_month": taken,
        "limit": _limit_out(limit_status(repo.limit(), taken, month, lang)),
        "shops": [_shop_out(s, totals.get(s["id"])) for s in repo.shops()],
    }


@router.put("/udhaar/limit")
def set_limit(body: LimitIn, repo: Repo, today: Today, lang: Language) -> dict[str, Any]:
    repo.set_limit(body.monthly_limit)
    return {"limit": _limit_out(_month_limit(repo, today, body.monthly_limit, lang) if body.monthly_limit else None)}


# ---------- shops ----------

@router.post("/udhaar/shops", status_code=status.HTTP_201_CREATED)
def add_shop(body: ShopIn, repo: Repo) -> dict[str, Any]:
    if len(repo.shops()) >= MAX_SHOPS:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "You can keep up to 20 shops. Delete one you no longer use to add another.")
    return _shop_out(repo.create_shop(body.name), None)


@router.get("/udhaar/shops/{shop_id}")
def shop_detail(shop_id: UUID, repo: Repo) -> dict[str, Any]:
    """One shop's notebook: every line, newest first, with the running totals."""
    shop = repo.shop(str(shop_id))
    if shop is None:  # not found, or it belongs to someone else (the database hides it)
        raise _no_shop()
    rows = repo.shop_lines(str(shop_id))
    totals = shop_totals((str(shop_id), r["kind"], r["amount"], r["occurred_on"]) for r in rows)
    return {"shop": _shop_out(shop, totals.get(str(shop_id))), "entries": [_line_out(r) for r in rows]}


@router.put("/udhaar/shops/{shop_id}")
def rename_shop(shop_id: UUID, body: ShopIn, repo: Repo) -> dict[str, Any]:
    shop = repo.rename_shop(str(shop_id), body.name)
    if shop is None:
        raise _no_shop()
    return {"id": shop["id"], "name": shop["name"]}


@router.delete("/udhaar/shops/{shop_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_shop(shop_id: UUID, repo: Repo) -> Response:
    """Deletes the shop and every line in its notebook. Expenses already added to My Money stay there."""
    if not repo.delete_shop(str(shop_id)):
        raise _no_shop()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------- lines ----------

@router.post("/udhaar/shops/{shop_id}/purchases", status_code=status.HTTP_201_CREATED)
def add_purchase(shop_id: UUID, body: PurchaseIn, repo: Repo, today: Today, lang: Language) -> dict[str, Any]:
    """Adds something bought on credit. The answer includes an alert when this purchase brings the
    person close to, up to, or further past their monthly limit."""
    if repo.shop(str(shop_id)) is None:
        raise _no_shop()
    before = _month_limit(repo, today, lang=lang)
    row = repo.add_purchase(str(shop_id), body.model_dump(mode="json"))
    after = _month_limit(repo, today, before.limit, lang) if before else None
    return {"entry": _line_out(row), "limit": _limit_out(after), "alert": alert_after_change(before, after)}


@router.put("/udhaar/purchases/{entry_id}")
def change_purchase(entry_id: UUID, body: PurchaseIn, repo: Repo, today: Today, lang: Language) -> dict[str, Any]:
    """Corrects a purchase. The database stamps the line as edited, with the time."""
    before = _month_limit(repo, today, lang=lang)
    row = repo.change_purchase(str(entry_id), body.model_dump(mode="json"))
    if row is None:
        raise _no_line()
    after = _month_limit(repo, today, before.limit, lang) if before else None
    return {"entry": _line_out(row), "limit": _limit_out(after), "alert": alert_after_change(before, after)}


@router.post("/udhaar/shops/{shop_id}/payments", status_code=status.HTTP_201_CREATED)
def add_payment(shop_id: UUID, body: PaymentIn, repo: Repo) -> dict[str, Any]:
    """Records money paid to the shop. Unless turned off, the same amount is added to My Money as an expense."""
    if repo.shop(str(shop_id)) is None:
        raise _no_shop()
    entry_id = repo.pay(str(shop_id), body.amount, body.occurred_on, body.category if body.add_to_money else None)
    if entry_id is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "We could not save that payment. Please try again in a moment.")
    return {"id": entry_id, "added_to_money": body.add_to_money}


@router.delete("/udhaar/entries/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_line(entry_id: UUID, repo: Repo) -> Response:
    if not repo.delete_line(str(entry_id)):
        raise _no_line()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
