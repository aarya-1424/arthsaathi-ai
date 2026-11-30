"""Saved AI data for the signed-in user: their permission, their daily limit and their saved insights.

All of it goes through the user's own login, so the database's privacy rules apply here too.
"""
from datetime import date, datetime, timezone
from typing import Annotated, Any

from fastapi import Depends

from app.auth import CurrentUser, get_current_user
from app.db import Database, get_db


class AIRepo:
    def __init__(self, db: Database, user_id: str):
        self._db = db
        self._user_id = user_id

    def settings(self) -> dict[str, bool]:
        row = self._db.select_one("profiles", "ai_insights_enabled,ai_insights_decided_at", id=self._user_id) or {}
        return {"enabled": row.get("ai_insights_enabled") is True, "decided": row.get("ai_insights_decided_at") is not None}

    def set_enabled(self, enabled: bool) -> None:
        self._db.update(
            "profiles",
            {"ai_insights_enabled": enabled, "ai_insights_decided_at": datetime.now(timezone.utc).isoformat()},
            id=self._user_id,
        )
        if not enabled:
            # Turning AI off also removes the AI text we had saved for this person.
            self._db.delete_where("ai_insights", user_id=self._user_id)

    def claim(self, kind: str, limit: int) -> bool:
        """Counts one AI request for today. False when today's limit is used up.
        The count lives in the database and the user cannot lower it."""
        result = self._db.rpc("claim_ai_use", {"p_kind": kind, "p_limit": limit})
        return bool(result) and result[0] is True

    def saved(self, month_start: date) -> dict[str, Any] | None:
        rows = self._db.select("ai_insights", "facts_hash,payload,updated_at", [("month", f"eq.{month_start.isoformat()}")], limit=1)
        return rows[0] if rows else None

    def save(self, month_start: date, facts_hash: str, payload: dict[str, Any], model: str) -> None:
        self._db.upsert(
            "ai_insights",
            {"user_id": self._user_id, "month": month_start.isoformat(), "facts_hash": facts_hash, "payload": payload, "model": model[:80]},
            on_conflict="user_id,month",
            columns="updated_at",
        )


def get_ai_repo(
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Database, Depends(get_db)],
) -> AIRepo:
    return AIRepo(db, user.id)
