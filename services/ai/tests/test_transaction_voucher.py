import os
import unittest
from unittest.mock import patch

from fastapi import HTTPException

from transaction_voucher.router import predict_transaction_voucher, require_internal_key
from transaction_voucher.schemas import TransactionPredictRequest


VALID_PAYLOAD = {
    "n_kopi": 2,
    "n_non_kopi": 0,
    "n_makanan_berat": 1,
    "n_snack": 1,
    "total": 145000,
    "jumlah_kelompok_berbeda": 3,
    "rata2_harga_item": 36250,
}


class TransactionVoucherTests(unittest.TestCase):
    def test_prediction_success(self) -> None:
        expected = {
            "cluster_id": 2,
            "segment_name": "Heavy Meal (Makan Berat)",
            "confidence": 0.9,
            "voucher_title": "Voucher Paket Makan Berat",
            "recommendation": "Contoh",
            "reason": "Contoh",
        }
        with patch("transaction_voucher.router.predict_voucher", return_value=expected):
            response = predict_transaction_voucher(TransactionPredictRequest(**VALID_PAYLOAD))
        self.assertEqual(response["cluster_id"], 2)

    def test_invalid_input_rejected(self) -> None:
        payload = {**VALID_PAYLOAD, "n_kopi": -1}
        with self.assertRaises(Exception):
            TransactionPredictRequest(**payload)

    def test_internal_error_is_not_disclosed(self) -> None:
        with patch("transaction_voucher.router.predict_voucher", side_effect=RuntimeError("secret path")):
            with self.assertRaises(HTTPException) as context:
                predict_transaction_voucher(TransactionPredictRequest(**VALID_PAYLOAD))
        self.assertEqual(context.exception.status_code, 500)
        self.assertNotIn("secret path", str(context.exception.detail))

    def test_api_key_required(self) -> None:
        with patch.dict(os.environ, {"AI_INTERNAL_API_KEY": "internal-secret"}):
            with self.assertRaises(HTTPException) as context:
                require_internal_key("wrong")
        self.assertEqual(context.exception.status_code, 401)


if __name__ == "__main__":
    unittest.main()
