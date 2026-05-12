# backend/app/api/v1/routes/risk.py
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from app.core.agents.risk_scoring import risk_engine, anomaly_detector
from app.api.v1.routes.auth import get_current_user

router = APIRouter()

class RiskScoreRequest(BaseModel):
    features: dict

class TransactionRequest(BaseModel):
    id: str
    amount: float
    price: float
    quantity: float
    symbol: str
    timestamp: str

@router.post("/score")
async def score_risk(req: RiskScoreRequest, current_user=Depends(get_current_user)):
    return risk_engine.score(req.features)

@router.post("/anomaly")
async def check_anomaly(tx: TransactionRequest, current_user=Depends(get_current_user)):
    return anomaly_detector.add_transaction(tx.dict())
