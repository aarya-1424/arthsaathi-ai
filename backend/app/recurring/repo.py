"""Database reads and writes for repeating entries. Everything goes through the person's own login."""
from typing import Annotated, Any

from fastapi import Depends

from app.db import Database, get_db

RULE_COLUMNS = "id,kind,amount,category,description,day_of_month,next_on,active,created_at"


class RecurringRepo:
    def __init__(self, db: Database):
        self.db = db

    def rules(self) -> list[dict[str, Any]]:
        return self.db.select("recurring_entries", RULE_COLUMNS, [], order="created_at.asc", limit=200)

    def rule(self, rule_id: str) -> dict[str, Any] | None:
        return self.db.select_one("recurring_entries", RULE_COLUMNS, id=rule_id)

    def create(self, row: dict[str, Any]) -> dict[str, Any]:
        return self.db.insert("recurring_entries", row, RULE_COLUMNS)

    def change(self, rule_id: str, row: dict[str, Any]) -> dict[str, Any] | None:
        rows = self.db.update_returning("recurring_entries", row, RULE_COLUMNS, id=rule_id)
        return rows[0] if rows else None

    def delete(self, rule_id: str) -> bool:
        return self.db.delete("recurring_entries", id=rule_id) > 0

    def apply(self) -> list[dict[str, Any]]:
        """Adds every entry that is due up to today and returns the new entries (none if nothing is due)."""
        return self.db.rpc("apply_recurring", {})


def get_recurring_repo(db: Annotated[Database, Depends(get_db)]) -> RecurringRepo:
    return RecurringRepo(db)
