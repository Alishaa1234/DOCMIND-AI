import logging
from typing import AsyncGenerator, Optional
from services.embeddings import EmbeddingService
from services.vectordb import VectorDBService
from services.llm import build_rag_prompt, generate_answer, generate_answer_stream
from rag.document_parser import truncate_context

logger = logging.getLogger(__name__)


# ─── RAG Query Pipeline ───────────────────────────────────────────────────────

async def run_rag_pipeline(
    question: str,
    namespaces: list[str],
    doc_map: dict[str, dict],
    top_k: int = 5,
) -> tuple[str, list[dict], int]:
    """
    Full RAG pipeline (non-streaming):
      1. Embed query
      2. Retrieve top-K chunks from all namespaces
      3. Build citations
      4. Construct prompt with context
      5. Generate answer
      6. Return answer + citations + token count
    """
    logger.info(f'🔍 RAG query: "{question[:80]}..."')
    logger.info(f"📚 Searching {len(namespaces)} namespace(s)")

    # ── Step 1: Embed query ───────────────────────────────────────────────────
    query_embedding = await EmbeddingService.embed(question)

    # ── Step 2: Retrieve chunks from all namespaces ───────────────────────────
    all_chunks = []
    for namespace in namespaces:
        chunks = await VectorDBService.query(namespace, query_embedding, top_k)
        all_chunks.extend(chunks)

    # Re-rank across all namespaces, take top-K overall
    all_chunks.sort(key=lambda c: c["score"], reverse=True)
    top_chunks = all_chunks[:top_k]

    if not top_chunks:
        no_context_msg = (
            "I could not find relevant information in the uploaded documents. "
            "Please make sure your documents are fully processed, or try rephrasing your question."
        )
        return no_context_msg, [], 0

    logger.info(f"✅ Retrieved {len(top_chunks)} chunks (top score: {top_chunks[0]['score']:.3f})")

    # ── Step 3: Build citations ───────────────────────────────────────────────
    citations = _build_citations(top_chunks, doc_map)

    # ── Step 4: Build prompt ──────────────────────────────────────────────────
    context_texts = []
    for chunk in top_chunks:
        ns = chunk["namespace"]
        doc_info = doc_map.get(ns, {})
        doc_name = doc_info.get("name", "Document")
        context_texts.append(f"[Source: {doc_name}]\n{chunk['text']}")

    # Token-optimized context (max ~3000 tokens)
    truncated = truncate_context(context_texts, max_tokens=3000)
    context_str = "\n\n---\n\n".join(truncated)

    prompt = build_rag_prompt(question, context_str)

    # ── Step 5: Generate answer ───────────────────────────────────────────────
    answer, tokens_used = await generate_answer(prompt)
    logger.info(f"✅ Answer generated ({tokens_used} tokens)")

    return answer, citations, tokens_used


async def run_rag_pipeline_stream(
    question: str,
    namespaces: list[str],
    doc_map: dict[str, dict],
    top_k: int = 5,
) -> tuple[list[dict], AsyncGenerator[str, None]]:
    """
    Streaming RAG pipeline.
    Returns citations immediately, then yields answer chunks.
    """
    query_embedding = await EmbeddingService.embed(question)

    all_chunks = []
    for namespace in namespaces:
        chunks = await VectorDBService.query(namespace, query_embedding, top_k)
        all_chunks.extend(chunks)

    all_chunks.sort(key=lambda c: c["score"], reverse=True)
    top_chunks = all_chunks[:top_k]

    if not top_chunks:
        async def _no_context():
            yield "I could not find relevant information in the uploaded documents. Please try rephrasing your question."
        return [], _no_context()

    citations = _build_citations(top_chunks, doc_map)

    context_texts = []
    for chunk in top_chunks:
        ns = chunk["namespace"]
        doc_name = doc_map.get(ns, {}).get("name", "Document")
        context_texts.append(f"[Source: {doc_name}]\n{chunk['text']}")

    truncated = truncate_context(context_texts, max_tokens=3000)
    context_str = "\n\n---\n\n".join(truncated)
    prompt = build_rag_prompt(question, context_str)

    return citations, generate_answer_stream(prompt)


def _build_citations(chunks: list[dict], doc_map: dict) -> list[dict]:
    """Build citation objects from retrieved chunks."""
    seen = set()
    citations = []

    for chunk in chunks:
        if chunk["score"] < 0.25:  # filter low-relevance chunks
            continue

        ns = chunk["namespace"]
        key = f"{ns}_{chunk.get('chunk_index', 0)}"
        if key in seen:
            continue
        seen.add(key)

        doc_info = doc_map.get(ns, {})
        citations.append({
            "document_id": doc_info.get("id") or chunk.get("document_id"),
            "document_name": doc_info.get("name", "Unknown Document"),
            "chunk_text": chunk["text"][:300],
            "score": chunk["score"],
            "chunk_index": chunk.get("chunk_index"),
        })

    return citations
