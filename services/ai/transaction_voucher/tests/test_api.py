import numpy as np
from fastapi import FastAPI
from fastapi.testclient import TestClient

from transaction_voucher import service
from transaction_voucher.health import router as health_router
from transaction_voucher.router import require_internal_key, router as voucher_router


class FakeModel:
    def predict(self, _data):
        return [0]

    def predict_proba(self, _data):
        return np.array([[0.9, 0.1]])


def build_client(monkeypatch, *, fail_model=False, override_auth=True):
    artifact = {
        "model": FakeModel(),
        "features": [
            "n_kopi", "n_non_kopi", "n_makanan_berat", "n_snack", "total",
            "jumlah_kelompok_berbeda", "rata2_harga_item",
        ],
        "voucher_recommendations": {
            0: {
                "segment_name": "Test segment",
                "voucher_title": "Test voucher",
                "recommendation": "Test recommendation",
                "reason": "Test reason",
            }
        },
    }

    if fail_model:
        def load_artifact():
            raise RuntimeError("internal-model-secret")
    else:
        def load_artifact():
            return artifact

    monkeypatch.setattr(service, "load_artifact", load_artifact)
    monkeypatch.setattr("transaction_voucher.health.load_artifact", load_artifact)
    app = FastAPI()
    app.include_router(health_router)
    app.include_router(voucher_router)
    if override_auth:
        app.dependency_overrides[require_internal_key] = lambda: None
    return TestClient(app)


def test_health(monkeypatch):
    client = build_client(monkeypatch)
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_health_reports_unavailable_model(monkeypatch):
    client = build_client(monkeypatch, fail_model=True)
    response = client.get("/health")
    assert response.status_code == 503
    assert response.json()["status"] == "degraded"
    assert "internal-model-secret" not in response.text


def test_prediction_success(monkeypatch):
    client = build_client(monkeypatch)
    response = client.post("/transaction-voucher/predict", json={
        "n_kopi": 2,
        "n_non_kopi": 0,
        "n_makanan_berat": 1,
        "n_snack": 1,
        "total": 145000,
        "jumlah_kelompok_berbeda": 3,
        "rata2_harga_item": 36250,
    })
    assert response.status_code == 200
    assert response.json()["voucher_title"] == "Test voucher"


def test_invalid_input_returns_422(monkeypatch):
    client = build_client(monkeypatch)
    response = client.post("/transaction-voucher/predict", json={"n_kopi": -1})
    assert response.status_code == 422


def test_model_failure_hides_internal_detail(monkeypatch):
    client = build_client(monkeypatch, fail_model=True)
    response = client.post("/transaction-voucher/predict", json={
        "n_kopi": 2,
        "n_non_kopi": 0,
        "n_makanan_berat": 1,
        "n_snack": 1,
        "total": 145000,
        "jumlah_kelompok_berbeda": 3,
        "rata2_harga_item": 36250,
    })
    assert response.status_code == 500
    assert "internal-model-secret" not in response.text


def test_prediction_requires_authentication(monkeypatch):
    client = build_client(monkeypatch, override_auth=False)
    response = client.post("/transaction-voucher/predict", json={
        "n_kopi": 2,
        "n_non_kopi": 0,
        "n_makanan_berat": 1,
        "n_snack": 1,
        "total": 145000,
        "jumlah_kelompok_berbeda": 3,
        "rata2_harga_item": 36250,
    })
    assert response.status_code in (401, 403)
