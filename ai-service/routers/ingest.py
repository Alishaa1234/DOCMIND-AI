import logging
from fastapi import APIRouter, HTTPException, Header
from models.schemas import IngestRequest, IngestResponse, DeleteRequest, DeleteResponse
from rag.document_parser import extract_text, split_text
from services.embeddings import EmbeddingService
from services.vectordb import VectorDBService
import os

logger = logging.getLogger(__name__)
router = APIRouter()


def verify_internal_key(x_internal_key: str = Header(None)):
    expected = os.getenv("INTERNAL_API_KEY", "internal-key")
    if x_internal_key != expected:
        raise HTTPException(status_code=401, detail="Invalid internal API key")


@router.post("/document", response_model=IngestResponse)
async def ingest_document(
    req: IngestRequest,
    x_internal_key: str = Header(None),
):
    """
    Full document ingestion pipeline:
    1. Extract text from file
    2. Split into chunks
    3. Generate embeddings
    4. Store in ChromaDB
    """
    verify_internal_key(x_internal_key)

    logger.info(f"📄 Ingesting document: {req.document_id} ({req.file_type})")

    try:
        # ── 1. Extract text ───────────────────────────────────────────────────
        logger.info("  Extracting text...")
        text, page_count = extract_text(req.file_path, req.file_type)

        if not text or len(text.strip()) < 10:
            raise ValueError("No readable text content found in document")

        word_count = len(text.split())
        logger.info(f"  Extracted {word_count} words, {page_count} pages")

        # ── 2. Split into chunks ──────────────────────────────────────────────
        logger.info("  Splitting text into chunks...")
        chunks = split_text(text)

        if not chunks:
            raise ValueError("Text splitting produced no chunks")

        # ── 3. Generate embeddings ────────────────────────────────────────────
        logger.info(f"  Generating {len(chunks)} embeddings...")
        texts = [c["text"] for c in chunks]
        embeddings = await EmbeddingService.embed_batch(texts)

        # ── 4. Store in ChromaDB ──────────────────────────────────────────────
        logger.info("  Storing vectors in ChromaDB...")
        metadata = {
            "document_id": req.document_id,
            "user_id": req.user_id,
            "file_type": req.file_type,
        }
        await VectorDBService.store_embeddings(
            namespace=req.namespace,
            chunks=chunks,
            embeddings=embeddings,
            metadata=metadata,
        )

        logger.info(f"✅ Document {req.document_id} ingested: {len(chunks)} chunks")

        return IngestResponse(
            success=True,
            document_id=req.document_id,
            chunk_count=len(chunks),
            word_count=word_count,
            page_count=page_count,
            message=f"Successfully processed {len(chunks)} chunks",
        )

    except FileNotFoundError as e:
        logger.error(f"File not found: {e}")
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        logger.error(f"Processing error: {e}")
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        logger.error(f"Ingestion failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Ingestion failed: {str(e)}")


@router.delete("/document", response_model=DeleteResponse)
async def delete_document(
    req: DeleteRequest,
    x_internal_key: str = Header(None),
):
    """Delete all vectors for a document namespace."""
    verify_internal_key(x_internal_key)
    await VectorDBService.delete_collection(req.namespace)
    return DeleteResponse(success=True, message=f"Deleted namespace: {req.namespace}")
