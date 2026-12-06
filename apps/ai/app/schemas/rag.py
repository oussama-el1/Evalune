from pydantic import BaseModel, ConfigDict, Field, field_validator


class RagAskRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    question: str = Field(min_length=1, max_length=500)

    @field_validator("question")
    @classmethod
    def trim_question(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Question must not be blank.")
        return value.strip()


class KnowledgeSource(BaseModel):
    id: str
    file: str
    heading: str
    score: float = Field(ge=0, le=1)


class RagAskResponse(BaseModel):
    answer: str = Field(min_length=1, max_length=2000)
    sources: list[KnowledgeSource] = Field(default_factory=list)
