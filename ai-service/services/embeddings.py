import os
import logging
import asyncio
from functools import lru_cache
from typing import Union

logger = logging.getLogger(__name__)


class EmbeddingService:
    """
    Supports three embedding backends:
      - local      : sentence-transformers running on CPU (FREE, no key)
      - huggingface: HuggingFace Inference API (FREE, needs token)
      - openai     : OpenAI embeddings (paid)
    """

    _model = None
    _provider = None
    _dimension = None

    @classmethod
    async def initialize(cls):
        cls._provider = os.getenv("EMBEDDING_PROVIDER", "local")

        if cls._provider == "local":
            await cls._load_local_model()
        elif cls._provider == "huggingface":
            cls._dimension = 384  # all-MiniLM-L6-v2 default
            logger.info("✅ HuggingFace API embeddings configured")
        elif cls._provider == "openai":
            cls._dimension = 1536
            logger.info("✅ OpenAI embeddings configured")

    @classmethod
    async def _load_local_model(cls):
        """Load sentence-transformers model (runs on CPU, completely free)."""
        model_name = os.getenv("EMBEDDING_MODEL", "all-MiniLM-L6-v2")
        loop = asyncio.get_event_loop()

        def _load():
            from sentence_transformers import SentenceTransformer
            return SentenceTransformer(model_name)

        # Load in thread pool to not block event loop
        cls._model = await loop.run_in_executor(None, _load)
        cls._dimension = cls._model.get_sentence_embedding_dimension()
        logger.info(f"✅ Local model '{model_name}' loaded (dim={cls._dimension})")

    @classmethod
    async def embed(cls, text: str) -> list[float]:
        """Generate embedding for a single text."""
        provider = cls._provider or os.getenv("EMBEDDING_PROVIDER", "local")

        if provider == "local":
            return await cls._embed_local(text)
        elif provider == "huggingface":
            return await cls._embed_huggingface(text)
        elif provider == "openai":
            return await cls._embed_openai(text)
        else:
            return await cls._embed_local(text)

    @classmethod
    async def embed_batch(cls, texts: list[str]) -> list[list[float]]:
        """Generate embeddings for a batch of texts."""
        provider = cls._provider or os.getenv("EMBEDDING_PROVIDER", "local")

        if provider == "local":
            return await cls._embed_batch_local(texts)
        else:
            # Sequential for API-based providers (to respect rate limits)
            results = []
            for i, text in enumerate(texts):
                emb = await cls.embed(text)
                results.append(emb)
                if (i + 1) % 10 == 0:
                    logger.info(f"  Embedded {i+1}/{len(texts)}")
                    await asyncio.sleep(0.1)  # small delay for rate limits
            return results

    @classmethod
    async def _embed_local(cls, text: str) -> list[float]:
        loop = asyncio.get_event_loop()
        text = text[:512]

        def _encode():
            result = cls._model.encode(text, show_progress_bar=False)
            return result.tolist() if hasattr(result, "tolist") else list(result)

        return await loop.run_in_executor(None, _encode)

    @classmethod
    async def _embed_batch_local(cls, texts: list[str]) -> list[list[float]]:
        loop = asyncio.get_event_loop()
        truncated = [t[:512] for t in texts]

        def _encode_batch():
            results = cls._model.encode(
                truncated,
                batch_size=32,
                show_progress_bar=False
            )
            return [r.tolist() if hasattr(r, "tolist") else list(r) for r in results]

        return await loop.run_in_executor(None, _encode_batch)
    @classmethod
    async def _embed_huggingface(cls, text: str) -> list[float]:
        import httpx
        model = os.getenv("EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2")
        api_key = os.getenv("HUGGINGFACE_API_KEY")

        async with httpx.AsyncClient(timeout=30) as client:
            for attempt in range(3):
                resp = await client.post(
                    f"https://api-inference.huggingface.co/pipeline/feature-extraction/{model}",
                    headers={"Authorization": f"Bearer {api_key}"},
                    json={"inputs": text[:512], "options": {"wait_for_model": True}},
                )
                if resp.status_code == 503:
                    logger.info("HuggingFace model loading, waiting 10s...")
                    await asyncio.sleep(10)
                    continue
                data = resp.json()
                if isinstance(data, list) and isinstance(data[0], list):
                    return data[0]
                if isinstance(data, list):
                    return data
                raise ValueError(f"HuggingFace error: {data}")
        raise RuntimeError("HuggingFace embedding failed after retries")

    @classmethod
    async def _embed_openai(cls, text: str) -> list[float]:
        import httpx
        model = os.getenv("EMBEDDING_MODEL", "text-embedding-3-small")
        api_key = os.getenv("OPENAI_API_KEY")

        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(
                "https://api.openai.com/v1/embeddings",
                headers={"Authorization": f"Bearer {api_key}"},
                json={"model": model, "input": text[:8000]},
            )
            data = resp.json()
            return data["data"][0]["embedding"]

    @classmethod
    def get_dimension(cls) -> int:
        return cls._dimension or 384
