import logging

from fastapi import APIRouter, Depends, HTTPException

from auth import require_internal_key

from .schemas import TransactionPredictRequest, TransactionPredictResponse
from .service import predict_voucher

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/transaction-voucher", tags=["Transaction Voucher"])


@router.post("/predict", response_model=TransactionPredictResponse, dependencies=[Depends(require_internal_key)])
def predict_transaction_voucher(request: TransactionPredictRequest) -> TransactionPredictResponse:
    try:
        return predict_voucher(request.model_dump())
    except Exception as exc:
        logger.exception("Transaction voucher prediction failed")
        raise HTTPException(status_code=500, detail="Prediksi voucher gagal diproses.") from exc
