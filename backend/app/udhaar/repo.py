"""Database reads and writes for Udhaar. Everything goes through the person's own login."""
from datetime import date
from typing import Annotated, Any

from fastapi import Depends

from app.auth import CurrentUser, get_current_user
from app.db import Database, get_db

SHOP_COLUMNS = "id,name,created_at"
ENTRY_COLUMNS = "id,kind,amount,item,occurred_on,created_at,edited_at,transaction_id"
SHOP_ENTRY_LIMIT = 2000


class UdhaarRepo:
    def __init__(self, db: Database, user_id: str):
        self.db = db
        self.user_id = user_id

    # --- shops ---

    def shops(self) -> list[dict[str, Any]]:
        return self.db.select("udhaar_shops", SHOP_COLUMNS, [], order="created_at.asc", limit=100)

    def shop(self, shop_id: str) -> dict[str, Any] | None:
        return self.db.select_one("udhaar_shops", SHOP_COLUMNS, id=shop_id)

    def create_shop(self, name: str) -> dict[str, Any]:
        return self.db.insert("udhaar_shops", {"name": name}, SHOP_COLUMNS)

    def rename_shop(self, shop_id: str, name: str) -> dict[str, Any] | None:
        rows = self.db.update_returning("udhaar_shops", {"name": name}, SHOP_COLUMNS, id=shop_id)
        return rows[0] if rows else None

    def delete_shop(self, shop_id: str) -> bool:
        return self.db.delete("udhaar_shops", id=shop_id) > 0

    # --- lines ---

    def all_lines(self) -> list[dict[str, Any]]:
        """Every line of the person, just the parts needed for totals."""
        return self.db.select_all("udhaar_entries", "shop_id,kind,amount,occurred_on", order="occurred_on.asc")

    def shop_lines(self, shop_id: str) -> list[dict[str, Any]]:
        return self.db.select("udhaar_entries", ENTRY_COLUMNS, [("shop_id", f"eq.{shop_id}")],
                              order="occurred_on.desc,created_at.desc", limit=SHOP_ENTRY_LIMIT)

    def purchases_between(self, start: date, end: date) -> list[dict[str, Any]]:
        filters = [("kind", "eq.purchase"), ("and", f"(occurred_on.gte.{start.isoformat()},occurred_on.lt.{end.isoformat()})")]
        return self.db.select("udhaar_entries", "id,amount", filters, limit=10000)

    def add_purchase(self, shop_id: str, row: dict[str, Any]) -> dict[str, Any]:
        return self.db.insert("udhaar_entries", {**row, "shop_id": shop_id, "kind": "purchase"}, ENTRY_COLUMNS)

    def change_purchase(self, entry_id: str, row: dict[str, Any]) -> dict[str, Any] | None:
        rows = self.db.update_returning("udhaar_entries", row, ENTRY_COLUMNS, id=entry_id, kind="purchase")
        return rows[0] if rows else None

    def pay(self, shop_id: str, amount: int, on: date, category: str | None) -> str | None:
        """Records a payment and, when a category is given, the matching expense in My Money, in one step."""
        result = self.db.rpc("udhaar_pay", {"p_shop": shop_id, "p_amount": amount, "p_on": on.isoformat(), "p_category": category})
        return result[0] if result and isinstance(result[0], str) else None

    def delete_line(self, entry_id: str) -> bool:
        """Removes a line. A payment that was added to My Money takes that expense with it."""
        result = self.db.rpc("udhaar_delete_entry", {"p_entry": entry_id})
        return bool(result) and result[0] is True

    # --- the monthly limit ---

    def limit(self) -> int | None:
        row = self.db.select_one("profiles", "udhaar_monthly_limit", id=self.user_id) or {}
        return row.get("udhaar_monthly_limit")

    def set_limit(self, value: int | None) -> None:
        self.db.update("profiles", {"udhaar_monthly_limit": value}, id=self.user_id)


def get_udhaar_repo(
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Database, Depends(get_db)],
) -> UdhaarRepo:
    return UdhaarRepo(db, user.id)
