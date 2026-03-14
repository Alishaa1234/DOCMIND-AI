import json
import logging
from fastapi import APIRouter, HTTPException, Header
from models.schemas import SummaryRequest, SummaryResponse, InsightsRequest, InsightsResponse
from services.embeddings import EmbeddingService
from services.vectordb import VectorDBService
from services.llm import simple_llm_call
import os

logger = logging.getLogger(__name__)
router = APIRouter()


def verify_internal_key(x_internal_key: str = Header(None)):
    expected = os.getenv("INTERNAL_API_KEY", "docmind123")
    if x_internal_key != expected:
        raise HTTPException(status_code=401, detail="Invalid internal API key")


async def get_sample_chunks(namespace: str, query: str, top_k: int = 8) -> list[str]:
    """Retrieve representative chunks for analysis."""
    embedding = await EmbeddingService.embed(query)
    results = await VectorDBService.query(namespace, embedding, top_k)
    return [r["text"] for r in results]


@router.post("/summarize", response_model=SummaryResponse)
async def summarize_document(
    req: SummaryRequest,
    x_internal_key: str = Header(None),
):
    """Generate a document summary using retrieved chunks."""
    verify_internal_key(x_internal_key)

    chunks = await get_sample_chunks(
        req.namespace,
        "main topics overview introduction abstract summary",
        top_k=8,
    )

    if not chunks:
        raise HTTPException(status_code=404, detail="No content found for this document")

    context = "\n\n---\n\n".join(chunks)
    prompt = f"""Based on these excerpts from "{req.document_name}", write a concise summary (2-3 paragraphs) covering:
- Main topic and purpose
- Key findings or arguments
- Important conclusions

Document excerpts:
{context}"""

    summary = await simple_llm_call(
        prompt,
        system="You are a document analyst. Write clear, informative summaries.",
    )

    return SummaryResponse(summary=summary)


@router.post("/insights", response_model=InsightsResponse)
async def extract_insights(
    req: InsightsRequest,
    x_internal_key: str = Header(None),
):
    """Extract key insights from a document."""
    verify_internal_key(x_internal_key)

    chunks = await get_sample_chunks(
        req.namespace,
        "key findings conclusions recommendations important results evidence",
        top_k=6,
    )

    if not chunks:
        raise HTTPException(status_code=404, detail="No content found for this document")

    context = "\n\n---\n\n".join(chunks)
    prompt = f"""Extract 5-8 key insights from these document excerpts.
Return ONLY a valid JSON array of strings. No markdown, no explanation, no preamble.

Document content:
{context}

Format exactly like this: ["insight 1", "insight 2", "insight 3"]"""

    raw = await simple_llm_call(
        prompt,
        system="You extract key insights and return only valid JSON arrays. Never add markdown or extra text.",
    )

    try:
        clean = raw.strip().lstrip("```json").lstrip("```").rstrip("```").strip()
        insights = json.loads(clean)
        if not isinstance(insights, list):
            raise ValueError("Not a list")
    except Exception:
        # Fallback: extract bullet lines
        insights = [
            line.strip().lstrip("-•*123456789. ")
            for line in raw.split("\n")
            if line.strip() and len(line.strip()) > 15
        ][:8]

    return InsightsResponse(insights=insights)
