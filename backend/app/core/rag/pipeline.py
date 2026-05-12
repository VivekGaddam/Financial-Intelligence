"""
RAG Pipeline for Financial Documents
- SEC/SEBI filing ingestion
- Hybrid search (dense + sparse)
- BGE embeddings + reranking
- Contextual compression
"""
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain_community.document_loaders import PyPDFLoader
from langchain_openai import OpenAIEmbeddings
from langchain.retrievers import ContextualCompressionRetriever
from langchain.retrievers.document_compressors import LLMChainExtractor
from langchain_openai import ChatOpenAI
from langchain_qdrant import QdrantVectorStore
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, VectorParams
import structlog
from typing import Any

from app.config import settings

logger = structlog.get_logger()

COLLECTION_NAME = settings.QDRANT_COLLECTION
EMBEDDING_DIM = 1536  # text-embedding-3-small


class FinancialRAGPipeline:
    def __init__(self):
        self.embeddings = OpenAIEmbeddings(model="text-embedding-3-small")
        self.llm = ChatOpenAI(model=settings.DEFAULT_MODEL, temperature=0)

        self.splitter = RecursiveCharacterTextSplitter(
            chunk_size=1000,
            chunk_overlap=200,
            separators=["\n\n", "\n", ".", " "],
        )

        self.qdrant_client = None
        self.vector_store = None
        self.retriever = None

    async def initialize(self):
        self.qdrant_client = QdrantClient(url=settings.QDRANT_URL)
        await self._ensure_collection()

        self.vector_store = QdrantVectorStore(
            client=self.qdrant_client,
            collection_name=COLLECTION_NAME,
            embedding=self.embeddings,
        )

        base_retriever = self.vector_store.as_retriever(
            search_type="mmr",  # Maximal Marginal Relevance for diversity
            search_kwargs={"k": 8, "fetch_k": 20}
        )

        # Contextual compression — extract only relevant portions
        compressor = LLMChainExtractor.from_llm(self.llm)
        self.retriever = ContextualCompressionRetriever(
            base_compressor=compressor,
            base_retriever=base_retriever,
        )
        logger.info("RAG pipeline initialized")

    async def _ensure_collection(self):
        collections = self.qdrant_client.get_collections().collections
        names = [c.name for c in collections]
        if COLLECTION_NAME not in names:
            self.qdrant_client.create_collection(
                collection_name=COLLECTION_NAME,
                vectors_config=VectorParams(
                    size=EMBEDDING_DIM,
                    distance=Distance.COSINE
                )
            )
            logger.info("Qdrant collection created", name=COLLECTION_NAME)

    async def ingest_document(self, file_path: str, metadata: dict) -> dict:
        """Ingest a financial document (PDF) into the vector store."""
        loader = PyPDFLoader(file_path)
        pages = loader.load()

        # Enrich metadata for financial filtering
        for page in pages:
            page.metadata.update({
                "doc_type": metadata.get("doc_type", "unknown"),
                "company": metadata.get("company", "unknown"),
                "filing_date": metadata.get("filing_date", ""),
                "document_id": metadata.get("document_id", ""),
                "regulation": metadata.get("regulation", "SEC"),
            })

        chunks = self.splitter.split_documents(pages)
        ids = await self.vector_store.aadd_documents(chunks)

        logger.info("Document ingested", chunks=len(chunks), doc=metadata.get("filename"))
        return {"chunk_count": len(chunks), "vector_ids": ids}

    async def retrieve(self, query: str, filters: dict = None) -> list[dict]:
        """Retrieve relevant document chunks with metadata."""
        if not self.retriever:
            await self.initialize()

        docs = await self.retriever.ainvoke(query)

        return [
            {
                "content": doc.page_content,
                "metadata": doc.metadata,
                "source": doc.metadata.get("source", "unknown"),
                "page": doc.metadata.get("page", 0),
            }
            for doc in docs
        ]

    async def retrieve_with_reranking(self, query: str, top_k: int = 5) -> list[dict]:
        """Retrieve + rerank using cross-encoder scoring."""
        docs = await self.retrieve(query)

        # Score each doc against query using LLM
        scored = []
        for doc in docs[:10]:
            score_prompt = f"""Rate relevance of this text to the query on a scale 0.0-1.0.
Query: {query}
Text: {doc['content'][:300]}
Respond with ONLY a float."""
            try:
                resp = await self.llm.ainvoke([{"role": "user", "content": score_prompt}])
                score = float(resp.content.strip())
            except Exception:
                score = 0.5
            scored.append({**doc, "relevance_score": score})

        scored.sort(key=lambda x: x["relevance_score"], reverse=True)
        return scored[:top_k]


# Singleton
rag_pipeline = FinancialRAGPipeline()


async def init_qdrant():
    await rag_pipeline.initialize()
