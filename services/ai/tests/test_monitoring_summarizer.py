from copy import deepcopy
from types import SimpleNamespace
from typing import Any

import pytest

from monitoring_summary.summarizer import (
    generate_monthly_summary,
    strip_markdown,
)


def test_strip_markdown_removes_formatting_and_keeps_paragraphs() -> None:
    raw = (
        "### Ringkasan Bulanan\n"
        "Tercatat **4 laporan** dengan `50%` kepatuhan.\n\n"
        "- Temuan pertama di *Grand Kaktus Room*.\n"
        "1. Perbaiki stop kontak."
    )
    cleaned = strip_markdown(raw)
    for forbidden in ("###", "**", "*", "`", "- ", "1. "):
        assert forbidden not in cleaned
    assert "\n\n" in cleaned
    assert "4 laporan" in cleaned
    assert "Grand Kaktus Room" in cleaned


def test_generate_summary_skips_llm_when_no_reports(
    sample_metrics: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    empty_metrics = deepcopy(sample_metrics)
    empty_metrics["has_data"] = False
    empty_metrics["overview"]["total_reports"] = 0
    empty_metrics["shifts"]["total_shifts"] = 0

    def fail_if_called(*args: Any, **kwargs: Any) -> Any:
        raise AssertionError("Gemini client tidak boleh dipanggil saat total_reports == 0")

    monkeypatch.setattr("monitoring_summary.summarizer.genai.Client", fail_if_called)

    result = generate_monthly_summary(empty_metrics)
    assert result.source == "fallback"
    assert result.fallback_reason == "no_reports_in_period"
    assert "belum terdapat data" in result.summary.lower()


def test_generate_summary_falls_back_when_api_key_missing(
    sample_metrics: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "isi-api-key-gemini-anda")

    result = generate_monthly_summary(sample_metrics)
    assert result.source == "fallback"
    assert result.fallback_reason == "missing_api_key"
    assert "4 laporan" in result.summary
    assert "**" not in result.summary


def test_generate_summary_success_and_strips_markdown(
    sample_metrics: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "test-fake-key")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-2.5-flash")

    class FakeModels:
        def generate_content(self, model: str, contents: str, config: Any) -> Any:
            return SimpleNamespace(
                text="### Evaluasi\n**Periode Desember 2026** mencatat 4 laporan.\n\n- Tindak lanjut di Grand Kaktus Room."
            )

    monkeypatch.setattr(
        "monitoring_summary.summarizer.genai.Client",
        lambda **kwargs: SimpleNamespace(models=FakeModels()),
    )

    result = generate_monthly_summary(sample_metrics)
    assert result.source == "gemini"
    assert result.model_name == "gemini-2.5-flash"
    assert result.fallback_reason is None
    assert "**" not in result.summary
    assert "###" not in result.summary
    assert "Periode Desember 2026" in result.summary


def test_generate_summary_uses_fallback_model_on_primary_error(
    sample_metrics: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "test-fake-key")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-4-hydrogen")
    monkeypatch.setenv("GEMINI_FALLBACK_MODEL", "gemini-2.5-flash")

    called_models: list[str] = []

    class FakeModels:
        def generate_content(self, model: str, contents: str, config: Any) -> Any:
            called_models.append(model)
            if model == "gemini-4-hydrogen":
                raise RuntimeError("503 UNAVAILABLE")
            return SimpleNamespace(text="Ringkasan berhasil dibuat oleh model cadangan.")

    monkeypatch.setattr(
        "monitoring_summary.summarizer.genai.Client",
        lambda **kwargs: SimpleNamespace(models=FakeModels()),
    )

    result = generate_monthly_summary(sample_metrics)
    assert called_models == ["gemini-4-hydrogen", "gemini-2.5-flash"]
    assert result.source == "gemini"
    assert result.model_name == "gemini-2.5-flash"
    assert result.fallback_reason is None


def test_generate_summary_falls_back_to_template_when_all_models_fail(
    sample_metrics: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "test-fake-key")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-4-hydrogen")
    monkeypatch.setenv("GEMINI_FALLBACK_MODEL", "gemini-2.5-flash")

    class AlwaysFailModels:
        def generate_content(self, model: str, contents: str, config: Any) -> Any:
            raise RuntimeError("503 UNAVAILABLE")

    monkeypatch.setattr(
        "monitoring_summary.summarizer.genai.Client",
        lambda **kwargs: SimpleNamespace(models=AlwaysFailModels()),
    )

    result = generate_monthly_summary(sample_metrics)
    assert result.source == "fallback"
    assert result.fallback_reason is not None
    assert "503 UNAVAILABLE" in result.fallback_reason
    assert "Grand Kaktus Room (GKR)" in result.summary
    assert "**" not in result.summary
