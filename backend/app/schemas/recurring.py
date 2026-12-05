"""What valid repeating entries look like."""
from datetime import date, timedelta
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StrictBool, field_validator, model_validator

from app.schemas.money import EXPENSE_CATEGORIES, INCOME_CATEGORIES, Amount, Kind, _clean, today_in_india

MAX_RULES = 50  # the error message in api/recurring.py says 50; change both together
Day = Annotated[int, Field(strict=True, ge=1, le=31)]


class _Rule(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: Kind
    amount: Amount
    category: str
    description: Annotated[str, Field(max_length=120)] | None = None

    @field_validator("description")
    @classmethod
    def tidy(cls, v: str | None) -> str | None:
        return _clean(v)

    @model_validator(mode="after")
    def category_fits(self):
        allowed = INCOME_CATEGORIES if self.kind == "income" else EXPENSE_CATEGORIES
        if self.category not in allowed:
            raise ValueError("category: please choose a category from the list.")
        return self


class RecurringIn(_Rule):
    """A new repeating entry. The first entry falls on start_on, then the same day every month."""

    start_on: date

    @field_validator("start_on")
    @classmethod
    def within_a_year(cls, v: date) -> date:
        today = today_in_india()
        if not (today - timedelta(days=366) <= v <= today + timedelta(days=366)):
            raise ValueError("The first date must be within a year from today.")
        return v


class RecurringChange(_Rule):
    day_of_month: Day
    active: StrictBool
