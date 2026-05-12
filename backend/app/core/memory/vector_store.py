from app.core.rag.pipeline import init_qdrant

async def init_vector_store():
    await init_qdrant()
