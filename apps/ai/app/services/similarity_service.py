from functools import lru_cache
from math import isclose

import torch
from sentence_transformers import SentenceTransformer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.schemas.similarity import (
    SimilarityPair,
    SimilarityRequest,
    SimilarityResponse,
)

EMBEDDING_MODEL_ID = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
EMBEDDING_WEIGHT = 0.7
TFIDF_WEIGHT = 0.3


@lru_cache(maxsize=1)
def get_embedding_model() -> SentenceTransformer:
    device = "cuda" if torch.cuda.is_available() else "cpu"

    return SentenceTransformer(EMBEDDING_MODEL_ID, device=device)


@torch.inference_mode()
def calculate_embedding_similarity_matrix(answer_texts: list[str]) -> torch.Tensor:
    if len(answer_texts) < 2:
        raise ValueError("At least two answers are required.")

    model = get_embedding_model()

    embeddings = model.encode(
        answer_texts,
        batch_size=32,
        convert_to_tensor=True,
        normalize_embeddings=True,
        show_progress_bar=False,
    )

    if not isinstance(embeddings, torch.Tensor):
        raise RuntimeError("The embedding model returned an invalid value.")

    similarity_matrix = embeddings @ embeddings.T

    return similarity_matrix.clamp(min=0.0, max=1.0).cpu()


def calculate_tfidf_similarity_matrix(answer_texts: list[str]) -> torch.Tensor:
    if len(answer_texts) < 2:
        raise ValueError("At least two answers are required.")

    if any(not text.strip() for text in answer_texts):
        raise ValueError("Answer text must not be blank.")

    vectorizer = TfidfVectorizer(
        analyzer="char_wb",
        ngram_range=(3, 5),
        lowercase=True,
    )

    tfidf_vectors = vectorizer.fit_transform(answer_texts)
    similarity_matrix = cosine_similarity(tfidf_vectors)

    return (
        torch.from_numpy(similarity_matrix)
        .to(dtype=torch.float32)
        .clamp(min=0.0, max=1.0)
    )


def combine_similarity_matrices(embedding_matrix: torch.Tensor, tfidf_matrix: torch.Tensor) -> torch.Tensor:
    if not isclose(EMBEDDING_WEIGHT + TFIDF_WEIGHT, 1.0):
        raise RuntimeError("Similarity weights must add up to 1.")

    if embedding_matrix.shape != tfidf_matrix.shape:
        raise RuntimeError(
            "Embedding and TF-IDF matrices have different shapes."
        )

    hybrid_matrix = (
        embedding_matrix * EMBEDDING_WEIGHT
        + tfidf_matrix * TFIDF_WEIGHT
    )

    return hybrid_matrix.clamp(min=0.0, max=1.0)


def find_similar_answers(request: SimilarityRequest) -> SimilarityResponse:
    answer_texts = [answer.text for answer in request.answers]

    embedding_matrix = calculate_embedding_similarity_matrix(answer_texts)
    tfidf_matrix = calculate_tfidf_similarity_matrix(answer_texts)
    hybrid_matrix = combine_similarity_matrices(embedding_matrix, tfidf_matrix)

    pairs: list[SimilarityPair] = []

    for first_index in range(1, len(request.answers)):
        for second_index in range(first_index):
            score = float(
                hybrid_matrix[first_index, second_index].item()
            )

            if score < request.threshold:
                continue

            first_answer = request.answers[first_index]
            second_answer = request.answers[second_index]

            answer_a_id, answer_b_id = sorted(
                (
                    first_answer.answer_id,
                    second_answer.answer_id,
                ),
                key=lambda answer_id: answer_id.int,
            )

            embedding_score = float(
                embedding_matrix[first_index, second_index].item()
            )
            tfidf_score = float(
                tfidf_matrix[first_index, second_index].item()
            )

            pairs.append(
                SimilarityPair(
                    answer_a_id=answer_a_id,
                    answer_b_id=answer_b_id,
                    embedding_score=round(embedding_score, 3),
                    tfidf_score=round(tfidf_score, 3),
                    score=round(score, 3),
                )
            )

    pairs.sort(key=lambda pair: pair.score, reverse=True)

    return SimilarityResponse(pairs=pairs)
