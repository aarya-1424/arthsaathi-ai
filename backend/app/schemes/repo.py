"""Database reads and writes for the optional scheme answers. Everything goes through the person's own login."""
from typing import Annotated, Any

from fastapi import Depends

from app.auth import CurrentUser, get_current_user
from app.db import Database, get_db
from app.schemas.schemes import ANSWER_COLUMNS


class SchemeRepo:
    def __init__(self, db: Database, user_id: str):
        self.db = db
        self.user_id = user_id

    def get(self) -> dict[str, Any] | None:
        return self.db.select_one("scheme_answers", ANSWER_COLUMNS, user_id=self.user_id)

    def save(self, answers: dict[str, Any]) -> dict[str, Any]:
        row = {"user_id": self.user_id, **answers}
        return self.db.upsert("scheme_answers", row, on_conflict="user_id", columns=ANSWER_COLUMNS)

    def clear(self) -> None:
        self.db.delete_where("scheme_answers", user_id=self.user_id)


def get_scheme_repo(
    db: Annotated[Database, Depends(get_db)],
    user: Annotated[CurrentUser, Depends(get_current_user)],
) -> SchemeRepo:
    return SchemeRepo(db, user.id)
