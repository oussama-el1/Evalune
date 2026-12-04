import os

import pytest

os.environ.setdefault("TRITON_DEFAULT_FP_FUSION", "1")

import torch
from pydantic import ValidationError
from sklearn.feature_extraction.text import TfidfVectorizer

from app.schemas.rag import RagAskRequest, RagAskResponse
from app.services import rag_service


def test_request_trims_question() -> None:
    request = RagAskRequest(
        question="  How do I publish results?  "
    )

    assert request.question == "How do I publish results?"


def test_request_rejects_blank_question() -> None:
    with pytest.raises(ValidationError):
        RagAskRequest(question="   ")


def test_response_rejects_empty_answer() -> None:
    with pytest.raises(ValidationError):
        RagAskResponse(answer="")


def test_loads_all_platform_help_sections() -> None:
    chunks = rag_service.load_knowledge_chunks()

    assert len(chunks) == 19
    assert chunks[0].startswith("Navigating the teacher workspace")
    assert all(not chunk.startswith("# Evalune") for chunk in chunks)


def test_loader_rejects_file_without_sections(tmp_path) -> None:
    knowledge_path = tmp_path / "empty_help.md"
    knowledge_path.write_text(
        "# Evalune teacher help\n",
        encoding="utf-8",
    )

    with pytest.raises(ValueError, match="no knowledge sections"):
        rag_service.load_knowledge_chunks(knowledge_path)


def test_knowledge_index_is_cached(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class FakeModel:
        calls = 0

        def encode(self, texts, **options):
            self.calls += 1
            assert options["normalize_embeddings"] is True
            return torch.tensor([[1.0, 0.0], [0.0, 1.0]])

    model = FakeModel()
    rag_service.get_knowledge_index.cache_clear()

    monkeypatch.setattr(
        rag_service,
        "load_knowledge_chunks",
        lambda: [
            "Publishing results Confirm grades.",
            "Inviting students Send invitations.",
        ],
    )
    monkeypatch.setattr(
        rag_service,
        "get_embedding_model",
        lambda: model,
    )

    first = rag_service.get_knowledge_index()
    second = rag_service.get_knowledge_index()

    assert first is second
    assert model.calls == 1

    rag_service.get_knowledge_index.cache_clear()


def test_hybrid_retrieval_ranks_expected_chunk_first(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    chunks = [
        "Publishing results Confirm grades before publishing.",
        "Reviewing similar answers Compare answer pairs.",
        "Inviting students Send invitations.",
    ]
    vectorizer = TfidfVectorizer(
        ngram_range=(1, 2)
    ).fit(chunks)
    tfidf_matrix = vectorizer.transform(chunks)
    knowledge_embeddings = torch.tensor(
        [[1.0, 0.0], [0.0, 1.0], [0.7, 0.7]]
    )

    class FakeModel:
        def encode(self, texts, **options):
            assert texts == ["How do I publish results?"]
            assert options["normalize_embeddings"] is True
            return torch.tensor([[1.0, 0.0]])

    monkeypatch.setattr(
        rag_service,
        "get_knowledge_index",
        lambda: (
            chunks,
            knowledge_embeddings,
            vectorizer,
            tfidf_matrix,
        ),
    )
    monkeypatch.setattr(
        rag_service,
        "get_embedding_model",
        lambda: FakeModel(),
    )

    result = rag_service.retrieve_chunks(
        "How do I publish results?"
    )

    assert len(result) == 3
    assert result[0].startswith("Publishing results")


def test_retrieval_rejects_blank_question() -> None:
    with pytest.raises(ValueError, match="must not be blank"):
        rag_service.retrieve_chunks("   ")


def test_prompt_separates_context_and_question() -> None:
    prompt = rag_service.build_rag_prompt(
        "How do I publish results?",
        [
            "Publishing results Confirm all grades.",
            "Reviewing integrity alerts Review the timeline.",
        ],
    )

    assert "<context>" in prompt
    assert "Publishing results Confirm all grades." in prompt
    assert "Reviewing integrity alerts" in prompt
    assert "</context>" in prompt
    assert "<teacher_question>" in prompt
    assert "How do I publish results?" in prompt
    assert "</teacher_question>" in prompt


def test_system_prompt_contains_greeting_and_grounding_rules() -> None:
    prompt = rag_service.RAG_SYSTEM_PROMPT

    assert "How can I help you with Evalune?" in prompt
    assert "using only the supplied help context" in prompt
    assert "Do not invent platform features" in prompt


def test_generator_decodes_only_new_tokens(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class FakeTokenizer:
        eos_token_id = 0

        def apply_chat_template(self, messages, **options):
            assert messages[0]["role"] == "system"
            assert messages[1]["role"] == "user"
            return {
                "input_ids": torch.tensor([[10, 11, 12]]),
                "attention_mask": torch.tensor([[1, 1, 1]]),
            }

        def decode(self, tokens, **options):
            assert tokens.tolist() == [20, 21]
            assert options["skip_special_tokens"] is True
            return "Confirm all grades before publishing."

    class FakeEmbeddings:
        weight = torch.zeros(1)

    class FakeModel:
        def get_input_embeddings(self):
            return FakeEmbeddings()

        def generate(self, **options):
            assert options["temperature"] == 0.2
            assert options["top_p"] == 0.9
            return torch.tensor([[10, 11, 12, 20, 21]])

    monkeypatch.setattr(
        rag_service,
        "retrieve_chunks",
        lambda _: ["Publishing results Confirm all grades."],
    )
    monkeypatch.setattr(
        rag_service,
        "get_model",
        lambda: (FakeTokenizer(), FakeModel()),
    )

    answer = rag_service.generate_rag_answer(
        "How do I publish results?"
    )

    assert answer == "Confirm all grades before publishing."


def test_public_service_returns_response(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        rag_service,
        "generate_rag_answer",
        lambda _: "Open Results and review the checklist.",
    )

    result = rag_service.answer_platform_question(
        RagAskRequest(question="How do I publish results?")
    )

    assert result == RagAskResponse(
        answer="Open Results and review the checklist."
    )

