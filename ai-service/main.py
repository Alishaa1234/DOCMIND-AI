from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
import logging
import os
from dotenv import load_dotenv

load_dotenv()

from routers import ingest, query, analysis
from services.embeddings import EmbeddingService
from services.vectordb import VectorDBService

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    datefmt="%H:%M:%S",
)
logger = logging.getLogger("ai-service")


# ─── Startup / Shutdown ───────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("🐍 Python AI Service starting...")
    logger.info(f"   LLM Provider  : {os.getenv('LLM_PROVIDER', 'groq')}")
    logger.info(f"   LLM Model     : {os.getenv('LLM_MODEL', 'llama-3.1-70b-versatile')}")
    logger.info(f"   Embeddings    : {os.getenv('EMBEDDING_PROVIDER', 'local')}")
    logger.info(f"   Vector DB     : {os.getenv('VECTOR_DB_PROVIDER', 'chroma')}")

    # Pre-load embedding model on startup (avoids cold start on first request)
    logger.info("📦 Loading embedding model...")
    await EmbeddingService.initialize()
    logger.info("✅ Embedding model loaded")

    # Test vector DB connection
    await VectorDBService.initialize()
    logger.info("✅ Vector DB connected")

    logger.info(f"🚀 AI Service ready on port {os.getenv('AI_SERVICE_PORT', 8001)}")
    yield
    logger.info("👋 AI Service shutting down")


# ─── App ──────────────────────────────────────────────────────────────────────
app = FastAPI(
    title="DocMind AI Service",
    description="Python RAG pipeline for Multi-Document Research Assistant",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5000", "http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Routers ──────────────────────────────────────────────────────────────────
app.include_router(ingest.router, prefix="/api/ingest", tags=["Document Ingestion"])
app.include_router(query.router,  prefix="/api/query",  tags=["RAG Query"])
app.include_router(analysis.router, prefix="/api/analysis", tags=["Analysis"])


# ─── Health ───────────────────────────────────────────────────────────────────
@app.get("/health")
async def health():
    return {
        "status": "ok",
        "service": "docmind-ai",
        "llm": os.getenv("LLM_PROVIDER", "groq"),
        "model": os.getenv("LLM_MODEL", "llama-3.1-70b-versatile"),
        "embeddings": os.getenv("EMBEDDING_PROVIDER", "local"),
        "vectordb": os.getenv("VECTOR_DB_PROVIDER", "chroma"),
    }


# ─── Global Error Handler ─────────────────────────────────────────────────────
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled error: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"detail": str(exc), "type": type(exc).__name__},
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=os.getenv("AI_SERVICE_HOST", "0.0.0.0"),
        port=int(os.getenv("AI_SERVICE_PORT", 8001)),
        reload=True,
        log_level="info",
    )
