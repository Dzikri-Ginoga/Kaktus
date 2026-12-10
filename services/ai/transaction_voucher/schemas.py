from pydantic import BaseModel, ConfigDict, Field


class TransactionPredictRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    n_kopi: int = Field(..., ge=0)
    n_non_kopi: int = Field(..., ge=0)
    n_makanan_berat: int = Field(..., ge=0)
    n_snack: int = Field(..., ge=0)
    total: float = Field(..., gt=0, allow_inf_nan=False)
    jumlah_kelompok_berbeda: int = Field(..., ge=1)
    rata2_harga_item: float = Field(..., gt=0, allow_inf_nan=False)


class TransactionPredictResponse(BaseModel):
    cluster_id: int
    segment_name: str
    confidence: float
    voucher_title: str
    recommendation: str
    reason: str
