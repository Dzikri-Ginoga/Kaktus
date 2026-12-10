from typing import Any

import psycopg
import pytest
from fastapi.testclient import TestClient

from monitoring_summary.summarizer import SummaryResult


def test_monthly_summary_endpoint_success(
    client: TestClient,
    sample_metrics: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        "monitoring_summary.router.aggregate_monthly_monitoring",
        lambda month: sample_metrics,
    )
    monkeypatch.setattr(
        "monitoring_summary.router.generate_monthly_summary",
        lambda metrics: SummaryResult(
            month=metrics["period"]["month"],
            summary="Ringkasan bersih periode Desember 2026.",
            source="gemini",
            model_name="gemini-2.5-flash",
            fallback_reason=None,
        ),
    )

    response = client.post("/monitoring-summary/monthly", json={"month": "2026-12"})
    assert response.status_code == 200
    body = response.json()
    assert body["month"] == "2026-12"
    assert body["summary"] == "Ringkasan bersih periode Desember 2026."
    assert body["source"] == "gemini"
    assert body["model_name"] == "gemini-2.5-flash"
    assert body["fallback_reason"] is None
    assert body["metrics"]["overview"]["total_reports"] == 4


def test_monthly_summary_endpoint_accepts_empty_body(
    client: TestClient,
    sample_metrics: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    received: dict[str, Any] = {}

    def fake_aggregate(month: str | None) -> dict[str, Any]:
        received["month"] = month
        return sample_metrics

    monkeypatch.setattr(
        "monitoring_summary.router.aggregate_monthly_monitoring",
        fake_aggregate,
    )
    monkeypatch.setattr(
        "monitoring_summary.router.generate_monthly_summary",
        lambda metrics: SummaryResult(
            month="2026-11",
            summary="Belum ada data pada periode November 2026.",
            source="fallback",
            model_name="deterministic-template",
            fallback_reason="no_reports_in_period",
        ),
    )

    response = client.post("/monitoring-summary/monthly")
    assert response.status_code == 200
    assert received["month"] is None
    assert response.json()["source"] == "fallback"


def test_monthly_summary_endpoint_rejects_invalid_month(client: TestClient) -> None:
    response = client.post("/monitoring-summary/monthly", json={"month": "2026-99"})
    assert response.status_code == 400
    assert "YYYY-MM" in response.json()["detail"]


def test_monthly_summary_endpoint_returns_503_on_db_error(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def fail_db(month: str | None) -> dict[str, Any]:
        raise psycopg.OperationalError("connection refused")

    monkeypatch.setattr(
        "monitoring_summary.router.aggregate_monthly_monitoring",
        fail_db,
    )

    response = client.post("/monitoring-summary/monthly", json={"month": "2026-12"})
    assert response.status_code == 503
    assert "PostgreSQL" in response.json()["detail"]
