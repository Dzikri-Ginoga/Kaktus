from typing import Any, Literal

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel

from auth import require_internal_key

from .predictor import get_predictor

ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB

router = APIRouter(
    prefix="/room-cleanliness",
    tags=["Room Cleanliness"],
)


class RoomPredictionResponse(BaseModel):
    filename: str | None
    status: Literal["CLEAN", "MESSY", "MERAGUKAN"]
    prob_messy: float
    prob_clean: float
    latency_ms: float
    model_name: str


@router.get("/info", dependencies=[Depends(require_internal_key)])
def get_model_info() -> dict[str, Any]:
    predictor = get_predictor()
    return {
        "model_name": predictor.model_name,
        "onnx_file": predictor.meta["onnx_file"],
        "img_size": predictor.img_size,
        "thresholds": predictor.meta["thresholds"],
        "test_metrics": predictor.meta.get("test_metrics", {}),
    }


@router.post(
    "/predict",
    response_model=RoomPredictionResponse,
    dependencies=[Depends(require_internal_key)],
)
async def predict_room_cleanliness(file: UploadFile = File(...)) -> RoomPredictionResponse:
    if file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Format tidak didukung ({file.content_type}). Gunakan JPG, PNG, atau WEBP.",
        )

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="File gambar kosong.")
    if len(image_bytes) > MAX_FILE_SIZE_BYTES:
        raise HTTPException(status_code=413, detail="Ukuran file melebihi batas 10 MB.")

    predictor = get_predictor()
    try:
        result = await run_in_threadpool(predictor.predict_bytes, image_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return RoomPredictionResponse(filename=file.filename, **result)