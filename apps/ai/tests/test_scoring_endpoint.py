import os
from unittest.mock import patch

from fastapi.testclient import TestClient

os.environ.setdefault("TRITON_DEFAULT_FP_FUSION", "1")

from app.main import app
from app.schemas.scoring import ScoreShortResponse


client = TestClient(app)


VALID_REQUEST = {
    "question": "Why is the cell membrane fluid?",
    "reference_answer": (
        "Phospholipids move laterally and cholesterol "
        "regulates membrane fluidity."
    ),
    "student_answer": "Phospholipids move sideways.",
    "grading_notes": (
        "Give 2 points for lateral movement and "
        "2 points for cholesterol."
    ),
    "max_score": 4,
}


def test_health_endpoint() -> None:
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@patch("app.main.score_short_answer")
def test_score_endpoint_returns_result(mock_score) -> None:
    mock_score.return_value = ScoreShortResponse(
        suggested_score=2,
        confidence=0.76,
        reason="The answer omits cholesterol.",
    )

    response = client.post(
        "/score-short",
        json=VALID_REQUEST,
    )

    assert response.status_code == 200
    assert response.json() == {
        "suggested_score": 2.0,
        "confidence": 0.76,
        "reason": "The answer omits cholesterol.",
    }


def test_endpoint_rejects_missing_question() -> None:
    body = VALID_REQUEST.copy()
    del body["question"]

    response = client.post(
        "/score-short",
        json=body,
    )

    assert response.status_code == 422


def test_endpoint_rejects_negative_max_score() -> None:
    body = {
        **VALID_REQUEST,
        "max_score": -4,
    }

    response = client.post(
        "/score-short",
        json=body,
    )

    assert response.status_code == 422


@patch("app.main.score_short_answer")
def test_endpoint_returns_502_for_invalid_model_output(
    mock_score,
) -> None:
    mock_score.side_effect = ValueError(
        "Invalid model output."
    )

    response = client.post(
        "/score-short",
        json=VALID_REQUEST,
    )

    assert response.status_code == 502
    assert response.json() == {
        "detail": "The scoring model returned invalid output."
    }


@patch("app.main.score_short_answer")
def test_endpoint_returns_503_when_model_is_unavailable(
    mock_score,
) -> None:
    mock_score.side_effect = RuntimeError(
        "Model unavailable."
    )

    response = client.post(
        "/score-short",
        json=VALID_REQUEST,
    )

    assert response.status_code == 503
    assert response.json() == {
        "detail": "The scoring model is unavailable."
    }