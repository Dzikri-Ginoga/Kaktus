import logging
import os
import secrets

from fastapi import APIRouter, Depends, Header, HTTPException

from .schemas import TransactionPredictRequest, TransactionPredictResponse
from .service import predict_voucher

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/transaction-voucher", tags=["Transaction Voucher"])


def require_internal_key(x_internal_api_key: str | None = Header(default=None)) -> None:
    expected = os.getenv("AI_INTERNAL_API_KEY", "")
    if not expected or not x_internal_api_key or not secrets.compare_digest(x_internal_api_key, expected):
        raise HTTPException(status_code=401, detail="Unauthorized")


@router.post("/predict", response_model=TransactionPredictResponse, dependencies=[Depends(require_internal_key)])
def predict_transaction_voucher(request: TransactionPredictRequest) -> TransactionPredictResponse:
    try:
        return predict_voucher(request.model_dump())
    except Exception as exc:
        logger.exception("Transaction voucher prediction failed")
        raise HTTPException(status_code=500, detail="Prediksi voucher gagal diproses.") from exc
