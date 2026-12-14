from datetime import datetime, timezone

import pytest

from monitoring_summary.aggregator import (
    _sanitize_postgres_url,
    aggregate_monthly_monitoring,
    resolve_month_window,
)


def test_resolve_month_window_default_previous_month_wib() -> None:
    # 2026-12-08 10:00 WIB == 2026-12-08 03:00 UTC -> bulan selesai terakhir: 2026-11
    ref_utc = datetime(2026, 12, 8, 3, 0, 0, tzinfo=timezone.utc)
    window = resolve_month_window(month=None, tz_name="Asia/Jakarta", now_utc=ref_utc)

    assert window.month == "2026-11"
    assert window.timezone == "Asia/Jakarta"
    assert window.start_local.isoformat() == "2026-11-01T00:00:00+07:00"
    assert window.end_local.isoformat() == "2026-12-01T00:00:00+07:00"
    assert window.start_utc.isoformat() == "2026-10-31T17:00:00+00:00"
    assert window.end_utc.isoformat() == "2026-11-30T17:00:00+00:00"


def test_resolve_month_window_year_rollover_january_wib() -> None:
    # 2026-01-01 01:00 WIB == 2025-12-31 18:00 UTC -> bulan selesai terakhir: 2025-12
    ref_utc = datetime(2025, 12, 31, 18, 0, 0, tzinfo=timezone.utc)
    window = resolve_month_window(month=None, tz_name="Asia/Jakarta", now_utc=ref_utc)

    assert window.month == "2025-12"
    assert window.start_local.isoformat() == "2025-12-01T00:00:00+07:00"
    assert window.end_local.isoformat() == "2026-01-01T00:00:00+07:00"


@pytest.mark.parametrize("bad_month", ["2026-00", "2026-13", "26-12", "2026/12", "invalid"])
def test_resolve_month_window_rejects_invalid_format(bad_month: str) -> None:
    with pytest.raises(ValueError, match="YYYY-MM"):
        resolve_month_window(month=bad_month)


def test_sanitize_postgres_url_strips_prisma_schema_param() -> None:
    raw = "postgresql://analytics_ro:secret@127.0.0.1:5432/kaktus_coffee_db?schema=public&pgbouncer=true&connection_limit=5&sslmode=disable"
    sanitized = _sanitize_postgres_url(raw)
    assert "schema=" not in sanitized
    assert "pgbouncer=" not in sanitized
    assert "connection_limit=" not in sanitized
    assert "sslmode=disable" in sanitized


def test_aggregate_monthly_monitoring_computes_deterministic_metrics(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake_reports = [
        {
            "id": "r1",
            "workerId": "w1",
            "worker_name": "Bima Satrio",
            "shiftId": "s1",
            "roomId": "rm1",
            "room_name": "Saguaro Room",
            "cleanlinessStatus": "bersih",
            "furnitureStatus": "rapi",
            "outletsStatus": "normal",
            "acStatus": "dingin",
            "plantsStatus": "segar",
            "isCompliant": True,
            "validationStatus": "VALID",
            "viaManual": False,
            "verifiedAt": datetime(2026, 12, 5, 9, 0, tzinfo=timezone.utc),
            "aiStatus": "CLEAN",
            "aiProbMessy": 0.08,
            "aiModelName": "kaktus_efficientnetv2b0",
            "notes": "Semua aman.",
            "adminNotes": "Terverifikasi.",
            "createdAt": datetime(2026, 12, 5, 7, 0, tzinfo=timezone.utc),
        },
        {
            "id": "r2",
            "workerId": "w2",
            "worker_name": "Raka Pratama",
            "shiftId": "s2",
            "roomId": "rm2",
            "room_name": "Grand Kaktus Room",
            "cleanlinessStatus": "perlu_dibersihkan",
            "furnitureStatus": "perlu_dirapikan",
            "outletsStatus": "rusak",
            "acStatus": "tidak_dingin",
            "plantsStatus": "perlu_perawatan",
            "isCompliant": False,
            "validationStatus": "MERAGUKAN",
            "viaManual": True,
            "verifiedAt": None,
            "aiStatus": "MESSY",
            "aiProbMessy": 0.84,
            "aiModelName": "kaktus_efficientnetv2b0",
            "notes": "Meja berantakan dan AC kurang dingin.",
            "adminNotes": None,
            "createdAt": datetime(2026, 12, 6, 10, 0, tzinfo=timezone.utc),
        },
    ]
    fake_shifts = [
        {"id": "s1", "has_report": True},
        {"id": "s2", "has_report": True},
        {"id": "s3", "has_report": False},
        {"id": "s4", "has_report": False},
    ]

    monkeypatch.setattr(
        "monitoring_summary.aggregator._fetch_month_rows",
        lambda window: (fake_reports, fake_shifts),
    )

    metrics = aggregate_monthly_monitoring(month="2026-12", tz_name="Asia/Jakarta")

    assert metrics["period"]["month"] == "2026-12"
    assert metrics["has_data"] is True
    assert metrics["overview"]["total_reports"] == 2
    assert metrics["overview"]["compliant_reports"] == 1
    assert metrics["overview"]["non_compliant_reports"] == 1
    assert metrics["overview"]["compliance_rate_pct"] == 50.0
    assert metrics["overview"]["verified_reports"] == 1
    assert metrics["overview"]["manual_reports"] == 1
    assert metrics["shifts"]["total_shifts"] == 4
    assert metrics["shifts"]["shifts_with_report"] == 2
    assert metrics["shifts"]["shift_coverage_rate_pct"] == 50.0
    assert metrics["validation_distribution"]["VALID"] == 1
    assert metrics["validation_distribution"]["MERAGUKAN"] == 1
    assert metrics["aspects"]["cleanliness"]["issue_count"] == 1
    assert metrics["aspects"]["outlets"]["issue_count"] == 1
    assert metrics["cv_summary"]["classified_reports"] == 2
    assert metrics["cv_summary"]["status_distribution"] == {
        "CLEAN": 1,
        "MERAGUKAN": 0,
        "MESSY": 1,
    }
    assert metrics["cv_summary"]["avg_prob_messy"] == 0.46
    assert metrics["cv_summary"]["max_prob_messy"] == 0.84
    assert metrics["problematic_rooms"][0]["room_name"] == "Grand Kaktus Room"
    assert len(metrics["notable_notes"]) == 2


def test_aggregate_monthly_monitoring_empty_month(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        "monitoring_summary.aggregator._fetch_month_rows",
        lambda window: ([], []),
    )

    metrics = aggregate_monthly_monitoring(month="2026-11")
    assert metrics["has_data"] is False
    assert metrics["overview"]["total_reports"] == 0
    assert metrics["overview"]["compliance_rate_pct"] is None
    assert metrics["shifts"]["shift_coverage_rate_pct"] is None
    assert metrics["cv_summary"]["avg_prob_messy"] is None
    assert metrics["problematic_rooms"] == []
