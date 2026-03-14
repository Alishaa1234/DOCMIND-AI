import os
import logging
from typing import AsyncGenerator
from langchain_groq import ChatGroq
from langchain_core.messages import SystemMessage, HumanMessage
from langchain_core.output_parsers import StrOutputParser

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are a precise research assistant. Answer questions based ONLY on the provided document context.
Be specific, accurate, and helpful. Structure your answers clearly.
If the answer cannot be found in the context, say: "I cannot find this information in the provided documents."
Never make up information or answer from general knowledge."""


def get_llm(streaming: bool = False) -> ChatGroq:
    """Get LangChain LLM instance based on configured provider."""
    provider = os.getenv("LLM_PROVIDER", "groq")
    model = os.getenv("LLM_MODEL", "llama-3.1-70b-versatile")

    if provider == "groq":
        return ChatGroq(
            api_key=os.getenv("GROQ_API_KEY"),
            model_name=model,
            temperature=0.2,
            max_tokens=2048,
            streaming=streaming,
        )

    if provider == "openrouter":
        from langchain_community.chat_models import ChatOpenAI
        return ChatOpenAI(
            api_key=os.getenv("OPENROUTER_API_KEY"),
            base_url="https://openrouter.ai/api/v1",
            model=model,
            temperature=0.2,
            max_tokens=2048,
            streaming=streaming,
        )

    # Default fallback to Groq
    return ChatGroq(
        api_key=os.getenv("GROQ_API_KEY"),
        model_name=model,
        temperature=0.2,
        streaming=streaming,
    )


def build_rag_prompt(question: str, context: str) -> str:
    """Build the structured RAG prompt."""
    return f"""══════════════════════════════════════
DOCUMENT CONTEXT:
══════════════════════════════════════
{context}

══════════════════════════════════════
QUESTION:
══════════════════════════════════════
{question}

══════════════════════════════════════
ANSWER (based only on context above):
══════════════════════════════════════"""


async def generate_answer(prompt: str) -> tuple[str, int]:
    """Generate a complete answer (non-streaming)."""
    llm = get_llm(streaming=False)
    messages = [
        SystemMessage(content=SYSTEM_PROMPT),
        HumanMessage(content=prompt),
    ]
    response = await llm.ainvoke(messages)
    tokens_used = response.usage_metadata.get("total_tokens", 0) if hasattr(response, "usage_metadata") else 0
    return response.content, tokens_used


async def generate_answer_stream(prompt: str) -> AsyncGenerator[str, None]:
    """Stream answer tokens as they are generated."""
    llm = get_llm(streaming=True)
    messages = [
        SystemMessage(content=SYSTEM_PROMPT),
        HumanMessage(content=prompt),
    ]
    async for chunk in llm.astream(messages):
        if chunk.content:
            yield chunk.content


async def simple_llm_call(prompt: str, system: str = "You are a helpful assistant. Be concise.") -> str:
    """One-shot LLM call for summaries / insights (no RAG)."""
    llm = get_llm(streaming=False)
    messages = [
        SystemMessage(content=system),
        HumanMessage(content=prompt),
    ]
    response = await llm.ainvoke(messages)
    return response.content
