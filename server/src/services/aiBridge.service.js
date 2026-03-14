/**
 * AI Bridge Service
 * Node.js → Python FastAPI communication layer.
 * All AI/RAG work is delegated to the Python service.
 */

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://localhost:8001";
const INTERNAL_KEY = process.env.INTERNAL_API_KEY || "docmind123";
const aiHeaders = {
  "Content-Type": "application/json",
  "x-internal-key": INTERNAL_KEY,
};

// ─── Health Check ─────────────────────────────────────────────────────────────
export const checkAIService = async () => {
  const res = await fetch(`${AI_SERVICE_URL}/health`, { headers: aiHeaders });
  return res.ok;
};

// ─── Ingest Document ──────────────────────────────────────────────────────────
export const ingestDocument = async ({ documentId, namespace, filePath, fileType, userId }) => {
  const res = await fetch(`${AI_SERVICE_URL}/api/ingest/document`, {
    method: "POST",
    headers: aiHeaders,
    body: JSON.stringify({
      document_id: documentId,
      namespace,
      file_path: filePath,
      file_type: fileType,
      user_id: userId,
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "AI ingestion failed");
  }

  return res.json();
  // Returns: { success, document_id, chunk_count, word_count, page_count }
};

// ─── Delete Document Vectors ──────────────────────────────────────────────────
export const deleteDocumentVectors = async (namespace) => {
  try {
    const res = await fetch(`${AI_SERVICE_URL}/api/ingest/document`, {
      method: "DELETE",
      headers: aiHeaders,
      body: JSON.stringify({ namespace }),
    });
    return res.ok;
  } catch (err) {
    console.warn("Vector deletion failed (non-critical):", err.message);
    return true; // don't block document deletion if AI service fails
  }
};

// ─── RAG Query (non-streaming) ────────────────────────────────────────────────
export const queryRAG = async ({ question, namespaces, docMap, topK = 5 }) => {
  const res = await fetch(`${AI_SERVICE_URL}/api/query/ask`, {
    method: "POST",
    headers: aiHeaders,
    body: JSON.stringify({
      question,
      namespaces,
      doc_map: docMap,
      top_k: topK,
      stream: false,
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "RAG query failed");
  }

  return res.json();
  // Returns: { answer, citations, tokens_used }
};

// ─── RAG Query (streaming SSE) ────────────────────────────────────────────────
export const queryRAGStream = async ({ question, namespaces, docMap, topK = 5, onChunk, onCitations }) => {
  const res = await fetch(`${AI_SERVICE_URL}/api/query/ask/stream`, {
    method: "POST",
    headers: aiHeaders,
    body: JSON.stringify({
      question,
      namespaces,
      doc_map: docMap,
      top_k: topK,
      stream: true,
    }),
  });

  if (!res.ok) {
    throw new Error(`AI stream failed: ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || ""; // keep incomplete line in buffer

    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      try {
        const parsed = JSON.parse(line.slice(6));
        if (parsed.type === "chunk" && onChunk) {
          onChunk(parsed.content);
        } else if (parsed.type === "citations" && onCitations) {
          onCitations(parsed.citations);
        } else if (parsed.type === "error") {
          throw new Error(parsed.message);
        }
      } catch (e) {
        if (e.message !== "Unexpected end of JSON input") throw e;
      }
    }
  }
};

// ─── Summarize Document ───────────────────────────────────────────────────────
export const summarizeDocument = async (namespace, documentName = "Document") => {
  const res = await fetch(`${AI_SERVICE_URL}/api/analysis/summarize`, {
    method: "POST",
    headers: aiHeaders,
    body: JSON.stringify({ namespace, document_name: documentName }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Summarization failed");
  }

  const data = await res.json();
  return data.summary;
};

// ─── Extract Key Insights ─────────────────────────────────────────────────────
export const extractInsights = async (namespace) => {
  const res = await fetch(`${AI_SERVICE_URL}/api/analysis/insights`, {
    method: "POST",
    headers: aiHeaders,
    body: JSON.stringify({ namespace }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Insights extraction failed");
  }

  const data = await res.json();
  return data.insights;
};
