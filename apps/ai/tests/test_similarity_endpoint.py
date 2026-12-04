import os
from unittest.mock import patch

from fastapi.testclient import TestClient

os.environ.setdefault("TRITON_DEFAULT_FP_FUSION", "1")

from app.main import app
from app.schemas.similarity import (
    SimilarityPair,
    SimilarityResponse,
)


client = TestClient(app)


VALID_REQUEST = {
    "question_id": "00000000-0000-0000-0000-000000000010",
    "answers": [
        {
            "answer_id": "00000000-0000-0000-0000-000000000001",
            "text": "Phospholipids move laterally.",
        },
        {
            "answer_id": "00000000-0000-0000-0000-000000000002",
            "text": "Phospholipids move sideways.",
        },
    ],
    "threshold": 0.8,
}


@patch("app.main.find_similar_answers")
def test_similarity_endpoint_returns_pairs(mock_find) -> None:
    mock_find.return_value = SimilarityResponse(
        pairs=[
            SimilarityPair(
                answer_a_id=VALID_REQUEST["answers"][0]["answer_id"],
                answer_b_id=VALID_REQUEST["answers"][1]["answer_id"],
                embedding_score=0.91,
                tfidf_score=0.8,
                score=0.877,
            )
        ]
    )

    response = client.post("/similarity", json=VALID_REQUEST)

    assert response.status_code == 200
    assert response.json() == {
        "pairs": [
            {
                "answer_a_id": (
                    "00000000-0000-0000-0000-000000000001"
                ),
                "answer_b_id": (
                    "00000000-0000-0000-0000-000000000002"
                ),
                "embedding_score": 0.91,
                "tfidf_score": 0.8,
                "score": 0.877,
            }
        ]
    }


@patch("app.main.find_similar_answers")
def test_endpoint_rejects_fewer_than_two_answers(mock_find) -> None:
    body = {
        **VALID_REQUEST,
        "answers": [VALID_REQUEST["answers"][0]],
    }

    response = client.post("/similarity", json=body)

    assert response.status_code == 422
    mock_find.assert_not_called()


@patch("app.main.find_similar_answers")
def test_endpoint_rejects_duplicate_answer_ids(mock_find) -> None:
    first_answer = VALID_REQUEST["answers"][0]
    body = {
        **VALID_REQUEST,
        "answers": [
            first_answer,
            {**first_answer, "text": "Duplicate ID"},
        ],
    }

    response = client.post("/similarity", json=body)

    assert response.status_code == 422
    mock_find.assert_not_called()


@patch("app.main.find_similar_answers")
def test_endpoint_rejects_invalid_threshold(mock_find) -> None:
    response = client.post(
        "/similarity",
        json={**VALID_REQUEST, "threshold": 1.1},
    )

    assert response.status_code == 422
    mock_find.assert_not_called()


@patch("app.main.find_similar_answers")
def test_endpoint_returns_422_for_unprocessable_input(
    mock_find,
) -> None:
    mock_find.side_effect = ValueError("Invalid answer text.")

    response = client.post("/similarity", json=VALID_REQUEST)

    assert response.status_code == 422
    assert response.json() == {
        "detail": "The similarity input could not be processed."
    }


@patch("app.main.find_similar_answers")
def test_endpoint_returns_503_when_model_is_unavailable(
    mock_find,
) -> None:
    mock_find.side_effect = RuntimeError("Model unavailable.")

    response = client.post("/similarity", json=VALID_REQUEST)

    assert response.status_code == 503
    assert response.json() == {
        "detail": "The similarity model is unavailable."
    }

