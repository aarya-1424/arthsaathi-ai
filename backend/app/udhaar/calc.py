"""Udhaar maths: what is owed to each shop, and how this month's credit compares with the person's own limit.

Plain, tested code. Whole rupees only.
"""
from dataclasses import dataclass
from typing import Iterable, Literal

from app.dashboard.insights import inr, month_name
from app.i18n import Lang, tr
from app.money.calc import percent

NEAR_LIMIT_PERCENT = 80  # "close to the limit" from 80% used (₹800 of a ₹1,000 limit)

Status = Literal["ok", "near", "reached", "over"]
_RANK = {"ok": 0, "near": 1, "reached": 2, "over": 3}


@dataclass
class ShopTotal:
    bought: int = 0  # everything taken on credit
    paid: int = 0  # everything paid back
    balance: int = 0  # bought minus paid; negative means paid in advance
    entry_count: int = 0
    last_on: str | None = None  # date of the latest line


def shop_totals(lines: Iterable[tuple[str, str, int, str]]) -> dict[str, ShopTotal]:
    """lines are (shop_id, kind, amount, occurred_on 'YYYY-MM-DD')."""
    totals: dict[str, ShopTotal] = {}
    for shop_id, kind, amount, occurred_on in lines:
        t = totals.setdefault(shop_id, ShopTotal())
        if kind == "purchase":
            t.bought += amount
        else:
            t.paid += amount
        t.balance = t.bought - t.paid
        t.entry_count += 1
        if t.last_on is None or occurred_on > t.last_on:
            t.last_on = occurred_on
    return totals


def total_owed(totals: Iterable[ShopTotal]) -> int:
    """What the person owes across all shops. Money paid in advance to one shop does not cancel a debt at another."""
    return sum(t.balance for t in totals if t.balance > 0)


def taken_in_month(lines: Iterable[tuple[str, int, str]], month: str) -> int:
    """Credit taken in a month: the purchases dated in that month. lines are (kind, amount, occurred_on)."""
    return sum(amount for kind, amount, occurred_on in lines if kind == "purchase" and occurred_on.startswith(month))


@dataclass
class LimitStatus:
    limit: int
    taken: int
    left: int  # 0 once the limit is reached
    over_by: int  # 0 until the limit is passed
    used_percent: float
    status: Status
    message: str


def limit_status(limit: int | None, taken: int, month: str, lang: Lang = "en") -> LimitStatus | None:
    """How this month's credit compares with the limit the person set. None when no limit is set."""
    if not limit or limit <= 0:
        return None
    if taken > limit:
        status: Status = "over"
    elif taken == limit:
        status = "reached"
    elif taken * 100 >= limit * NEAR_LIMIT_PERCENT:
        status = "near"
    else:
        status = "ok"
    left, over_by = max(0, limit - taken), max(0, taken - limit)
    english = {
        "ok": "{left} left of your {limit} udhaar limit for {month}.",
        "near": "You're close to your udhaar limit for {month}: only {left} left of {limit}.",
        "reached": "You've reached your {limit} udhaar limit for {month}.",
        "over": "You planned {limit} of udhaar for {month}. You're now at {taken}, which is {over} over.",
    }[status]
    message = tr(english, lang, left=inr(left), limit=inr(limit), month=month_name(month, lang), taken=inr(taken), over=inr(over_by))
    return LimitStatus(limit, taken, left, over_by, percent(taken, limit) or 0.0, status, message)


def alert_after_change(before: LimitStatus | None, after: LimitStatus | None) -> str | None:
    """The sentence to show right after adding or changing a purchase, or None when there is nothing new to say.

    It speaks up when the person moves closer to trouble (ok -> close -> reached -> over), and every
    time the amount over the limit grows. It stays quiet otherwise."""
    if after is None:
        return None
    before_rank = _RANK[before.status] if before else 0
    if _RANK[after.status] > before_rank:
        return after.message
    if after.status == "over" and (before is None or after.over_by > before.over_by):
        return after.message
    return None
