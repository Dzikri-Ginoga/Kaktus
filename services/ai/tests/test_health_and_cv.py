import pytest
from fastapi.testclient import TestClient


def test_health_check(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "healthy"
    assert body["service"] == "kaktus-coffee-ai"
    assert body["models"] == {
        "room_cleanliness": "ok",
        "transaction_voucher": "ok",
    }


def test_room_cleanliness_info(client: TestClient) -> None:
    response = client.get("/room-cleanliness/info")
    assert response.status_code == 200
    body = response.json()
    assert body["model_name"]
    assert body["img_size"] > 0
    assert "clean_below" in body["thresholds"]
    assert "messy_at_or_above" in body["thresholds"]


def test_room_cleanliness_predict_valid_jpeg(
    client: TestClient,
    sample_jpeg_bytes: bytes,
) -> None:
    response = client.post(
        "/room-cleanliness/predict",
        files={"file": ("patrol.jpg", sample_jpeg_bytes, "image/jpeg")},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["filename"] == "patrol.jpg"
    assert body["status"] in {"CLEAN", "MERAGUKAN", "MESSY"}
    assert 0.0 <= body["prob_messy"] <= 1.0
    assert 0.0 <= body["prob_clean"] <= 1.0
    assert body["prob_messy"] + body["prob_clean"] == pytest.approx(1.0, abs=1e-3)
    assert body["latency_ms"] >= 0.0
    assert body["model_name"]


def test_room_cleanliness_predict_rejects_unsupported_mime(client: TestClient) -> None:
    response = client.post(
        "/room-cleanliness/predict",
        files={"file": ("notes.txt", b"bukan gambar", "text/plain")},
    )
    assert response.status_code == 400


def test_room_cleanliness_predict_rejects_empty_file(client: TestClient) -> None:
    response = client.post(
        "/room-cleanliness/predict",
        files={"file": ("empty.jpg", b"", "image/jpeg")},
    )
    assert response.status_code == 400


def test_room_cleanliness_predict_rejects_corrupted_image(client: TestClient) -> None:
    response = client.post(
        "/room-cleanliness/predict",
        files={"file": ("corrupt.jpg", b"not-a-real-jpeg-binary", "image/jpeg")},
    )
    assert response.status_code == 400


def test_room_cleanliness_predict_rejects_oversized_file(client: TestClient) -> None:
    oversized = b"\xff" * (10 * 1024 * 1024 + 1)
    response = client.post(
        "/room-cleanliness/predict",
        files={"file": ("huge.jpg", oversized, "image/jpeg")},
    )
    assert response.status_code == 413
