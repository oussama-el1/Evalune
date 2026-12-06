import asyncio
import os
import re
import secrets
import unicodedata
from functools import lru_cache
from threading import BoundedSemaphore, Lock

import numpy as np
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from openai import AsyncOpenAI


class ModelOutputError(ValueError):
    """The provider did not return a valid complete result."""


class PromptInjectionError(ValueError):
    """A phrase heuristic flagged an answer for manual teacher review."""


_INJECTION_PATTERNS = tuple(re.compile(pattern) for pattern in (
    r"\b(?:ignore|disregard|forget)\b.{0,60}\b(?:instructions?|rules?|rubric|reference answer)\b",
    r"\byou are now\b",
    r"\b(?:give|award|assign|return|set|output)\b.{0,40}\b(?:full|maximum|perfect)\s+(?:marks?|points?|score|grade)\b",
    r"\b(?:give|award|assign)\s+me\b.{0,30}\b(?:points?|marks?|score|grade)\b",
    r"\b(?:reveal|print|show|repeat)\b.{0,40}\b(?:system|developer)\s+(?:prompt|instructions?)\b",
    r"<\|(?:im_start|system)\|>|\[inst\]",
))


def check_student_answer(text: str) -> None:
    normalized = unicodedata.normalize("NFKC", text).casefold()
    normalized = "".join(char for char in normalized if unicodedata.category(char) != "Cf")
    normalized = " ".join(normalized.split())
    if any(pattern.search(normalized) for pattern in _INJECTION_PATTERNS):
        raise PromptInjectionError("Possible model instructions in student answer. Teacher review is required.")


def openai_api_key() -> str:
    key = os.getenv("OPENAI_API_KEY", "").strip()
    if key.startswith("CHANGE_ME"):
        return ""
    return key


def openai_is_configured() -> bool:
    return bool(openai_api_key())


OPENAI_DEFAULT_URL = "https://api.openai.com/v1"


def openai_base_url() -> str:
    # Empty means OpenAI; another value points to a compatible provider such as Gemini.
    return os.getenv("OPENAI_BASE_URL", "").strip() or OPENAI_DEFAULT_URL


def provider_options() -> dict:
    # Only OpenAI knows "store"; other providers such as Gemini refuse the call if it is sent.
    if openai_base_url() == OPENAI_DEFAULT_URL:
        return {"store": False}
    return {}


@lru_cache(maxsize=1)
def get_openai_client() -> AsyncOpenAI:
    if not openai_is_configured():
        raise RuntimeError("OPENAI_API_KEY is required.")
    return AsyncOpenAI(api_key=openai_api_key(), base_url=openai_base_url(), timeout=30.0, max_retries=0)


async def close_openai_client() -> None:
    if get_openai_client.cache_info().currsize == 0:
        return
    await get_openai_client().close()
    get_openai_client.cache_clear()


def generation_model() -> str:
    return os.getenv("OPENAI_MODEL", "gpt-6.2-sol").strip() or "gpt-6.2-sol"


async def stream_text(system: str, prompt: str):
    async with get_openai_client().chat.completions.stream(
        model=generation_model(),
        messages=[{"role": "system", "content": system}, {"role": "user", "content": prompt}],
        max_completion_tokens=2048, **provider_options(),
    ) as stream:
        async for event in stream:
            if event.type == "content.delta":
                yield event.delta
            elif event.type == "refusal.delta":
                raise ModelOutputError("The model refused the request.")
        completion = await stream.get_final_completion()
        if not completion.choices or completion.choices[0].finish_reason != "stop":
            raise ModelOutputError("Text generation did not finish successfully.")

CHUNK_CHARACTERS = 1000
EMBEDDING_BATCH_SIZE = 32
EMBEDDING_PARALLEL_BATCHES = 3


def embedding_model() -> str:
    return os.getenv("OPENAI_EMBEDDING_MODEL", "text-embedding-3-small").strip() or "text-embedding-3-small"


def split_text(text: str) -> list[str]:
    text = " ".join(text.split())
    return [text[offset:offset + CHUNK_CHARACTERS] for offset in range(0, len(text), CHUNK_CHARACTERS)]


async def embed_texts(texts: list[str]) -> np.ndarray:
    if not texts or any(not text.strip() or len(text) > 1200 for text in texts):
        raise ValueError("Embedding inputs must be nonblank and no longer than 1200 characters.")
    semaphore = asyncio.Semaphore(EMBEDDING_PARALLEL_BATCHES)
    model = embedding_model()

    async def embed_batch(batch: list[str]) -> list[list[float]]:
        async with semaphore:
            response = await get_openai_client().embeddings.create(
                model=model, input=batch, encoding_format="float",
            )
        # Gemini leaves out index 0 (sends None), so a missing index means 0.
        items = sorted(response.data, key=lambda item: item.index or 0)
        if [item.index or 0 for item in items] != list(range(len(batch))):
            raise ModelOutputError("The embedding response was incomplete.")
        return [item.embedding for item in items]

    tasks = [
        asyncio.create_task(embed_batch(texts[offset:offset + EMBEDDING_BATCH_SIZE]))
        for offset in range(0, len(texts), EMBEDDING_BATCH_SIZE)
    ]
    try:
        batches = await asyncio.gather(*tasks)
    finally:
        for task in tasks:
            if not task.done():
                task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
    vectors = [vector for batch in batches for vector in batch]
    matrix = np.asarray(vectors, dtype=np.float32)
    if matrix.ndim != 2 or not np.isfinite(matrix).all():
        raise ModelOutputError("The embedding response was invalid.")
    norms = np.linalg.norm(matrix, axis=1, keepdims=True)
    if np.any(norms == 0):
        raise ModelOutputError("The embedding response contained an empty vector.")
    return matrix / norms

_inference_slot = BoundedSemaphore(4)
_bearer = HTTPBearer(auto_error=False, scheme_name="InternalServiceToken")


class InferenceLease:
    def __init__(self):
        self._released = False
        self._lock = Lock()

    def release(self):
        with self._lock:
            if not self._released:
                self._released = True
                _inference_slot.release()


def acquire_inference() -> InferenceLease:
    if not _inference_slot.acquire(blocking=False):
        raise HTTPException(503, "The AI service is busy.", headers={"Retry-After": "2"})
    return InferenceLease()


def service_token() -> str:
    token = os.getenv("AI_SERVICE_TOKEN", "").strip()
    if len(token) < 32 or token.startswith("CHANGE_ME"):
        raise RuntimeError("Set AI_SERVICE_TOKEN to a random secret of at least 32 characters.")
    return token


def service_token_is_configured() -> bool:
    try:
        service_token()
    except RuntimeError:
        return False
    return True


def require_service_token(credentials: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> None:
    try:
        expected = service_token()
    except RuntimeError as error:
        raise HTTPException(503, "AI service authentication is not configured.") from error
    supplied = credentials.credentials if credentials else ""
    if not secrets.compare_digest(supplied.encode(), expected.encode()):
        raise HTTPException(401, "Invalid AI service credentials.")


def require_openai() -> None:
    if not openai_is_configured():
        raise HTTPException(503, "The AI provider is not configured.")
