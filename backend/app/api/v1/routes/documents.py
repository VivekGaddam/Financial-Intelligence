from fastapi import APIRouter, Depends, UploadFile, File, Form, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import uuid, shutil, os

from app.models.base import get_db, Document
from app.core.rag.pipeline import rag_pipeline
from app.api.v1.routes.auth import get_current_user

router = APIRouter()
UPLOAD_DIR = "/tmp/fin-ai-uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)


@router.post("/upload")
async def upload_document(
    file: UploadFile = File(...),
    doc_type: str = Form("10-K"),
    company: str = Form("Unknown"),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    doc_id = str(uuid.uuid4())
    file_path = f"{UPLOAD_DIR}/{doc_id}_{file.filename}"

    with open(file_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    # Ingest into vector store
    ingest_result = await rag_pipeline.ingest_document(file_path, {
        "doc_type": doc_type,
        "company": company,
        "filename": file.filename,
        "document_id": doc_id,
    })

    doc = Document(
        id=uuid.UUID(doc_id),
        user_id=current_user.id,
        filename=file.filename,
        doc_type=doc_type,
        company=company,
        vector_ids=ingest_result.get("vector_ids", []),
        compliance_status="pending",
    )
    db.add(doc)
    await db.commit()

    return {"id": doc_id, "filename": file.filename, "chunks": ingest_result.get("chunk_count", 0)}


@router.get("")
async def list_documents(
    search: str = Query(""),
    doc_type: str = Query("all"),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    query = select(Document).where(Document.user_id == current_user.id)
    if doc_type != "all":
        query = query.where(Document.doc_type == doc_type)
    result = await db.execute(query)
    docs = result.scalars().all()

    return {
        "documents": [
            {
                "id": str(d.id),
                "filename": d.filename,
                "doc_type": d.doc_type,
                "company": d.company,
                "compliance_status": d.compliance_status,
                "uploaded_at": d.uploaded_at.isoformat() if d.uploaded_at else None,
            }
            for d in docs
            if not search or search.lower() in d.filename.lower() or search.lower() in (d.company or "").lower()
        ]
    }
