import os
import logging
from pathlib import Path
from langchain.text_splitter import RecursiveCharacterTextSplitter

logger = logging.getLogger(__name__)


# ─── Text Extraction ──────────────────────────────────────────────────────────

def extract_text(file_path: str, file_type: str) -> tuple[str, int]:
    """
    Extract text from a document file.
    Returns (text, page_count).
    """
    path = Path(file_path)
    if not path.exists():
        raise FileNotFoundError(f"File not found: {file_path}")

    extractors = {
        "pdf":  _extract_pdf,
        "docx": _extract_docx,
        "txt":  _extract_txt,
    }

    extractor = extractors.get(file_type.lower())
    if not extractor:
        raise ValueError(f"Unsupported file type: {file_type}")

    text, page_count = extractor(str(path))
    # Normalize whitespace
    text = "\n\n".join(p.strip() for p in text.split("\n\n") if p.strip())
    return text, page_count


def _extract_pdf(file_path: str) -> tuple[str, int]:
    from pypdf import PdfReader
    reader = PdfReader(file_path)
    pages = []
    for page in reader.pages:
        page_text = page.extract_text() or ""
        pages.append(page_text)
    return "\n\n".join(pages), len(reader.pages)


def _extract_docx(file_path: str) -> tuple[str, int]:
    from docx import Document
    doc = Document(file_path)
    paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
    text = "\n\n".join(paragraphs)
    word_count = len(text.split())
    return text, max(1, word_count // 300)  # estimate pages


def _extract_txt(file_path: str) -> tuple[str, int]:
    with open(file_path, "r", encoding="utf-8", errors="replace") as f:
        text = f.read()
    word_count = len(text.split())
    return text, max(1, word_count // 300)


# ─── Text Splitter ────────────────────────────────────────────────────────────

def split_text(text: str) -> list[dict]:
    """
    Split text into overlapping chunks using LangChain's
    RecursiveCharacterTextSplitter.

    Tries to split on natural boundaries:
    paragraph → sentence → word → character
    """
    chunk_size = int(os.getenv("CHUNK_SIZE", 800))
    chunk_overlap = int(os.getenv("CHUNK_OVERLAP", 150))

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
        length_function=len,
        separators=["\n\n", "\n", ". ", "! ", "? ", ", ", " ", ""],
    )

    docs = splitter.create_documents([text])

    chunks = []
    for i, doc in enumerate(docs):
        chunk_text = doc.page_content.strip()
        if len(chunk_text) < 20:  # skip very short chunks
            continue
        chunks.append({
            "text": chunk_text,
            "chunk_index": i,
        })

    logger.info(f"  Split into {len(chunks)} chunks (size={chunk_size}, overlap={chunk_overlap})")
    return chunks


# ─── Token estimator ─────────────────────────────────────────────────────────

def truncate_context(texts: list[str], max_tokens: int = 3000) -> list[str]:
    """Truncate context list to fit within approximate token limit."""
    max_chars = max_tokens * 4  # rough estimate: 1 token ≈ 4 chars
    total = 0
    result = []

    for text in texts:
        if total + len(text) > max_chars:
            remaining = max_chars - total
            if remaining > 100:
                result.append(text[:remaining] + "...")
            break
        result.append(text)
        total += len(text)

    return result
