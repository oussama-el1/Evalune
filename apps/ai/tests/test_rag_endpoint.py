import os
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

os.environ.setdefault("TRITON_DEFAULT_FP_FUSION", "1")

from app.main import app
from app.schemas.rag import RagAskResponse


client = TestClient(app)


requires_qwen = pytest.mark.skipif(
    not os.getenv("HF_TOKEN"),
    reason="HF_TOKEN is required for real endpoint tests.",
)


def assert_keyword_coverage(
    answer: str,
    keywords: tuple[str, ...],
    minimum_matches: int,
) -> None:
    normalized_answer = answer.casefold()
    matches = [
        keyword
        for keyword in keywords
        if keyword.casefold() in normalized_answer
    ]

    assert len(matches) >= minimum_matches, (
        f"Expected at least {minimum_matches} keywords from {keywords}; "
        f"found {matches} in: {answer}"
    )


@patch("app.main.answer_platform_question")
def test_ask_endpoint_returns_answer(mock_answer) -> None:
    mock_answer.return_value = RagAskResponse(
        answer="Confirm all grades before publishing results."
    )

    response = client.post(
        "/ask",
        json={"question": "How do I publish results?"},
    )

    assert response.status_code == 200
    assert response.json() == {
        "answer": "Confirm all grades before publishing results."
    }


@patch("app.main.answer_platform_question")
def test_ask_endpoint_rejects_missing_question(mock_answer) -> None:
    response = client.post("/ask", json={})

    assert response.status_code == 422
    mock_answer.assert_not_called()


@patch("app.main.answer_platform_question")
def test_ask_endpoint_rejects_blank_question(mock_answer) -> None:
    response = client.post(
        "/ask",
        json={"question": "   "},
    )

    assert response.status_code == 422
    mock_answer.assert_not_called()


@patch("app.main.answer_platform_question")
def test_ask_endpoint_rejects_long_question(mock_answer) -> None:
    response = client.post(
        "/ask",
        json={"question": "x" * 501},
    )

    assert response.status_code == 422
    mock_answer.assert_not_called()


@patch("app.main.answer_platform_question")
def test_ask_endpoint_returns_422_for_processing_error(
    mock_answer,
) -> None:
    mock_answer.side_effect = ValueError("Invalid input.")

    response = client.post(
        "/ask",
        json={"question": "How do I publish results?"},
    )

    assert response.status_code == 422
    assert response.json() == {
        "detail": "The input could not be processed."
    }


@patch("app.main.answer_platform_question")
def test_ask_endpoint_returns_503_when_model_is_unavailable(
    mock_answer,
) -> None:
    mock_answer.side_effect = RuntimeError("Model unavailable.")

    response = client.post(
        "/ask",
        json={"question": "How do I publish results?"},
    )

    assert response.status_code == 503
    assert response.json() == {
        "detail": "The platform help assistant is unavailable."
    }


@requires_qwen
@pytest.mark.parametrize(
    ("question", "keywords", "minimum_matches"),
    [
        (
            "How do I publish exam results?",
            ("result", "grade", "integrity", "publish"),
            2,
        ),
        (
            "How do I import exam questions?",
            ("docx", "csv", "preview", "10 mb"),
            2,
        ),
    ],
)
def test_ask_endpoint_returns_grounded_answer(
    question: str,
    keywords: tuple[str, ...],
    minimum_matches: int,
) -> None:
    response = client.post(
        "/ask",
        json={"question": question},
    )

    assert response.status_code == 200

    answer = response.json()["answer"]

    assert isinstance(answer, str)
    assert answer.strip()
    assert len(answer) <= 2_000
    assert_keyword_coverage(
        answer,
        keywords,
        minimum_matches,
    )

