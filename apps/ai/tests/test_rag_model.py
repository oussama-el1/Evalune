import os

os.environ.setdefault("TRITON_DEFAULT_FP_FUSION", "1")

import pytest

from app.services.rag_service import (
    generate_rag_answer,
    get_knowledge_index,
    retrieve_chunks,
)


requires_qwen = pytest.mark.skipif(
    not os.getenv("HF_TOKEN"),
    reason="HF_TOKEN is required for real Qwen tests.",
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


def test_knowledge_index_has_expected_shape() -> None:
    first = get_knowledge_index()
    second = get_knowledge_index()
    chunks, embeddings, _, tfidf_matrix = first

    assert first is second
    assert len(chunks) == 19
    assert embeddings.shape[0] == 19
    assert tfidf_matrix.shape[0] == 19


@pytest.mark.parametrize(
    ("question", "expected_heading"),
    [
        (
            "How do I make student grades visible?",
            "Publishing results",
        ),
        (
            "What should I do when two answers look copied?",
            "Reviewing similar answers",
        ),
        (
            "How can I add time during an exam?",
            "Teacher actions during a live exam",
        ),
    ],
)
def test_retrieval_includes_expected_section_in_top_chunks(
    question: str,
    expected_heading: str,
) -> None:
    chunks = retrieve_chunks(question)

    print(
        {
            "question": question,
            "retrieved_chunks": chunks,
        }
    )

    assert any(
        chunk.startswith(expected_heading)
        for chunk in chunks
    ), (
        f"Expected {expected_heading!r} in the top {len(chunks)} "
        f"chunks, but retrieved: {chunks}"
    )


@requires_qwen
def test_model_answers_greeting() -> None:
    answer = generate_rag_answer("Hello")

    print(answer)

    assert_keyword_coverage(
        answer,
        ("hello", "hi", "help", "evalune"),
        minimum_matches=2,
    )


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
            "What should I do when two student answers look copied?",
            ("similar", "evidence", "dismiss", "escalate", "integrity"),
            2,
        ),
        (
            "How do I import exam questions?",
            ("docx", "csv", "preview", "10 mb"),
            2,
        ),
    ],
)
def test_model_answers_supported_question(
    question: str,
    keywords: tuple[str, ...],
    minimum_matches: int,
) -> None:
    answer = generate_rag_answer(question)

    print(answer)

    assert answer.strip()
    assert len(answer) <= 2_000
    assert_keyword_coverage(
        answer,
        keywords,
        minimum_matches,
    )


@requires_qwen
def test_model_does_not_invent_unsupported_information() -> None:
    answer = generate_rag_answer(
        "What color is the create-exam button?"
    )

    print(answer)

    normalized_answer = answer.casefold()

    assert any(
        phrase in normalized_answer
        for phrase in (
            "does not provide",
            "not provide enough",
            "does not contain",
            "not available",
            "not specified",
        )
    )
