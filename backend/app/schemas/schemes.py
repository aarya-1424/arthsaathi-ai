"""The optional answers used to match government schemes. Every field may be left empty."""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Gender = Literal["female", "male", "other"]
Area = Literal["rural", "urban"]
Work = Literal["farmer_with_land", "street_vendor", "artisan", "unorganised_worker", "small_business"]

ANSWER_COLUMNS = "gender,income_tax_payer,area,work,pf_or_esic,updated_at"


class SchemeAnswers(BaseModel):
    model_config = ConfigDict(extra="forbid")

    gender: Gender | None = None
    income_tax_payer: bool | None = Field(default=None, strict=True)
    area: Area | None = None
    work: list[Work] = Field(default_factory=list, max_length=5)
    pf_or_esic: bool | None = Field(default=None, strict=True)

    @field_validator("work")
    @classmethod
    def unique_work(cls, v: list[str]) -> list[str]:
        return list(dict.fromkeys(v))
