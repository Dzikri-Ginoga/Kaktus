from fastapi import APIRouter, HTTPException
from .schemas import TransactionPredictRequest, TransactionPredictResponse
from .service import predict_voucher

router = APIRouter(prefix="/transaction-voucher", tags=["Transaction Voucher"])


@router.post("/predict", response_model=TransactionPredictResponse)
def predict_transaction_voucher(request: TransactionPredictRequest):
    try:
        return predict_voucher(request.model_dump())
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Gagal memprediksi voucher: {exc}") from exc
