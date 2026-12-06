"""Compare answer meaning with embeddings and wording with character TF-IDF."""

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from starlette.concurrency import run_in_threadpool

from app.utils import embed_texts, split_text
from app.schemas.similarity import SimilarityPair, SimilarityRequest, SimilarityResponse


async def answer_embeddings(texts: list[str]) -> np.ndarray:
    pieces, spans = [], []
    for text in texts:
        start = len(pieces)
        pieces.extend(split_text(text))
        spans.append((start, len(pieces)))
    encoded = await embed_texts(pieces)
    vectors = np.stack([encoded[start:end].mean(axis=0) for start, end in spans])
    norms = np.linalg.norm(vectors, axis=1, keepdims=True)
    return vectors / np.maximum(norms, 1e-12)


def compare_pairs(request: SimilarityRequest, vectors: np.ndarray) -> SimilarityResponse:
    semantic = np.clip(vectors @ vectors.T, 0, 1)
    lexical_vectors = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5)).fit_transform(
        [answer.text for answer in request.answers],
    )
    lexical = cosine_similarity(lexical_vectors)
    combined = np.clip(0.7 * semantic + 0.3 * lexical, 0, 1)
    pairs = []
    for first in range(len(request.answers)):
        for second in range(first):
            if combined[first, second] < request.threshold:
                continue
            a, b = sorted((request.answers[first].answer_id, request.answers[second].answer_id), key=str)
            pairs.append(SimilarityPair(
                answer_a_id=a, answer_b_id=b,
                embedding_score=round(float(semantic[first, second]), 3),
                tfidf_score=round(float(lexical[first, second]), 3),
                score=round(float(combined[first, second]), 3),
            ))
    return SimilarityResponse(pairs=sorted(pairs, key=lambda pair: pair.score, reverse=True))


async def find_similar_answers(request: SimilarityRequest) -> SimilarityResponse:
    vectors = await answer_embeddings([answer.text for answer in request.answers])
    return await run_in_threadpool(compare_pairs, request, vectors)
