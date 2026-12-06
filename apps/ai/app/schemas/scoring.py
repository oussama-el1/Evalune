from pydantic import BaseModel, ConfigDict, Field, field_validator

# Same limit as a question's points in the API.
MAX_POINTS = 9999.99


class ScoreShortRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    question: str = Field(min_length=1, max_length=5000, strict=True)
    reference_answer: str = Field(min_length=1, max_length=10000, strict=True)
    student_answer: str = Field(max_length=10000, strict=True)
    grading_notes: str | None = Field(default=None, max_length=5000, strict=True)
    max_score: float = Field(gt=0, le=MAX_POINTS, strict=True)

    @field_validator("question", "reference_answer")
    @classmethod
    def required_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Field must not be blank.")
        return value.strip()

    @field_validator("student_answer")
    @classmethod
    def trim_answer(cls, value: str) -> str:
        return value.strip()

    @field_validator("grading_notes")
    @classmethod
    def trim_notes(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None


class ScoreShortResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    reason: str = Field(min_length=1, max_length=500)
    suggested_score: float = Field(ge=0, le=MAX_POINTS, strict=True)
    confidence: float = Field(ge=0, le=1, strict=True, description="Model self-assessment; not calibrated accuracy.")

    @field_validator("reason")
    @classmethod
    def nonblank_reason(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Reason must not be blank.")
        return value.strip()
