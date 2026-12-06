import asyncio
import json
import logging
import math
import os
from contextlib import asynccontextmanager
from typing import AsyncIterator

from anyio import CancelScope
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import StreamingResponse
from openai import LengthFinishReasonError, OpenAIError
from pydantic import ValidationError
from starlette.background import BackgroundTask

from app.utils import (
    ModelOutputError,
    PromptInjectionError,
    acquire_inference,
    check_student_answer,
    close_openai_client,
    openai_is_configured,
    require_openai,
    require_service_token,
    service_token_is_configured,
)
from app.schemas.rag import RagAskRequest, RagAskResponse
from app.schemas.scoring import ScoreShortRequest, ScoreShortResponse
from app.schemas.similarity import SimilarityRequest, SimilarityResponse
from app.services.rag_service import answer_platform_question, ask_events
from app.services.scoring_service import grade_events, score_short_answer
from app.services.similarity_service import find_similar_answers

logger = logging.getLogger("evalune.ai")
REQUEST_TIMEOUT = 90


def check_retrieval_threshold() -> None:
    threshold = float(os.getenv("AI_RETRIEVAL_MIN_SCORE", "0.15"))
    if not math.isfinite(threshold) or not 0 <= threshold <= 1:
        raise RuntimeError("AI_RETRIEVAL_MIN_SCORE must be between 0 and 1.")


@asynccontextmanager
async def lifespan(app: FastAPI):
    check_retrieval_threshold()
    try:
        yield
    finally:
        await close_openai_client()


app = FastAPI(title="Evalune AI", version="2.0.0", lifespan=lifespan)
protected = [Depends(require_service_token), Depends(require_openai)]


@app.get("/health")
async def health():
    if not service_token_is_configured() or not openai_is_configured():
        raise HTTPException(503, "The AI service is not configured.")
    return {"status": "ok"}


def sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


async def stream_events(events, lease) -> AsyncIterator[str]:
    try:
        async with asyncio.timeout(REQUEST_TIMEOUT):
            async for event, data in events:
                yield sse(event, data)
    except Exception as error:
        logger.error("AI stream failed: %s", type(error).__name__)
        yield sse("error", {"detail": "Generation failed. Discard partial output and retry."})
    finally:
        with CancelScope(shield=True):
            try:
                await events.aclose()
            finally:
                lease.release()


def stream_response(events) -> StreamingResponse:
    lease = acquire_inference()
    return StreamingResponse(
        stream_events(events, lease), media_type="text/event-stream",
        headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"},
        background=BackgroundTask(lease.release),
    )


async def model_call(operation):
    lease = acquire_inference()
    try:
        async with asyncio.timeout(REQUEST_TIMEOUT):
            return await operation()
    except (ModelOutputError, ValidationError, LengthFinishReasonError) as error:
        raise HTTPException(502, "The model returned invalid or incomplete output.") from error
    except ValueError as error:
        raise HTTPException(422, "The input could not be processed.") from error
    except (OpenAIError, TimeoutError) as error:
        logger.error("OpenAI operation failed: %s", type(error).__name__)
        raise HTTPException(503, "The AI provider is unavailable. Try again shortly.") from error
    except Exception as error:
        logger.error("AI operation failed: %s", type(error).__name__)
        raise HTTPException(503, "The AI operation is unavailable.") from error
    finally:
        lease.release()


@app.post("/ask", response_model=RagAskResponse, dependencies=protected)
async def ask(request: RagAskRequest, http_request: Request):
    if "text/event-stream" in http_request.headers.get("accept", ""):
        return stream_response(ask_events(request.question))
    return await model_call(lambda: answer_platform_question(request))


@app.post("/score-short", response_model=ScoreShortResponse, dependencies=protected)
async def score_short(request: ScoreShortRequest, http_request: Request):
    # Check before sending SSE headers or making a paid model call.
    try:
        check_student_answer(request.student_answer)
    except PromptInjectionError as error:
        raise HTTPException(422, detail={
            "code": "POSSIBLE_PROMPT_INJECTION",
            "message": str(error),
        }) from error
    if "text/event-stream" in http_request.headers.get("accept", ""):
        return stream_response(grade_events(request))
    return await model_call(lambda: score_short_answer(request))


@app.post("/similarity", response_model=SimilarityResponse, dependencies=protected)
async def similarity(request: SimilarityRequest):
    return await model_call(lambda: find_similar_answers(request))
