from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel
import uuid
import time
import structlog

from app.models.base import get_db, AuditLog, AuditAction, HumanReviewQueue
from app.core.agents.orchestrator import orchestrator
from app.api.v1.routes.auth import get_current_user

logger = structlog.get_logger()
router = APIRouter()


class QueryRequest(BaseModel):
    query: str
    thread_id: str | None = None
    mode: str = "full"  # full, research_only, risk_only, compliance_only


class QueryResponse(BaseModel):
    response: dict
    confidence: float
    requires_human_review: bool
    thread_id: str
    latency_ms: float
    agent_trace: list


@router.post("/query", response_model=QueryResponse)
async def query_agents(
    request: QueryRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    thread_id = request.thread_id or str(uuid.uuid4())
    start_time = time.time()

    try:
        result = await orchestrator.run(
            query=request.query,
            user_id=str(current_user.id),
            thread_id=thread_id,
        )
    except Exception as e:
        logger.error("Agent orchestration failed", error=str(e))
        raise HTTPException(status_code=500, detail=str(e))

    latency_ms = (time.time() - start_time) * 1000
    confidence = result.get("confidence", 1.0)
    requires_review = result.get("requires_human_review", False)

    # Background: write audit log
    background_tasks.add_task(
        _write_audit_log,
        db=db,
        user_id=str(current_user.id),
        query=request.query,
        result=result,
        latency_ms=latency_ms,
        requires_review=requires_review,
    )

    return QueryResponse(
        response=result.get("final_response", {}),
        confidence=confidence,
        requires_human_review=requires_review,
        thread_id=thread_id,
        latency_ms=latency_ms,
        agent_trace=list(result.get("audit_data", {}).keys()),
    )


@router.get("/history/{thread_id}")
async def get_thread_history(
    thread_id: str,
    current_user=Depends(get_current_user),
):
    """Get conversation history for a thread."""
    config = {"configurable": {"thread_id": thread_id}}
    try:
        state = orchestrator.graph.get_state(config)
        return {"thread_id": thread_id, "messages": [
            {"role": m.type, "content": m.content}
            for m in state.values.get("messages", [])
        ]}
    except Exception:
        return {"thread_id": thread_id, "messages": []}


async def _write_audit_log(
    db: AsyncSession,
    user_id: str,
    query: str,
    result: dict,
    latency_ms: float,
    requires_review: bool,
):
    log = AuditLog(
        user_id=uuid.UUID(user_id),
        action=AuditAction.AGENT_DECISION,
        agent_name="orchestrator",
        input_data={"query": query},
        output_data=result.get("final_response", {}),
        confidence=result.get("confidence", 1.0),
        escalated_to_human=requires_review,
        latency_ms=latency_ms,
        tokens_used=result.get("token_usage", {}),
    )
    db.add(log)

    if requires_review:
        review = HumanReviewQueue(
            audit_log_id=log.id,
            reason=f"Low confidence: {result.get('confidence', 0):.2f}",
            priority="high" if result.get("confidence", 1.0) < 0.5 else "medium",
        )
        db.add(review)

    await db.commit()
