from __future__ import annotations

import logging
from typing import Any, Literal

import psycopg
from fastapi import APIRouter, Body, Depends, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from auth import require_internal_key

from .aggregator import aggregate_monthly_monitoring
from .summarizer import generate_monthly_summary

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/monitoring-summary",
    tags=["Monitoring Summary"],
)


class MonthlySummaryRequest(BaseModel):
    month: str | None = Field(
        default=None,
        description=(
            "Periode bulan kalender format YYYY-MM dalam zona waktu Asia/Jakarta. "
            "Jika dikosongkan, otomatis menggunakan bulan kalender selesai terakhir."
        ),
        examples=["2026-12"],
    )


class MonthlySummaryResponse(BaseModel):
    month: str
    summary: str
    metrics: dict[str, Any]
    source: Literal["gemini", "fallback"]
    model_name: str
    fallback_reason: str | None = None


@router.post(
    "/monthly",
    response_model=MonthlySummaryResponse,
    dependencies=[Depends(require_internal_key)],
)
async def create_monthly_monitoring_summary(
    payload: MonthlySummaryRequest | None = Body(default=None),
) -> MonthlySummaryResponse:
    requested_month = payload.month if payload is not None else None

    try:
        metrics = await run_in_threadpool(aggregate_monthly_monitoring, requested_month)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except (RuntimeError, psycopg.Error) as exc:
        logger.exception("Failed to aggregate monthly monitoring metrics from PostgreSQL")
        raise HTTPException(
            status_code=503,
            detail="Gagal membaca data monitoring dari database.",
        ) from exc

    result = await run_in_threadpool(generate_monthly_summary, metrics)

    return MonthlySummaryResponse(
        month=result.month,
        summary=result.summary,
        metrics=metrics,
        source=result.source,
        model_name=result.model_name,
        fallback_reason=result.fallback_reason,
    )
