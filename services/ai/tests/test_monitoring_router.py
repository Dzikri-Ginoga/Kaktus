from typing import Any

import psycopg
import pytest
from fastapi.testclient import TestClient

from monitoring_summary.summarizer import SummaryResult


TEST_API_KEY = "test-internal-ai-key"


def test_monthly_summary_requires_internal_key(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("AI_INTERNAL_API_KEY", TEST_API_KEY)
    response = client.post("/monitoring-summary/monthly", json={"month": "2026-12"})
    assert response.status_code == 401


def test_monthly_summary_endpoint_success(
    client: TestClient,
    sample_metrics: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("AI_INTERNAL_API_KEY", TEST_API_KEY)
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

    response = client.post(
        "/monitoring-summary/monthly",
        headers={"X-Internal-Api-Key": TEST_API_KEY},
        json={"month": "2026-12"},
    )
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
    monkeypatch.setenv("AI_INTERNAL_API_KEY", TEST_API_KEY)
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

    response = client.post(
        "/monitoring-summary/monthly",
        headers={"X-Internal-Api-Key": TEST_API_KEY},
    )
    assert response.status_code == 200
    assert received["month"] is None
    assert response.json()["source"] == "fallback"


def test_monthly_summary_endpoint_rejects_invalid_month(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("AI_INTERNAL_API_KEY", TEST_API_KEY)
    response = client.post(
        "/monitoring-summary/monthly",
        headers={"X-Internal-Api-Key": TEST_API_KEY},
        json={"month": "2026-99"},
    )
    assert response.status_code == 400
    assert "YYYY-MM" in response.json()["detail"]


def test_monthly_summary_endpoint_returns_503_on_db_error(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("AI_INTERNAL_API_KEY", TEST_API_KEY)

    def fail_db(month: str | None) -> dict[str, Any]:
        raise psycopg.OperationalError("connection refused")

    monkeypatch.setattr(
        "monitoring_summary.router.aggregate_monthly_monitoring",
        fail_db,
    )

    response = client.post(
        "/monitoring-summary/monthly",
        headers={"X-Internal-Api-Key": TEST_API_KEY},
        json={"month": "2026-12"},
    )
    assert response.status_code == 503
    assert "database" in response.json()["detail"].lower()
    assert "connection refused" not in response.json()["detail"]
