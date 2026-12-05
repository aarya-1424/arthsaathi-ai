"""What valid memory requests look like."""
import re
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StrictBool, field_validator

MAX_NOTES = 30  # the error message in api/memory.py says 30; change both together
MIN_TEXT = 3
MAX_TEXT = 150

# Control characters and the characters we never show to the AI (brackets, quotes, pipes) become spaces.
_UNSAFE = re.compile(r"[\x00-\x1f\x7f<>{}\[\]`\"\\|]")


def clean_note(text: str) -> str:
    return re.sub(r"\s+", " ", _UNSAFE.sub(" ", text)).strip()


class MemoryIn(BaseModel):
    """One note the person wants ArthSaathi to remember."""

    model_config = ConfigDict(extra="forbid")

    text: Annotated[str, Field(max_length=400)]

    @field_validator("text")
    @classmethod
    def tidy(cls, v: str) -> str:
        v = clean_note(v)
        if not (MIN_TEXT <= len(v) <= MAX_TEXT):
            raise ValueError("Please write between 3 and 150 characters.")
        return v


class NoticeAnswer(BaseModel):
    """Yes or no to something ArthSaathi noticed."""

    model_config = ConfigDict(extra="forbid")

    key: Annotated[str, Field(min_length=1, max_length=60)]
    keep: StrictBool
