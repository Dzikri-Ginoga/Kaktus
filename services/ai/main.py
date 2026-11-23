"""
Kaktus Coffee AI Microservice
Main FastAPI application entrypoint for AI & Data Science features.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="Kaktus Coffee AI Service",
    description="Microservice untuk rekomendasi kopi, peramalan okupansi, dan analisis kepatuhan",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "kaktus-coffee-ai",
        "version": "0.1.0"
    }
