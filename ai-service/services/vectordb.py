import logging
import asyncio
from chromadb.config import Settings
import chromadb

logger = logging.getLogger(__name__)


class VectorDBService:
    _client = None

    @classmethod
    async def initialize(cls):
        try:
            cls._client = chromadb.EphemeralClient(
                settings=Settings(anonymized_telemetry=False)
            )
            logger.info("✅ ChromaDB running in memory (no Docker needed)")
        except Exception as e:
            logger.error(f"❌ ChromaDB failed: {e}")
            raise

    @classmethod
    def get_client(cls):
        if cls._client is None:
            raise RuntimeError("VectorDBService not initialized")
        return cls._client

    @classmethod
    def get_or_create_collection(cls, namespace: str):
        return cls.get_client().get_or_create_collection(
            name=namespace,
            metadata={"hnsw:space": "cosine"},
        )

    @classmethod
    async def store_embeddings(cls, namespace, chunks, embeddings, metadata):
        loop = asyncio.get_event_loop()

        def _store():
            collection = cls.get_or_create_collection(namespace)
            BATCH = 50
            total = len(chunks)
            for i in range(0, total, BATCH):
                bc = chunks[i: i + BATCH]
                be = embeddings[i: i + BATCH]
                collection.add(
                    ids=[f"{namespace}_chunk_{i+j}" for j in range(len(bc))],
                    embeddings=be,
                    documents=[c["text"] for c in bc],
                    metadatas=[
                        {
                            **metadata,
                            "chunk_index": c.get("chunk_index", i+j),
                            "namespace": namespace
                        }
                        for j, c in enumerate(bc)
                    ],
                )
                logger.info(f"  Stored {min(i+BATCH, total)}/{total} vectors")

        await loop.run_in_executor(None, _store)

    @classmethod
    async def query(cls, namespace, query_embedding, top_k=5):
        loop = asyncio.get_event_loop()

        def _query():
            try:
                collection = cls.get_or_create_collection(namespace)
                count = collection.count()
                if count == 0:
                    return []
                results = collection.query(
                    query_embeddings=[query_embedding],
                    n_results=min(top_k, count),
                    include=["documents", "metadatas", "distances"],
                )
                output = []
                docs  = results.get("documents", [[]])[0]
                metas = results.get("metadatas", [[]])[0]
                dists = results.get("distances", [[]])[0]
                for doc, meta, dist in zip(docs, metas, dists):
                    output.append({
                        "text": doc,
                        "score": round(max(0.0, 1.0 - dist), 4),
                        "namespace": namespace,
                        "document_id": meta.get("document_id"),
                        "chunk_index": meta.get("chunk_index"),
                    })
                return output
            except Exception as e:
                logger.warning(f"Query failed for '{namespace}': {e}")
                return []

        return await loop.run_in_executor(None, _query)

    @classmethod
    async def delete_collection(cls, namespace):
        loop = asyncio.get_event_loop()

        def _delete():
            try:
                cls.get_client().delete_collection(namespace)
                logger.info(f"🗑️ Deleted: {namespace}")
            except Exception as e:
                logger.warning(f"Delete failed: {e}")

        await loop.run_in_executor(None, _delete)