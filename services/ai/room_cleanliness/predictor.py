import io
import json
import os
import time
from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps, UnidentifiedImageError


class RoomCleanlinessPredictor:
    def __init__(self, models_dir: Path | None = None) -> None:
        # Mengarah ke services/ai/models/ secara otomatis
        service_root = Path(__file__).resolve().parent.parent
        self.models_dir = models_dir or (service_root / "models")
        meta_path = self.models_dir / "model_metadata.json"

        if not meta_path.is_file():
            raise FileNotFoundError(f"Metadata model tidak ditemukan di: {meta_path}")

        with open(meta_path, "r", encoding="utf-8") as f:
            self.meta: dict[str, Any] = json.load(f)

        onnx_path = self.models_dir / self.meta["onnx_file"]
        if not onnx_path.is_file():
            raise FileNotFoundError(f"File ONNX tidak ditemukan di: {onnx_path}")

        sess_opts = ort.SessionOptions()
        sess_opts.intra_op_num_threads = int(os.getenv("ORT_THREADS", "2"))

        self.session = ort.InferenceSession(
            str(onnx_path),
            sess_options=sess_opts,
            providers=["CPUExecutionProvider"],
        )

        self.model_name: str = self.meta["model_name"]
        self.img_size: int = int(self.meta["img_size"])
        self.input_name: str = self.meta["input_name"]
        self.output_name: str = self.meta["output_name"]
        self.low_th: float = float(self.meta["thresholds"]["clean_below"])
        self.high_th: float = float(self.meta["thresholds"]["messy_at_or_above"])

    def predict_bytes(self, image_bytes: bytes) -> dict[str, Any]:
        t0 = time.perf_counter()

        try:
            with Image.open(io.BytesIO(image_bytes)) as im:
                im = ImageOps.exif_transpose(im).convert("RGB")
                im_resized = im.resize(
                    (self.img_size, self.img_size),
                    Image.Resampling.BILINEAR,
                )
        except (UnidentifiedImageError, OSError) as exc:
            raise ValueError("File yang diunggah bukan gambar yang valid atau rusak.") from exc

        arr = np.expand_dims(np.asarray(im_resized, dtype=np.float32), axis=0)
        prob_messy = float(
            self.session.run([self.output_name], {self.input_name: arr})[0].ravel()[0]
        )
        elapsed_ms = (time.perf_counter() - t0) * 1000.0

        if prob_messy >= self.high_th:
            status = "MESSY"
        elif prob_messy < self.low_th:
            status = "CLEAN"
        else:
            status = "MERAGUKAN"

        return {
            "status": status,
            "prob_messy": round(prob_messy, 4),
            "prob_clean": round(1.0 - prob_messy, 4),
            "latency_ms": round(elapsed_ms, 2),
            "model_name": self.model_name,
        }


@lru_cache(maxsize=1)
def get_predictor() -> RoomCleanlinessPredictor:
    return RoomCleanlinessPredictor()