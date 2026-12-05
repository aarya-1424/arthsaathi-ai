"""Things ArthSaathi can notice about a person from their own entries and repeating entries.

Plain rules in our own code, no AI. A noticed thing is only a suggestion: it is remembered
only after the person says "Yes, remember", and they can delete it any time.
Each one has a key, so a thing the person said yes or no to is never suggested again.
"""
from dataclasses import dataclass
from statistics import median
from typing import Any, Iterable

from app.dashboard.insights import label
from app.i18n import Lang, tr

MONTHS_LOOKED_AT = 3  # this month and the 2 before it
MIN_MONTHS = 2  # "every month" needs at least 2 of those months
TOP_SHARE_PERCENT = 30  # "most of your spending" needs at least 30% of all spending
SALARY_DAY_SPREAD = 3  # salary days within 3 days of each other count as "the same day"

# Spending that comes back month after month: (category, key, text)
EVERY_MONTH = (
    ("rent", "pays_rent", "You pay rent every month."),
    ("emi", "pays_emi", "You pay a loan EMI every month."),
    ("family", "sends_family", "You send money to your family most months."),
)
NOT_TOP = {"rent", "emi", "family", "other"}  # already covered above, or says nothing useful


@dataclass
class Notice:
    key: str
    text: str  # in the person's language


def _month(row: dict[str, Any]) -> str:
    return str(row["occurred_on"])[:7]


def _day(row: dict[str, Any]) -> int:
    return int(str(row["occurred_on"])[8:10])


def _salary(entries: list[dict[str, Any]], rules: list[dict[str, Any]], lang: Lang) -> Notice | None:
    rule = next((r for r in rules if r["kind"] == "income" and r["category"] == "salary"), None)
    if rule:
        day = rule["day_of_month"]
        return Notice(f"salary_day:{day}", tr("Your salary comes on day {day} of every month.", lang, day=day))
    first_day: dict[str, int] = {}  # month -> the first day salary came that month
    for e in entries:
        if e["kind"] == "income" and e["category"] == "salary":
            m = _month(e)
            first_day[m] = min(first_day.get(m, 31), _day(e))
    days = sorted(first_day.values())
    if len(days) < MIN_MONTHS or days[-1] - days[0] > SALARY_DAY_SPREAD:
        return None
    day = round(median(days))
    return Notice(f"salary_day:{day}", tr("Your salary usually comes around day {day} of the month.", lang, day=day))


def _top_spending(entries: list[dict[str, Any]], lang: Lang) -> Notice | None:
    spent: dict[str, int] = {}
    months: set[str] = set()
    for e in entries:
        if e["kind"] == "expense":
            spent[e["category"]] = spent.get(e["category"], 0) + e["amount"]
            months.add(_month(e))
    total = sum(spent.values())
    if len(months) < MIN_MONTHS or total <= 0:
        return None
    category, amount = max(spent.items(), key=lambda kv: (kv[1], kv[0]))
    if category in NOT_TOP or amount * 100 < TOP_SHARE_PERCENT * total:
        return None
    name = label(category, lang)
    return Notice(f"top_spend:{category}", tr("Most of your spending usually goes on {category}.", lang,
                                                  category=name if lang == "hi" else name.lower()))


def notice(entries: Iterable[dict[str, Any]], rules: Iterable[dict[str, Any]], lang: Lang = "en") -> list[Notice]:
    """What we can tell from the last few months of entries (kind, amount, category, occurred_on)
    and the active repeating entries (kind, category, day_of_month)."""
    entries = list(entries)
    rules = [r for r in rules if r.get("active", True)]
    found: list[Notice] = []

    salary = _salary(entries, rules, lang)
    if salary:
        found.append(salary)

    for category, key, text in EVERY_MONTH:
        months = {_month(e) for e in entries if e["kind"] == "expense" and e["category"] == category}
        has_rule = any(r["kind"] == "expense" and r["category"] == category for r in rules)
        if len(months) >= MIN_MONTHS or has_rule:
            found.append(Notice(key, tr(text, lang)))

    top = _top_spending(entries, lang)
    if top:
        found.append(top)
    return found
