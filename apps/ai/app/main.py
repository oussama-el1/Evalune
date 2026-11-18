from fastapi import FastAPI, HTTPException, status

from app.schemas.scoring import (
    ScoreShortRequest,
    ScoreShortResponse,
)
from app.services.scoring_service import score_short_answer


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