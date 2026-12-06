"""Reading a bill, a bank/UPI statement or a salary slip into My Money entries.

POST /documents/read only READS: it returns the entries it found and saves nothing.
The person checks the list on the website and saves it with POST /transactions/bulk.
The document is never stored (no file, no text) and what it says is never logged.
"""
import logging
from datetime import date
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, status

from app.ai.client import AIClient, AIError, get_ai_client
from app.ai.repo import AIRepo, get_ai_repo
from app.config import Settings, get_settings
from app.documents import reader
from app.money.repo import SUMMARY_LIMIT, MoneyRepo, get_money_repo
from app.schemas.documents import BulkIn, DocumentIn
from app.schemas.money import today_in_india

logger = logging.getLogger("arthsaathi.documents")

router = APIRouter(tags=["documents"])

Money = Annotated[MoneyRepo, Depends(get_money_repo)]


def _could_not_read() -> HTTPException:
    return HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "We couldn't read this document just now. Please try again, or add the entry by typing.")


@router.post("/documents/read")
def read_document(
    body: DocumentIn,
    money: Money,
    repo: Annotated[AIRepo, Depends(get_ai_repo)],
    ai: Annotated[AIClient | None, Depends(get_ai_client)],
    settings: Annotated[Settings, Depends(get_settings)],
    today: Annotated[date, Depends(today_in_india)],
) -> dict[str, Any]:
    if ai is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Reading documents is not available right now. Please add the entry by typing.")
    nothing_to_read = HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "We couldn't find any text in this document. Please try a clearer photo.")
    # Private numbers are hidden before anything else happens with the text.
    text = reader.redact(body.text or "")
    if not body.images and len(text) < reader.MIN_TEXT:
        raise nothing_to_read  # nothing was sent to the AI, so it does not count towards today's limit
    if not repo.claim("documents", settings.ai_documents_daily_limit):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "You've reached today's limit for reading documents. Please try again tomorrow.")

    try:
        if body.images:
            text = reader.redact(ai.read_images(images=body.images, instruction=reader.COPY_OUT_PROMPT))
            if len(text) < reader.MIN_TEXT:  # includes the AI's answer "NONE"
                raise nothing_to_read
        truncated = len(text) > reader.MAX_TEXT
        text = text[:reader.MAX_TEXT]
        raw = ai.complete_json(
            system=reader.SYSTEM_PROMPT, user=reader.user_prompt(body.kind, text, today),
            schema_name="document_entries", schema=reader.OUTPUT_SCHEMA, max_tokens=reader.ANSWER_TOKENS,
        )
    except AIError:
        raise _could_not_read() from None

    entries, dropped = reader.clean(raw, text, body.kind, today)
    # Counts only. What the document says is never logged.
    logger.info("Document read: kind %s, kept %d, dropped %d, cut short %s", body.kind, len(entries), dropped, truncated)
    if entries:
        days = [date.fromisoformat(e["occurred_on"]) for e in entries]
        start, stop = min(days), date.fromordinal(max(days).toordinal() + 1)
        reader.mark_duplicates(entries, money.list_entries(start, stop, columns="kind,amount,occurred_on", limit=SUMMARY_LIMIT))
    return {"kind": body.kind, "entries": entries, "dropped": dropped, "truncated": truncated}


@router.post("/transactions/bulk", status_code=status.HTTP_201_CREATED)
def add_entries(body: BulkIn, money: Money) -> dict[str, int]:
    """Saves the entries the person ticked, all together: either all are saved or none."""
    rows = money.create_many([e.model_dump(mode="json") for e in body.entries])
    return {"added": len(rows)}
