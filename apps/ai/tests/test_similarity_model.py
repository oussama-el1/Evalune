import os

os.environ.setdefault("TRITON_DEFAULT_FP_FUSION", "1")

import pytest
import torch

from app.schemas.similarity import SimilarityRequest
from app.services.similarity_service import (
    calculate_embedding_similarity_matrix,
    calculate_tfidf_similarity_matrix,
    combine_similarity_matrices,
    find_similar_answers,
    get_embedding_model,
)


ANSWERS = [
    "Phospholipids move laterally through the membrane.",
    "The phospholipid molecules move sideways inside the membrane.",
    "Mitochondria produce energy for the cell.",
]


def test_real_model_creates_valid_similarity_matrix() -> None:
    matrix = calculate_embedding_similarity_matrix(ANSWERS)

    assert matrix.shape == (3, 3)
    assert torch.allclose(matrix, matrix.T, atol=1e-6)
    assert torch.allclose(
        torch.diag(matrix),
        torch.ones(3),
        atol=1e-5,
    )
    assert torch.all((matrix >= 0) & (matrix <= 1))


def test_real_model_ranks_paraphrase_above_unrelated_answer() -> None:
    matrix = calculate_embedding_similarity_matrix(ANSWERS)

    paraphrase_score = matrix[0, 1].item()
    unrelated_score = matrix[0, 2].item()

    print(
        {
            "paraphrase_score": paraphrase_score,
            "unrelated_score": unrelated_score,
        }
    )

    assert paraphrase_score > unrelated_score


def test_real_hybrid_similarity_detects_identical_wording() -> None:
    answers = [
        ANSWERS[0],
        ANSWERS[0],
        ANSWERS[2],
    ]
    embedding_matrix = calculate_embedding_similarity_matrix(answers)
    tfidf_matrix = calculate_tfidf_similarity_matrix(answers)
    hybrid_matrix = combine_similarity_matrices(
        embedding_matrix,
        tfidf_matrix,
    )

    assert hybrid_matrix[0, 1].item() == pytest.approx(
        1.0,
        abs=1e-5,
    )
    assert hybrid_matrix[0, 1] > hybrid_matrix[0, 2]


def test_real_service_returns_only_high_similarity_pairs() -> None:
    request = SimilarityRequest(
        question_id="00000000-0000-0000-0000-000000000010", # type: ignore
        answers=[
            {
                "answer_id": (
                    "00000000-0000-0000-0000-000000000001"
                ),
                "text": ANSWERS[0],
            },
            {
                "answer_id": (
                    "00000000-0000-0000-0000-000000000002"
                ),
                "text": ANSWERS[0],
            },
            {
                "answer_id": (
                    "00000000-0000-0000-0000-000000000003"
                ),
                "text": ANSWERS[2],
            },
        ], # type: ignore
        threshold=0.95,
    )

    response = find_similar_answers(request)

    assert len(response.pairs) == 1
    assert response.pairs[0].answer_a_id.int == 1
    assert response.pairs[0].answer_b_id.int == 2
    assert response.pairs[0].score == pytest.approx(1.0)


def test_model_is_cached() -> None:
    assert get_embedding_model() is get_embedding_model()
