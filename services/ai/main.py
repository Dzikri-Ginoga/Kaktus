"""
Kaktus Coffee AI Microservice
Main FastAPI application entrypoint for AI & Data Science features.
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from room_cleanliness.predictor import get_predictor
from room_cleanliness.router import router as room_cleanliness_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Preload model ONNX saat startup agar request pertama langsung cepat
    get_predictor()
    yield


app = FastAPI(
    title="Kaktus Coffee AI Service",
    description="Microservice untuk rekomendasi kopi, peramalan okupansi, dan analisis kepatuhan",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(room_cleanliness_router)


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "kaktus-coffee-ai",
        "version": "0.1.0",
    }