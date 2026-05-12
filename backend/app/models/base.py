from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy import Column, String, Float, Boolean, DateTime, JSON, Text, ForeignKey, Enum
from sqlalchemy.dialects.postgresql import UUID
from datetime import datetime
import uuid
import enum

from app.config import settings

engine = create_async_engine(settings.DATABASE_URL, echo=settings.DEBUG)
AsyncSessionLocal = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def get_db():
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()


class RiskLevel(str, enum.Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class AuditAction(str, enum.Enum):
    AGENT_DECISION = "agent_decision"
    HUMAN_REVIEW = "human_review"
    COMPLIANCE_CHECK = "compliance_check"
    RISK_SCORE = "risk_score"
    DOCUMENT_UPLOAD = "document_upload"
    TRADE_EXECUTION = "trade_execution"


class User(Base):
    __tablename__ = "users"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String, unique=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    full_name = Column(String)
    role = Column(String, default="analyst")  # analyst, manager, admin
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class Document(Base):
    __tablename__ = "documents"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"))
    filename = Column(String, nullable=False)
    doc_type = Column(String)  # 10-K, 10-Q, 8-K, SEBI, custom
    company = Column(String)
    filing_date = Column(DateTime)
    vector_ids = Column(JSON)  # IDs in Qdrant
    summary = Column(Text)
    risk_flags = Column(JSON)
    compliance_status = Column(String)
    uploaded_at = Column(DateTime, default=datetime.utcnow)


class Portfolio(Base):
    __tablename__ = "portfolios"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"))
    name = Column(String, nullable=False)
    holdings = Column(JSON)  # {symbol: {quantity, avg_price, current_price}}
    total_value = Column(Float)
    risk_score = Column(Float)
    risk_level = Column(Enum(RiskLevel))
    shap_values = Column(JSON)  # Explainability data
    last_analyzed = Column(DateTime)
    created_at = Column(DateTime, default=datetime.utcnow)


class RiskAssessment(Base):
    __tablename__ = "risk_assessments"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    portfolio_id = Column(UUID(as_uuid=True), ForeignKey("portfolios.id"))
    score = Column(Float)
    level = Column(Enum(RiskLevel))
    shap_values = Column(JSON)
    features = Column(JSON)
    recommendations = Column(JSON)
    confidence = Column(Float)
    requires_human_review = Column(Boolean, default=False)
    reviewed_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class ComplianceCheck(Base):
    __tablename__ = "compliance_checks"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    document_id = Column(UUID(as_uuid=True), ForeignKey("documents.id"))
    regulation = Column(String)  # SEBI, SEC, RBI, etc
    violations = Column(JSON)
    warnings = Column(JSON)
    passed = Column(Boolean)
    confidence = Column(Float)
    agent_reasoning = Column(Text)
    sources_cited = Column(JSON)
    created_at = Column(DateTime, default=datetime.utcnow)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    action = Column(Enum(AuditAction))
    agent_name = Column(String)
    input_data = Column(JSON)
    output_data = Column(JSON)
    confidence = Column(Float)
    escalated_to_human = Column(Boolean, default=False)
    human_decision = Column(String, nullable=True)
    latency_ms = Column(Float)
    tokens_used = Column(JSON)
    created_at = Column(DateTime, default=datetime.utcnow)


class HumanReviewQueue(Base):
    __tablename__ = "human_review_queue"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    audit_log_id = Column(UUID(as_uuid=True), ForeignKey("audit_logs.id"))
    reason = Column(String)
    priority = Column(String, default="medium")
    status = Column(String, default="pending")  # pending, approved, rejected, modified
    assigned_to = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    reviewer_notes = Column(Text, nullable=True)
    resolved_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class Transaction(Base):
    __tablename__ = "transactions"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    portfolio_id = Column(UUID(as_uuid=True), ForeignKey("portfolios.id"))
    symbol = Column(String)
    action = Column(String)  # buy, sell
    quantity = Column(Float)
    price = Column(Float)
    is_anomalous = Column(Boolean, default=False)
    anomaly_score = Column(Float, nullable=True)
    anomaly_reason = Column(String, nullable=True)
    executed_at = Column(DateTime, default=datetime.utcnow)
