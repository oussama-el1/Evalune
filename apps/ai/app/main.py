from fastapi import FastAPI, HTTPException, status

from app.schemas.scoring import (
    ScoreShortRequest,
    ScoreShortResponse,
)
from app.services.scoring_service import score_short_answer

from app.schemas.similarity import (
    SimilarityRequest,
    SimilarityResponse,
)
from app.services.similarity_service import find_similar_answers

from app.schemas.rag import (
    RagAskResponse,
    RagAskRequest
)
from app.services.rag_service import answer_platform_question

app = FastAPI(title="Evalune AI")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/score-short", response_model=ScoreShortResponse,)
def score_short(request: ScoreShortRequest) -> ScoreShortResponse:
    try:
        return score_short_answer(request)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The scoring model returned invalid output.",
        ) from error

    except RuntimeError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="The scoring model is unavailable.",
        ) from error

@app.post("/similarity", response_model=SimilarityResponse)
def similarity(request: SimilarityRequest) -> SimilarityResponse:
    try:
        return find_similar_answers(request)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The similarity input could not be processed.",
        ) from error

    except (OSError, RuntimeError) as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="The similarity model is unavailable.",
        ) from error

@app.post("/ask", response_model=RagAskResponse)
def ask(request: RagAskRequest) -> RagAskResponse:
    try:
        return answer_platform_question(request=request)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The input could not be processed."
        ) from error
    except (OSError, RuntimeError) as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="The platform help assistant is unavailable.",
        ) from error