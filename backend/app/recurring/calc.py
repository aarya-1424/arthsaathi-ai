"""Date rules for repeating entries. Plain, tested code.

A repeating entry has a day of the month (1-31). In a month that is shorter,
the last day of that month is used (31 -> 28 Feb, 30 Apr).
The database uses the same rule (public.recurring_date) when it adds entries.
"""
import calendar
from datetime import date


def date_in_month(day: int, year: int, month: int) -> date:
    return date(year, month, min(day, calendar.monthrange(year, month)[1]))


def next_month_date(day: int, after: date) -> date:
    """The date in the month after `after`."""
    year, month = (after.year + 1, 1) if after.month == 12 else (after.year, after.month + 1)
    return date_in_month(day, year, month)


def first_on_or_after(day: int, today: date) -> date:
    """The first date with this day that is today or later."""
    this_month = date_in_month(day, today.year, today.month)
    return this_month if this_month >= today else next_month_date(day, this_month)


def next_date_after_change(*, next_on: date, old_day: int, new_day: int, was_active: bool,
                           now_active: bool, today: date) -> date:
    """Where the next entry falls after the person changes the day or pauses/resumes.

    - New day: same month as the pending one, on the new day. (That month's entry hasn't been added yet.)
    - Resumed after a pause: never fill in the months that were paused; start from today onwards.
    """
    result = date_in_month(new_day, next_on.year, next_on.month) if new_day != old_day else next_on
    if now_active and not was_active:
        result = max(result, first_on_or_after(new_day, today))
    return result
