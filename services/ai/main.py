"""
Kaktus Coffee AI Microservice
Main FastAPI application entrypoint for AI & Data Science features.
"""

from contextlib import asynccontextmanager
import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

load_dotenv(Path(__file__).resolve().parent / ".env", override=False)
from monitoring_summary.router import router as monitoring_summary_router
from room_cleanliness.predictor import get_predictor
from room_cleanliness.router import router as room_cleanliness_router
from transaction_voucher.router import router as transaction_voucher_router
from transaction_voucher.service import load_artifact as load_transaction_voucher_artifact

@asynccontextmanager
async def lifespan(app: FastAPI):
    get_predictor()
    load_transaction_voucher_artifact()
    yield


app = FastAPI(
    title="Kaktus Coffee AI Service",
    description="Microservice untuk rekomendasi kopi, peramalan okupansi, klasifikasi kerapian ruangan, dan ringkasan monitoring bulanan",
    version="0.1.0",
    lifespan=lifespan,
)

cors_origins_raw = os.getenv("CORS_ALLOW_ORIGINS", "http://localhost:3000")
cors_origins = [origin.strip() for origin in cors_origins_raw.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins or ["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(room_cleanliness_router)
app.include_router(monitoring_summary_router)
app.include_router(transaction_voucher_router)


@app.get("/health", response_model=None)
def health_check():
    models_status: dict[str, str] = {}
    degraded = False

    try:
        get_predictor()
        models_status["room_cleanliness"] = "ok"
    except Exception:
        models_status["room_cleanliness"] = "unavailable"
        degraded = True

    try:
        load_transaction_voucher_artifact()
        models_status["transaction_voucher"] = "ok"
    except Exception:
        models_status["transaction_voucher"] = "unavailable"
        degraded = True

    payload = {
        "status": "degraded" if degraded else "healthy",
        "service": "kaktus-coffee-ai",
        "version": "0.1.0",
        "models": models_status,
    }
    if degraded:
        return JSONResponse(status_code=503, content=payload)
    return payload
