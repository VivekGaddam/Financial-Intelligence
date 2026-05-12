from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, func
from pydantic import BaseModel
from datetime import datetime
import uuid

from app.models.base import get_db, AuditLog, HumanReviewQueue, User
from app.api.v1.routes.auth import get_current_user

router = APIRouter()


class ReviewDecision(BaseModel):
    decision: str  # approved, rejected, modified
    notes: str
    modified_output: dict | None = None


@router.get("/logs")
async def get_audit_logs(
    page: int = 1,
    per_page: int = 20,
    action: str = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = select(AuditLog).order_by(desc(AuditLog.created_at))
    if action:
        query = query.where(AuditLog.action == action)

    result = await db.execute(query.offset((page - 1) * per_page).limit(per_page))
    logs = result.scalars().all()

    return {
        "logs": [
            {
                "id": str(log.id),
                "action": log.action,
                "agent": log.agent_name,
                "confidence": log.confidence,
                "escalated": log.escalated_to_human,
                "human_decision": log.human_decision,
                "latency_ms": log.latency_ms,
                "created_at": log.created_at.isoformat(),
            }
            for log in logs
        ],
        "page": page,
        "per_page": per_page,
    }


@router.get("/review-queue")
async def get_review_queue(
    status: str = "pending",
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get items pending human review."""
    result = await db.execute(
        select(HumanReviewQueue)
        .where(HumanReviewQueue.status == status)
        .order_by(HumanReviewQueue.priority.desc(), HumanReviewQueue.created_at)
    )
    items = result.scalars().all()

    return {
        "items": [
            {
                "id": str(item.id),
                "audit_log_id": str(item.audit_log_id),
                "reason": item.reason,
                "priority": item.priority,
                "status": item.status,
                "created_at": item.created_at.isoformat(),
            }
            for item in items
        ],
        "total": len(items),
    }


@router.post("/review-queue/{item_id}/decide")
async def submit_review_decision(
    item_id: str,
    decision: ReviewDecision,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Submit human review decision for a queued item."""
    result = await db.execute(
        select(HumanReviewQueue).where(HumanReviewQueue.id == uuid.UUID(item_id))
    )
    item = result.scalar_one_or_none()
    if not item:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Review item not found")

    item.status = decision.decision
    item.reviewer_notes = decision.notes
    item.assigned_to = current_user.id
    item.resolved_at = datetime.utcnow()

    # Update linked audit log
    log_result = await db.execute(
        select(AuditLog).where(AuditLog.id == item.audit_log_id)
    )
    log = log_result.scalar_one_or_none()
    if log:
        log.human_decision = decision.decision
        if decision.modified_output:
            log.output_data = decision.modified_output

    await db.commit()

    return {"message": "Review decision submitted", "item_id": item_id, "decision": decision.decision}


@router.get("/stats")
async def get_audit_stats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Dashboard stats for audit overview."""
    total_result = await db.execute(select(func.count(AuditLog.id)))
    total = total_result.scalar()

    escalated_result = await db.execute(
        select(func.count(AuditLog.id)).where(AuditLog.escalated_to_human == True)
    )
    escalated = escalated_result.scalar()

    pending_result = await db.execute(
        select(func.count(HumanReviewQueue.id)).where(HumanReviewQueue.status == "pending")
    )
    pending = pending_result.scalar()

    avg_conf_result = await db.execute(select(func.avg(AuditLog.confidence)))
    avg_conf = avg_conf_result.scalar() or 0

    return {
        "total_decisions": total,
        "escalated_to_human": escalated,
        "pending_reviews": pending,
        "average_confidence": round(avg_conf, 3),
        "escalation_rate": round(escalated / total if total else 0, 3),
    }
