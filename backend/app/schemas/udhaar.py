"""What valid udhaar (shop credit) input looks like."""
from datetime import date, timedelta
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StrictBool, field_validator

from app.schemas.money import EARLIEST, ExpenseCategory, today_in_india

MAX_UDHAAR = 10_000_000  # ₹1 crore per line
MAX_SHOPS = 20  # the error message in api/udhaar.py says 20; change both together

UdhaarAmount = Annotated[int, Field(strict=True, gt=0, le=MAX_UDHAAR)]


def _sensible_date(v: date) -> date:
    # "Tomorrow" is allowed so a late-night entry never fails because of time zones.
    if not (EARLIEST <= v <= today_in_india() + timedelta(days=1)):
        raise ValueError("The date can't be in the future.")
    return v


class ShopIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Annotated[str, Field(max_length=60)]

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, v: str) -> str:
        v = " ".join(v.split())
        if not v:
            raise ValueError("Please give the shop a name.")
        return v


class PurchaseIn(BaseModel):
    """Something bought on credit."""

    model_config = ConfigDict(extra="forbid")

    item: Annotated[str, Field(max_length=120)] | None = None
    amount: UdhaarAmount
    occurred_on: date

    @field_validator("item")
    @classmethod
    def tidy_item(cls, v: str | None) -> str | None:
        v = " ".join((v or "").split())
        return v or None

    _date = field_validator("occurred_on")(_sensible_date)


class PaymentIn(BaseModel):
    """Money paid back to the shop."""

    model_config = ConfigDict(extra="forbid")

    amount: UdhaarAmount
    occurred_on: date
    # Also record it as an expense in My Money, so it is never typed twice.
    add_to_money: StrictBool = True
    category: ExpenseCategory = "groceries"

    _date = field_validator("occurred_on")(_sensible_date)


class LimitIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # The most udhaar the person wants to take in one month. null removes the limit.
    monthly_limit: UdhaarAmount | None
