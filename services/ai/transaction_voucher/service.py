from functools import lru_cache
from pathlib import Path
import joblib
import pandas as pd

MODEL_PATH = Path(__file__).resolve().parent.parent / "models" / "transaction_voucher_classifier.joblib"


@lru_cache(maxsize=1)
def load_artifact() -> dict:
    if not MODEL_PATH.exists():
        raise FileNotFoundError(f"Artefak model tidak ditemukan di: {MODEL_PATH}")
    return joblib.load(MODEL_PATH)


def predict_voucher(payload: dict) -> dict:
    artifact = load_artifact()
    model = artifact["model"]
    features = artifact["features"]
    voucher_map = artifact["voucher_recommendations"]

    X_input = pd.DataFrame([payload])[features]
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
