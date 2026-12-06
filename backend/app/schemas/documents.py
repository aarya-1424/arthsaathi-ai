"""What a valid "read this document" request looks like."""
import re
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.documents.reader import DocumentKind
from app.schemas.money import EntryIn

MAX_IMAGES = 3  # the AI service reads at most 3 pictures at a time
MAX_IMAGE_CHARS = 1_400_000  # about 1 MB per picture (the website makes photos smaller before sending)
MAX_TEXT_CHARS = 400_000  # a very long PDF; only the first part is read
MAX_BULK = 100  # entries saved in one go

_IMAGE = re.compile(r"^data:image/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$")


class DocumentIn(BaseModel):
    """A document to read: either its text (from a PDF, taken out on the person's own device) or photos of it."""

    model_config = ConfigDict(extra="forbid")

    kind: DocumentKind
    text: Annotated[str, Field(max_length=MAX_TEXT_CHARS)] | None = None
    images: Annotated[list[Annotated[str, Field(max_length=MAX_IMAGE_CHARS)]], Field(max_length=MAX_IMAGES)] | None = None

    @model_validator(mode="after")
    def one_of_the_two(self) -> "DocumentIn":
        if bool(self.text and self.text.strip()) == bool(self.images):
            raise ValueError("document: send the text or the photos of one document.")
        if self.images and not all(_IMAGE.match(i) for i in self.images):
            raise ValueError("images: only JPG, PNG or WebP photos can be read.")
        return self


class BulkIn(BaseModel):
    """Several entries saved together, after the person checked them."""

    model_config = ConfigDict(extra="forbid")

    entries: Annotated[list[EntryIn], Field(min_length=1, max_length=MAX_BULK)]
