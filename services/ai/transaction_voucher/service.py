from functools import lru_cache
from pathlib import Path
from typing import Any

import joblib
import pandas as pd

MODEL_PATH = Path(__file__).resolve().parent.parent / "models" / "transaction_voucher_classifier.joblib"
REQUIRED_FEATURES = {
    "n_kopi", "n_non_kopi", "n_makanan_berat", "n_snack", "total",
    "jumlah_kelompok_berbeda", "rata2_harga_item",
}


@lru_cache(maxsize=1)
def load_artifact() -> dict[str, Any]:
    if not MODEL_PATH.is_file():
        raise FileNotFoundError("Transaction voucher model artifact is missing")
    artifact = joblib.load(MODEL_PATH)
    features = artifact.get("features")
    if not isinstance(features, list) or set(features) != REQUIRED_FEATURES:
        raise ValueError("Transaction voucher model feature metadata is invalid")
    if not callable(getattr(artifact.get("model"), "predict", None)):
        raise ValueError("Transaction voucher model is invalid")
    if not isinstance(artifact.get("voucher_recommendations"), dict):
        raise ValueError("Transaction voucher mapping is invalid")
    return artifact


def predict_voucher(payload: dict[str, int | float]) -> dict[str, int | float | str]:
    artifact = load_artifact()
    model = artifact["model"]
    features: list[str] = artifact["features"]
    voucher_map: dict[int, dict[str, str]] = artifact["voucher_recommendations"]
    X_input = pd.DataFrame([{feature: payload[feature] for feature in features}], columns=features)
    pred_cluster = int(model.predict(X_input)[0])
    confidence = float(model.predict_proba(X_input).max())
    rec = voucher_map[pred_cluster]
    return {
        "cluster_id": pred_cluster,
        "segment_name": rec["segment_name"],
        "confidence": round(confidence, 4),
        "voucher_title": rec["voucher_title"],
        "recommendation": rec["recommendation"],
        "reason": rec["reason"],
    }
