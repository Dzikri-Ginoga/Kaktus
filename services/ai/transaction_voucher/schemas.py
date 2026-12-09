from pydantic import BaseModel, Field


class TransactionPredictRequest(BaseModel):
    n_kopi: int = Field(..., ge=0)
    n_non_kopi: int = Field(..., ge=0)
    n_makanan_berat: int = Field(..., ge=0)
    n_snack: int = Field(..., ge=0)
    total: float = Field(..., gt=0)
    jumlah_kelompok_berbeda: int = Field(..., ge=1)
    rata2_harga_item: float = Field(..., gt=0)


class TransactionPredictResponse(BaseModel):
    cluster_id: int
    segment_name: str
    confidence: float
    voucher_title: str
    recommendation: str
    reason: str
