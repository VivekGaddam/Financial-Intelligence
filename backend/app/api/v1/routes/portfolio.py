from fastapi import APIRouter, Depends
from app.api.v1.routes.auth import get_current_user

router = APIRouter()

@router.get("/")
async def get_portfolio(current_user=Depends(get_current_user)):
    return {"message": "Portfolio endpoint", "user_id": str(current_user.id)}
