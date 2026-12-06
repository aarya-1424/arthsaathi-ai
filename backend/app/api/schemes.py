"""Optional answers that help match government schemes to the person.

The schemes list and the matching run in the app itself (plain rules, no AI). The server only keeps
these few answers, so better matches show every time. Every answer can be skipped, changed or cleared.
"""
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Response, status

from app.schemas.schemes import SchemeAnswers
from app.schemes.repo import SchemeRepo, get_scheme_repo

router = APIRouter(tags=["schemes"])

Repo = Annotated[SchemeRepo, Depends(get_scheme_repo)]
EMPTY: dict[str, Any] = {**SchemeAnswers().model_dump(), "updated_at": None}


@router.get("/schemes/answers")
def get_answers(repo: Repo) -> dict[str, Any]:
    return repo.get() or EMPTY


@router.put("/schemes/answers")
def save_answers(body: SchemeAnswers, repo: Repo) -> dict[str, Any]:
    return repo.save(body.model_dump())


@router.delete("/schemes/answers", status_code=status.HTTP_204_NO_CONTENT)
def clear_answers(repo: Repo) -> Response:
    repo.clear()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
