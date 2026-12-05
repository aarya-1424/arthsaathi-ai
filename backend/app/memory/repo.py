"""Database reads and writes for what ArthSaathi remembers. Everything goes through the person's own login."""
from typing import Annotated, Any

from fastapi import Depends

from app.db import Database, get_db

MEMORY_COLUMNS = "id,source,text,notice_key,forgotten,created_at"


class MemoryRepo:
    def __init__(self, db: Database):
        self.db = db

    def all(self) -> list[dict[str, Any]]:
        """Every row, including noticed things the person said no to (kept only so they are not suggested again)."""
        return self.db.select("memories", MEMORY_COLUMNS, [], order="created_at.asc", limit=500)

    def remembered(self) -> list[str]:
        """Just the texts that are remembered right now, oldest first."""
        return [r["text"] for r in self.all() if not r["forgotten"] and r["text"]]

    def one(self, memory_id: str) -> dict[str, Any] | None:
        return self.db.select_one("memories", MEMORY_COLUMNS, id=memory_id)

    def add(self, row: dict[str, Any]) -> dict[str, Any]:
        return self.db.insert("memories", row, MEMORY_COLUMNS)

    def answer_notice(self, key: str, text: str | None) -> dict[str, Any]:
        """Yes (with text) or no (text None) to a noticed thing. Saying it again just updates the answer."""
        row = {"source": "noticed", "notice_key": key, "text": text, "forgotten": text is None}
        return self.db.upsert("memories", row, on_conflict="user_id,notice_key", columns=MEMORY_COLUMNS)

    def change(self, memory_id: str, row: dict[str, Any]) -> dict[str, Any] | None:
        rows = self.db.update_returning("memories", row, MEMORY_COLUMNS, id=memory_id)
        return rows[0] if rows else None

    def delete(self, memory_id: str) -> bool:
        return self.db.delete("memories", id=memory_id) > 0

    def forget_everything(self) -> None:
        """Deletes every note the person wrote, and forgets every noticed thing (so none is suggested again)."""
        self.db.delete_where("memories", source="you")
        self.db.update("memories", {"text": None, "forgotten": True}, source="noticed")


def get_memory_repo(db: Annotated[Database, Depends(get_db)]) -> MemoryRepo:
    return MemoryRepo(db)
