import io
from typing import Any

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from main import app


@pytest.fixture(scope="session")
def client() -> TestClient:
    """FastAPI TestClient dengan lifespan (preload ONNX sekali untuk seluruh sesi test)."""
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="session")
def sample_jpeg_bytes() -> bytes:
    """Gambar JPEG sintetis valid di memori untuk pengujian endpoint CV."""
    img = Image.new("RGB", (224, 224), color=(180, 165, 145))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    return buf.getvalue()


@pytest.fixture
def sample_metrics() -> dict[str, Any]:
    """Payload metrik bulanan deterministik contoh untuk unit test summarizer & router."""
    return {
        "period": {
            "month": "2026-12",
            "timezone": "Asia/Jakarta",
            "start_local": "2026-12-01T00:00:00+07:00",
            "end_local": "2027-01-01T00:00:00+07:00",
            "start_utc": "2026-11-30T17:00:00+00:00",
            "end_utc": "2026-12-31T17:00:00+00:00",
        },
        "has_data": True,
        "overview": {
            "total_reports": 4,
            "compliant_reports": 2,
            "non_compliant_reports": 2,
            "compliance_rate_pct": 50.0,
            "verified_reports": 1,
            "unverified_reports": 3,
            "manual_reports": 0,
            "unique_workers_reporting": 2,
            "unique_rooms_monitored": 2,
        },
        "shifts": {
            "total_shifts": 4,
            "shifts_with_report": 3,
            "shifts_without_report": 1,
            "shift_coverage_rate_pct": 75.0,
        },
        "validation_distribution": {
            "VALID": 3,
            "TANPA_JADWAL": 1,
            "BUKAN_PETUGAS": 0,
            "DI_LUAR_JAM": 0,
            "MERAGUKAN": 0,
        },
        "aspects": {
            "cleanliness": {
                "normal_value": "bersih",
                "normal_count": 3,
                "issue_count": 1,
                "distribution": {"bersih": 3, "perlu_dibersihkan": 1},
            },
            "furniture": {
                "normal_value": "rapi",
                "normal_count": 4,
                "issue_count": 0,
                "distribution": {"rapi": 4},
            },
            "outlets": {
                "normal_value": "normal",
                "normal_count": 3,
                "issue_count": 1,
                "distribution": {"normal": 3, "rusak": 1},
            },
            "ac": {
                "normal_value": "dingin",
                "normal_count": 4,
                "issue_count": 0,
                "distribution": {"dingin": 4},
            },
            "plants": {
                "normal_value": "segar",
                "normal_count": 4,
                "issue_count": 0,
                "distribution": {"segar": 4},
            },
        },
        "cv_summary": {
            "classified_reports": 3,
            "unclassified_reports": 1,
            "status_distribution": {"CLEAN": 1, "MERAGUKAN": 1, "MESSY": 1},
            "avg_prob_messy": 0.45,
            "max_prob_messy": 0.82,
        },
        "problematic_rooms": [
            {
                "room_name": "Grand Kaktus Room (GKR)",
                "total_reports": 2,
                "non_compliant_count": 2,
                "aspect_issues": {
                    "cleanliness:perlu_dibersihkan": 1,
                    "outlets:rusak": 1,
                },
                "cv_messy_count": 1,
                "cv_meragukan_count": 1,
                "severity_score": 11,
            }
        ],
        "notable_notes": [
            {
                "room_name": "Grand Kaktus Room (GKR)",
                "worker_name": "Raka Pratama",
                "validation_status": "VALID",
                "is_compliant": False,
                "ai_status": "MESSY",
                "notes": "Dua stop kontak di meja barat mati.",
                "admin_notes": None,
            }
        ],
    }
