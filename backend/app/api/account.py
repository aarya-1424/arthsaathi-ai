"""The person's own account: download everything we hold about them, or delete it all."""
import logging
from datetime import datetime, timezone
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, ConfigDict

from app.auth import CurrentUser, get_current_user
from app.db import Database, get_db
from app.schemas.profile import FinancialProfile

logger = logging.getLogger("arthsaathi.account")

router = APIRouter(tags=["account"])

FIN_COLUMNS = ",".join(FinancialProfile.model_fields)
ENTRY_COLUMNS = "kind,amount,occurred_on,category,description,notes,created_at"
BUDGET_COLUMNS = "month,category,amount"
GOAL_COLUMNS = "name,target_amount,saved_amount,target_date,monthly_contribution,priority,notes,created_at"


@router.get("/account/export")
def export_my_data(
    response: Response,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Database, Depends(get_db)],
) -> dict[str, Any]:
    """Everything stored for the signed-in person, in one file they can keep.
    Every read uses their own login, so the database only ever returns their own rows."""
    response.headers["Cache-Control"] = "no-store"
    profile = db.select_one("profiles", "display_name,created_at,ai_insights_enabled,udhaar_monthly_limit", id=user.id) or {}
    shops = db.select_all("udhaar_shops", "id,name,created_at", order="created_at.asc")
    shop_names = {s["id"]: s["name"] for s in shops}
    lines = db.select_all("udhaar_entries", "shop_id,kind,amount,item,occurred_on,created_at,edited_at", order="occurred_on.asc,created_at.asc")
    financial = db.select_one("financial_profiles", FIN_COLUMNS, user_id=user.id)
    return {
        "app": "ArthSaathi",
        "format_version": 1,
        "exported_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "note": "All amounts are in whole rupees. Dates are YYYY-MM-DD.",
        "account": {"email": user.email, "name": profile.get("display_name"), "created_at": profile.get("created_at")},
        "profile": financial,
        "entries": db.select_all("transactions", ENTRY_COLUMNS, order="occurred_on.asc,created_at.asc"),
        "budgets": db.select_all("budgets", BUDGET_COLUMNS, order="month.asc,category.asc"),
        "repeating_entries": db.select_all("recurring_entries", "kind,amount,category,description,day_of_month,next_on,active,created_at", order="created_at.asc"),
        "remembered": db.select_all("memories", "source,text,forgotten,created_at", order="created_at.asc"),
        "goals": db.select_all("goals", GOAL_COLUMNS, order="created_at.asc"),
        "scheme_answers": db.select_one("scheme_answers", "gender,income_tax_payer,area,work,pf_or_esic,updated_at", user_id=user.id),
        "udhaar": {
            "monthly_limit": profile.get("udhaar_monthly_limit"),
            "shops": [{"name": s["name"], "created_at": s["created_at"]} for s in shops],
            "lines": [{"shop": shop_names.get(r["shop_id"]), **{k: v for k, v in r.items() if k != "shop_id"}} for r in lines],
        },
        "ai": {
            "insights_turned_on": profile.get("ai_insights_enabled") is True,
            "saved_insights": db.select_all("ai_insights", "month,payload,updated_at", order="month.asc"),
            "daily_use": db.select_all("ai_usage", "day,kind,count", order="day.asc"),
        },
    }


class DeleteAccountIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # The person must type the word DELETE. This guards against a slip of the finger.
    confirm: Literal["DELETE"]


@router.post("/account/delete")
def delete_my_account(
    body: DeleteAccountIn,
    db: Annotated[Database, Depends(get_db)],
) -> dict[str, bool]:
    """Deletes the signed-in person's account and everything stored with it. This cannot be undone.

    The database itself refuses unless the login was made with the password in the last 10 minutes
    (see the delete_my_account function), so the website asks for the password just before calling this."""
    result = db.rpc("delete_my_account", {})
    outcome = result[0] if result else None
    if outcome == "password_needed":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Please enter your password again to delete your account.")
    if outcome != "deleted":
        logger.error("Account deletion gave an unexpected answer")
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "We could not delete your account just now. Please try again in a moment.")
    logger.info("An account was deleted")  # no id, no email
    return {"deleted": True}
