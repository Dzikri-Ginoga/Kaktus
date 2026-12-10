import logging

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from .service import load_artifact

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/health", response_model=None)
def health_check() -> dict[str, str] | JSONResponse:
    try:
        load_artifact()
    except Exception:
        logger.exception("Transaction voucher model health check failed")
        return JSONResponse(
            status_code=503,
            content={"status": "degraded", "service": "kaktus-coffee-ai", "version": "0.1.0"},
        )
    return {"status": "ok"}
