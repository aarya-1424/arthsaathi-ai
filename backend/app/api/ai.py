"""The person's own choice about AI. AI is off until they turn it on, and they can turn it off any time."""
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, StrictBool

from app.ai.client import AIClient, get_ai_client
from app.ai.repo import AIRepo, get_ai_repo

router = APIRouter(tags=["ai"])


class AISettingsIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    enabled: StrictBool


class AISettingsOut(BaseModel):
    enabled: bool  # the person said yes to AI-written insights
    decided: bool  # the person has answered the question at least once (so we don't keep asking)
    available: bool  # AI is set up on this server


@router.get("/ai/settings")
def get_ai_settings(
    repo: Annotated[AIRepo, Depends(get_ai_repo)],
    ai: Annotated[AIClient | None, Depends(get_ai_client)],
) -> AISettingsOut:
    return AISettingsOut(**repo.settings(), available=ai is not None)


@router.put("/ai/settings")
def save_ai_settings(
    body: AISettingsIn,
    repo: Annotated[AIRepo, Depends(get_ai_repo)],
    ai: Annotated[AIClient | None, Depends(get_ai_client)],
) -> AISettingsOut:
    repo.set_enabled(body.enabled)
    return AISettingsOut(enabled=body.enabled, decided=True, available=ai is not None)
