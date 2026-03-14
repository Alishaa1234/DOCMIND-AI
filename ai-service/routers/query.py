import json
import logging
from fastapi import APIRouter, HTTPException, Header
from fastapi.responses import StreamingResponse
from models.schemas import QueryRequest, QueryResponse
from rag.pipeline import run_rag_pipeline, run_rag_pipeline_stream
import os

logger = logging.getLogger(__name__)
router = APIRouter()


def verify_internal_key(x_internal_key: str = Header(None)):
    expected = os.getenv("INTERNAL_API_KEY", "docmind123")
    if x_internal_key != expected:
        raise HTTPException(status_code=401, detail="Invalid internal API key")


@router.post("/ask", response_model=QueryResponse)
async def ask_question(
    req: QueryRequest,
    x_internal_key: str = Header(None),
):
    """Non-streaming RAG query."""
    verify_internal_key(x_internal_key)

    if not req.namespaces:
        raise HTTPException(status_code=400, detail="At least one namespace required")

    answer, citations, tokens_used = await run_rag_pipeline(
        question=req.question,
        namespaces=req.namespaces,
        doc_map=req.doc_map,
        top_k=req.top_k,
    )

    return QueryResponse(answer=answer, citations=citations, tokens_used=tokens_used)


@router.post("/ask/stream")
async def ask_question_stream(
    req: QueryRequest,
    x_internal_key: str = Header(None),
):
    """
    Streaming RAG query using Server-Sent Events (SSE).
    Emits:
      - {"type": "citations", "citations": [...]}   (first, immediately)
      - {"type": "chunk", "content": "..."}         (streamed tokens)
      - {"type": "done"}                             (final)
      - {"type": "error", "message": "..."}         (on failure)
    """
    verify_internal_key(x_internal_key)

    if not req.namespaces:
        raise HTTPException(status_code=400, detail="At least one namespace required")

    async def event_stream():
        try:
            citations, stream = await run_rag_pipeline_stream(
                question=req.question,
                namespaces=req.namespaces,
                doc_map=req.doc_map,
                top_k=req.top_k,
            )

            # Send citations first so UI can show them immediately
            yield f"data: {json.dumps({'type': 'citations', 'citations': [c for c in citations]})}\n\n"

            # Stream answer chunks
            async for chunk in stream:
                yield f"data: {json.dumps({'type': 'chunk', 'content': chunk})}\n\n"

            yield f"data: {json.dumps({'type': 'done'})}\n\n"

        except Exception as e:
            logger.error(f"Streaming error: {e}", exc_info=True)
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
