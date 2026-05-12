from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from contextlib import asynccontextmanager
import structlog

from app.api.v1.routes import auth, agents, documents, portfolio, risk, compliance, audit, websocket
from app.core.memory.redis_memory import init_redis
from app.core.memory.vector_store import init_qdrant
from app.core.security.prompt_guard import PromptGuard
from app.models.base import init_db
from app.utils.metrics import init_metrics

logger = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting Enterprise Financial AI Platform")
    await init_db()
    await init_redis()
    await init_qdrant()
    init_metrics()
    logger.info("All services initialized")
    yield
    logger.info("Shutting down")


app = FastAPI(
    title="Enterprise Autonomous Financial Intelligence Platform",
    description="Multi-agent AI system for financial document analysis, compliance, and risk scoring",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=1000)

# Routers
app.include_router(auth.router, prefix="/api/v1/auth", tags=["auth"])
app.include_router(agents.router, prefix="/api/v1/agents", tags=["agents"])
app.include_router(documents.router, prefix="/api/v1/documents", tags=["documents"])
app.include_router(portfolio.router, prefix="/api/v1/portfolio", tags=["portfolio"])
app.include_router(risk.router, prefix="/api/v1/risk", tags=["risk"])
app.include_router(compliance.router, prefix="/api/v1/compliance", tags=["compliance"])
app.include_router(audit.router, prefix="/api/v1/audit", tags=["audit"])
app.include_router(websocket.router, prefix="/ws", tags=["websocket"])


@app.get("/health")
async def health():
    return {"status": "healthy", "service": "enterprise-fin-ai"}
