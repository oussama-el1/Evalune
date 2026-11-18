from pydantic import BaseModel, Field, field_validator

class ScoreShortRequest(BaseModel):
    question: str = Field(min_length=1, max_length=5_000)
    reference_answer: str = Field(min_length=1, max_length=10_000)
    student_answer: str = Field(max_length=10_000)
    grading_notes: str | None = Field(default=None, max_length=5_000)
    max_score: float = Field(gt=0, le=100)

    @field_validator("question", "reference_answer")
    @classmethod
    def required_text_must_not_be_blank(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Field must not be blank.")

        return value

    @field_validator("student_answer")
    @classmethod
    def trim_student_answer(cls, value: str) -> str:
        return value.strip()

    @field_validator("grading_notes")
    @classmethod
    def normalize_grading_notes(cls, value: str | None) -> str | None:
        if value is None:
            return None

        value = value.strip()
        return value or None


class ScoreShortResponse(BaseModel):
    suggested_score: float = Field(ge=0)
    confidence: float = Field(ge=0, le=1)
    reason: str = Field(min_length=1, max_length=500)