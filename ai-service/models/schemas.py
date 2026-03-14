from pydantic import BaseModel, Field
from typing import Optional


class IngestRequest(BaseModel):
    document_id: str = Field(..., description="MongoDB document ID")
    namespace: str = Field(..., description="Unique vector namespace for this document")
    file_path: str = Field(..., description="Absolute path to uploaded file")
    file_type: str = Field(..., description="pdf | docx | txt")
    user_id: str = Field(..., description="Owner user ID")


class IngestResponse(BaseModel):
    success: bool
    document_id: str
    chunk_count: int
    word_count: int
    page_count: int
    message: str


class QueryRequest(BaseModel):
    question: str = Field(..., min_length=1)
    namespaces: list[str] = Field(..., description="List of vector namespaces to search")
    doc_map: dict[str, dict] = Field(
        default={},
        description="Map of namespace -> {id, name} for citation building"
    )
    top_k: int = Field(default=5, ge=1, le=20)
    stream: bool = Field(default=False)


class Citation(BaseModel):
    document_id: Optional[str] = None
    document_name: str
    chunk_text: str
    score: float
    chunk_index: Optional[int] = None


class QueryResponse(BaseModel):
    answer: str
    citations: list[Citation]
    tokens_used: int = 0


class SummaryRequest(BaseModel):
    namespace: str
    document_name: str = "Document"


class SummaryResponse(BaseModel):
    summary: str
    cached: bool = False


class InsightsRequest(BaseModel):
    namespace: str


class InsightsResponse(BaseModel):
    insights: list[str]


class DeleteRequest(BaseModel):
    namespace: str


class DeleteResponse(BaseModel):
    success: bool
    message: str
