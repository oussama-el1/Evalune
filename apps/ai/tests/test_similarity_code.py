import os
from uuid import UUID

import pytest

os.environ.setdefault("TRITON_DEFAULT_FP_FUSION", "1")

import torch
from pydantic import ValidationError

from app.schemas.similarity import SimilarityRequest
from app.services import similarity_service


QUESTION_ID = UUID(int=100)
ANSWER_A_ID = UUID(int=3)
ANSWER_B_ID = UUID(int=1)
ANSWER_C_ID = UUID(int=2)


def make_request(threshold: float = 0.8) -> SimilarityRequest:
    return SimilarityRequest(
        question_id=QUESTION_ID,
        answers=[
            {
                "answer_id": ANSWER_A_ID,
                "text": "Phospholipids move laterally.",
            },
            {
                "answer_id": ANSWER_B_ID,
                "text": "Phospholipids move sideways.",
            },
            {
                "answer_id": ANSWER_C_ID,
                "text": "Mitochondria produce energy.",
            },
        ], # type: ignore
        threshold=threshold,
    )


def test_request_requires_at_least_two_answers() -> None:
    with pytest.raises(ValidationError):
        SimilarityRequest(
            question_id=QUESTION_ID,
            answers=[
                {
                    "answer_id": ANSWER_A_ID,
                    "text": "Only one answer.",
                }
            ], # type: ignore
        )


def test_request_rejects_duplicate_answer_ids() -> None:
    with pytest.raises(ValidationError):
        SimilarityRequest(
            question_id=QUESTION_ID,
            answers=[
                {"answer_id": ANSWER_A_ID, "text": "First"},
                {"answer_id": ANSWER_A_ID, "text": "Second"},
            ], # type: ignore
        )


def test_request_trims_text_and_rejects_blank_text() -> None:
    request = SimilarityRequest(
        question_id=QUESTION_ID,
        answers=[
            {"answer_id": ANSWER_A_ID, "text": "  First  "},
            {"answer_id": ANSWER_B_ID, "text": "Second"},
        ], # type: ignore
    )

    assert request.answers[0].text == "First"

    with pytest.raises(ValidationError):
        SimilarityRequest(
            question_id=QUESTION_ID,
            answers=[
                {"answer_id": ANSWER_A_ID, "text": "   "},
                {"answer_id": ANSWER_B_ID, "text": "Second"},
            ], # type: ignore
        )


def test_tfidf_matrix_is_symmetric_and_detects_identical_text() -> None:
    matrix = similarity_service.calculate_tfidf_similarity_matrix(
        [
            "Phospholipids move laterally.",
            "Phospholipids move laterally.",
            "Mitochondria produce energy.",
        ]
    )

    assert matrix.shape == (3, 3)
    assert torch.allclose(matrix, matrix.T)
    assert torch.allclose(torch.diag(matrix), torch.ones(3))
    assert matrix[0, 1].item() == pytest.approx(1.0)
    assert matrix[0, 1].item() > matrix[0, 2].item()


def test_combines_embedding_and_tfidf_weights() -> None:
    embedding_matrix = torch.tensor(
        [[1.0, 0.9], [0.9, 1.0]]
    )
    tfidf_matrix = torch.tensor(
        [[1.0, 0.5], [0.5, 1.0]]
    )

    result = similarity_service.combine_similarity_matrices(
        embedding_matrix,
        tfidf_matrix,
    )

    assert result[0, 1].item() == pytest.approx(0.78)


def test_combine_rejects_different_matrix_shapes() -> None:
    with pytest.raises(
        RuntimeError,
        match="different shapes",
    ):
        similarity_service.combine_similarity_matrices(
            torch.ones((2, 2)),
            torch.ones((3, 3)),
        )


def test_embedding_matrix_uses_normalized_batch_and_clamps(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class FakeModel:
        def encode(self, answer_texts, **options):
            assert answer_texts == ["First", "Second"]
            assert options["convert_to_tensor"] is True
            assert options["normalize_embeddings"] is True

            return torch.tensor(
                [[1.0, 0.0], [-1.0, 0.0]]
            )

    monkeypatch.setattr(
        similarity_service,
        "get_embedding_model",
        lambda: FakeModel(),
    )

    matrix = (
        similarity_service.calculate_embedding_similarity_matrix(
            ["First", "Second"]
        )
    )

    assert matrix.tolist() == [[1.0, 0.0], [0.0, 1.0]]


def test_find_similar_answers_filters_orders_and_sorts_pairs(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    embedding_matrix = torch.tensor(
        [
            [1.0, 0.9, 0.85],
            [0.9, 1.0, 0.7],
            [0.85, 0.7, 1.0],
        ]
    )
    tfidf_matrix = torch.tensor(
        [
            [1.0, 0.8, 0.6833333],
            [0.8, 1.0, 0.6],
            [0.6833333, 0.6, 1.0],
        ]
    )

    monkeypatch.setattr(
        similarity_service,
        "calculate_embedding_similarity_matrix",
        lambda _: embedding_matrix,
    )
    monkeypatch.setattr(
        similarity_service,
        "calculate_tfidf_similarity_matrix",
        lambda _: tfidf_matrix,
    )

    result = similarity_service.find_similar_answers(
        make_request()
    )

    assert [pair.score for pair in result.pairs] == [0.87, 0.8]
    assert all(
        pair.answer_a_id.int < pair.answer_b_id.int
        for pair in result.pairs
    )
    assert result.pairs[0].embedding_score == 0.9
    assert result.pairs[0].tfidf_score == 0.8

