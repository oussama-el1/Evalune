from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator


class SimilarityAnswer(BaseModel):
    answer_id: UUID
    text: str = Field(min_length=1, max_length=10_000)

    @field_validator("text")
    @classmethod
    def text_must_not_be_blank(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Answer text must not be blank.")

        return value


class SimilarityRequest(BaseModel):
    question_id: UUID
    answers: list[SimilarityAnswer] = Field(min_length=2, max_length=500)
    threshold: float = Field(default=0.8, ge=0, le=1)

    @model_validator(mode="after")
    def answer_ids_must_be_unique(self) -> "SimilarityRequest":
        answer_ids = [answer.answer_id for answer in self.answers]

        if len(answer_ids) != len(set(answer_ids)):
            raise ValueError("Answer IDs must be unique.")

        return self


class SimilarityPair(BaseModel):
    answer_a_id: UUID
    answer_b_id: UUID
    embedding_score: float = Field(ge=0, le=1)
    tfidf_score: float = Field(ge=0, le=1)
    score: float = Field(ge=0, le=1)


class SimilarityResponse(BaseModel):
    pairs: list[SimilarityPair]
