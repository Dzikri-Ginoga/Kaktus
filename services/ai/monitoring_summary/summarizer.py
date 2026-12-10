"""
Prompting Google Gemini API & mekanisme fallback deterministik untuk ringkasan
evaluasi bulanan monitoring patroli worker Kaktus Coffee & Co-Working Space.
"""

from __future__ import annotations

import json
import logging
import os
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal

from dotenv import load_dotenv
from google import genai
from google.genai import types

ENV_PATH = Path(__file__).resolve().parents[1] / ".env"
load_dotenv(ENV_PATH, override=False)

logger = logging.getLogger(__name__)

DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"
DEFAULT_FALLBACK_MODEL = "gemini-2.5-flash"
DEFAULT_TIMEOUT_SECONDS = 20.0
PLACEHOLDER_API_KEYS = {"", "isi-api-key-gemini-anda", "your-api-key-here"}

INDONESIAN_MONTHS = {
    1: "Januari",
    2: "Februari",
    3: "Maret",
    4: "April",
    5: "Mei",
    6: "Juni",
    7: "Juli",
    8: "Agustus",
    9: "September",
    10: "Oktober",
    11: "November",
    12: "Desember",
}

ASPECT_LABELS = {
    "cleanliness": "kebersihan",
    "furniture": "kerapian furnitur",
    "outlets": "stop kontak",
    "ac": "AC",
    "plants": "tanaman",
}

SYSTEM_INSTRUCTION = """
Anda adalah analis operasional untuk manajemen Kaktus Coffee & Co-Working Space.
Tugas Anda adalah menyusun ringkasan evaluasi bulanan monitoring patroli kebersihan worker berdasarkan data metrik terverifikasi dalam JSON.

Aturan wajib:
1. Gunakan HANYA angka, status, nama ruangan, dan catatan yang ada di data JSON. Dilarang keras mengarang angka, persentase, nama ruangan, atau fakta baru.
2. Tulis dalam bahasa Indonesia yang profesional, lugas, dan mudah dibaca manajer operasional.
3. Susun menjadi 2 hingga 3 paragraf narasi yang mengalir utuh:
   - Paragraf pertama: ringkasan kepatuhan patroli, total laporan, cakupan shift terjadwal, dan ketepatan validasi jadwal.
   - Paragraf kedua: sorotan kondisi 5 aspek ruangan (kebersihan, furnitur, stop kontak, AC, tanaman), ruangan prioritas yang bermasalah, serta temuan klasifikasi Computer Vision (CLEAN, MERAGUKAN, MESSY, dan probabilitas berantakan).
   - Paragraf ketiga: rekomendasi tindak lanjut operasional yang konkret untuk bulan berikutnya berdasarkan temuan aktual.
4. FORMAT OUTPUT WAJIB TEKS POLOS (PLAIN TEXT):
   - DILARANG menggunakan simbol Markdown apa pun: jangan pakai tanda bintang (** atau *), pagar (###), underscore (_), backtick (`), daftar bullet (- atau *), atau penomoran daftar (1., 2.).
   - Pisahkan antar paragraf hanya dengan baris kosong.
   - Panjang ideal 120 sampai 220 kata agar ringkas dan rapi saat ditampilkan pada kartu dashboard admin.
""".strip()


@dataclass(frozen=True)
class SummaryResult:
    month: str
    summary: str
    source: Literal["gemini", "fallback"]
    model_name: str
    fallback_reason: str | None = None


def format_month_label(month: str) -> str:
    """Ubah '2026-12' menjadi 'Desember 2026'."""
    try:
        year_str, month_str = month.split("-")
        month_name = INDONESIAN_MONTHS.get(int(month_str), month_str)
        return f"{month_name} {year_str}"
    except ValueError:
        return month


def strip_markdown(text: str) -> str:
    """Bersihkan simbol Markdown yang mungkin masih terselip agar aman dirender di <p>."""
    cleaned = text.replace("\r\n", "\n").replace("\r", "\n")
    # Hapus heading markdown (#, ##, ###)
    cleaned = re.sub(r"^[ \t]{0,3}#{1,6}[ \t]+", "", cleaned, flags=re.MULTILINE)
    # Hapus bullet list atau numbered list di awal baris (tanpa memakan baris kosong)
    cleaned = re.sub(r"^[ \t]*[-*•][ \t]+", "", cleaned, flags=re.MULTILINE)
    cleaned = re.sub(r"^[ \t]*\d+[.)][ \t]+", "", cleaned, flags=re.MULTILINE)
    # Hapus bold/italic/code fences/inline code
    cleaned = cleaned.replace("```", "")
    cleaned = re.sub(r"\*\*(.+?)\*\*", r"\1", cleaned)
    cleaned = re.sub(r"__(.+?)__", r"\1", cleaned)
    cleaned = re.sub(r"(?<!\w)\*(.+?)\*(?!\w)", r"\1", cleaned)
    cleaned = re.sub(r"`([^`]+)`", r"\1", cleaned)
    cleaned = cleaned.replace("*", "")

    # Rapikan spasi dan pertahankan pemisah paragraf tunggal
    paragraphs = [
        re.sub(r"[ \t]+", " ", para).strip()
        for para in re.split(r"\n\s*\n", cleaned)
    ]
    paragraphs = [p.replace("\n", " ") for p in paragraphs if p]
    return "\n\n".join(paragraphs).strip()


def _build_prompt(metrics: dict[str, Any]) -> str:
    month = metrics["period"]["month"]
    month_label = format_month_label(month)
    payload_json = json.dumps(metrics, ensure_ascii=False, indent=2)
    return (
        f"Susun ringkasan evaluasi bulanan monitoring patroli worker Kaktus untuk periode "
        f"{month_label} ({month}) berdasarkan data metrik berikut.\n\n"
        f"DATA METRIK (JSON):\n{payload_json}"
    )


def build_fallback_summary(metrics: dict[str, Any]) -> str:
    """Susun ringkasan teks polos deterministik langsung dari angka metrik."""
    month = metrics["period"]["month"]
    month_label = format_month_label(month)
    overview = metrics["overview"]
    shifts = metrics["shifts"]
    validation = metrics["validation_distribution"]
    aspects = metrics["aspects"]
    cv = metrics["cv_summary"]
    problematic_rooms = metrics["problematic_rooms"]

    total_reports = overview["total_reports"]
    total_shifts = shifts["total_shifts"]

    if total_reports == 0:
        if total_shifts > 0:
            return (
                f"Pada periode {month_label} ({month}), tercatat {total_shifts} jadwal shift patroli "
                f"worker, namun belum ada laporan monitoring ruangan yang masuk. Manajemen disarankan "
                f"memastikan kepatuhan pelaporan patroli harian pada periode berikutnya."
            )
        return (
            f"Pada periode {month_label} ({month}), belum terdapat data jadwal shift maupun laporan "
            f"monitoring patroli worker yang tercatat di sistem."
        )

    compliant = overview["compliant_reports"]
    non_compliant = overview["non_compliant_reports"]
    compliance_pct = overview["compliance_rate_pct"]
    verified = overview["verified_reports"]
    unverified = overview["unverified_reports"]

    valid_count = validation.get("VALID", 0)
    non_valid_parts = [
        f"{status.replace('_', ' ').lower()} sebanyak {count}"
        for status, count in validation.items()
        if status != "VALID" and count > 0
    ]

    p1 = (
        f"Pada periode {month_label} ({month}), tercatat {total_reports} laporan monitoring patroli "
        f"dari {overview['unique_workers_reporting']} worker yang mencakup {overview['unique_rooms_monitored']} ruangan. "
        f"Sebanyak {compliant} laporan berstatus patuh ({compliance_pct}%) dan {non_compliant} laporan tidak patuh, "
        f"dengan {verified} laporan sudah diverifikasi admin serta {unverified} laporan masih menunggu verifikasi. "
    )
    if total_shifts > 0:
        p1 += (
            f"Dari {total_shifts} jadwal shift terdaftar, {shifts['shifts_with_report']} shift memiliki laporan "
            f"({shifts['shift_coverage_rate_pct']}%) dan {shifts['shifts_without_report']} shift belum dilengkapi laporan. "
        )
    if non_valid_parts:
        p1 += (
            f"Berdasarkan validasi jadwal, {valid_count} laporan berstatus valid, sementara ditemukan catatan "
            f"{', '.join(non_valid_parts)}."
        )
    else:
        p1 += f"Seluruh {valid_count} laporan telah sesuai dengan jadwal shift yang berlaku."

    issue_aspects = [
        f"{ASPECT_LABELS.get(key, key)} ({data['issue_count']} temuan)"
        for key, data in aspects.items()
        if data["issue_count"] > 0
    ]
    if issue_aspects:
        aspect_sentence = f"Temuan kendala pada lima aspek ruangan meliputi {', '.join(issue_aspects)}."
    else:
        aspect_sentence = "Seluruh lima aspek kondisi ruangan (kebersihan, furnitur, stop kontak, AC, dan tanaman) berada dalam kondisi normal."

    if problematic_rooms:
        top_rooms = ", ".join(r["room_name"] for r in problematic_rooms[:3])
        room_sentence = f" Ruangan yang paling memerlukan perhatian adalah {top_rooms}."
    else:
        room_sentence = ""

    cv_classified = cv["classified_reports"]
    if cv_classified > 0:
        cv_dist = cv["status_distribution"]
        cv_sentence = (
            f" Dari sisi analisis foto Computer Vision, {cv_classified} dari {total_reports} laporan terklasifikasi "
            f"dengan rincian {cv_dist.get('CLEAN', 0)} bersih (CLEAN), {cv_dist.get('MERAGUKAN', 0)} meragukan (MERAGUKAN), "
            f"dan {cv_dist.get('MESSY', 0)} berantakan (MESSY), dengan rata-rata probabilitas berantakan sebesar "
            f"{cv['avg_prob_messy']}."
        )
    else:
        cv_sentence = " Belum ada laporan pada periode ini yang memiliki hasil klasifikasi foto Computer Vision."

    p2 = f"{aspect_sentence}{room_sentence}{cv_sentence}"

    action_items: list[str] = []
    if problematic_rooms:
        action_items.append(
            f"prioritaskan inspeksi dan perbaikan fasilitas di {problematic_rooms[0]['room_name']}"
        )
    if non_valid_parts or shifts["shifts_without_report"] > 0:
        action_items.append("perketat kedisiplinan pelaporan sesuai shift dan ruangan tugas")
    if unverified > 0:
        action_items.append(f"selesaikan verifikasi admin terhadap {unverified} laporan yang masih tertunda")
    if cv["status_distribution"].get("MERAGUKAN", 0) > 0 or cv["status_distribution"].get("MESSY", 0) > 0:
        action_items.append("lakukan audit foto pada temuan berstatus MERAGUKAN dan MESSY")

    if action_items:
        p3 = (
            "Sebagai tindak lanjut operasional bulan berikutnya, manajemen disarankan untuk "
            + "; ".join(action_items)
            + "."
        )
    else:
        p3 = (
            "Kinerja patroli pada periode ini berjalan baik; pertahankan konsistensi jadwal pemeriksaan "
            "serta standar kebersihan di seluruh ruangan pada bulan berikutnya."
        )

    return strip_markdown(f"{p1}\n\n{p2}\n\n{p3}")


def _get_timeout_seconds() -> float:
    raw = (os.getenv("GEMINI_TIMEOUT_SECONDS") or "").strip()
    try:
        value = float(raw)
        return value if value > 0 else DEFAULT_TIMEOUT_SECONDS
    except ValueError:
        return DEFAULT_TIMEOUT_SECONDS


def generate_monthly_summary(metrics: dict[str, Any]) -> SummaryResult:
    """
    Hasilkan ringkasan narasi bulanan menggunakan Google Gemini API dengan fallback
    deterministik jika data kosong, API key belum diisi, timeout, atau terkena limit/503.
    """
    month = metrics["period"]["month"]
    model_name = (os.getenv("GEMINI_MODEL") or DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL

    if metrics["overview"]["total_reports"] == 0:
        return SummaryResult(
            month=month,
            summary=build_fallback_summary(metrics),
            source="fallback",
            model_name="deterministic-template",
            fallback_reason="no_reports_in_period",
        )

    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if api_key in PLACEHOLDER_API_KEYS:
        logger.warning("GEMINI_API_KEY belum dikonfigurasi; menggunakan ringkasan fallback.")
        return SummaryResult(
            month=month,
            summary=build_fallback_summary(metrics),
            source="fallback",
            model_name="deterministic-template",
            fallback_reason="missing_api_key",
        )

    timeout_ms = int(_get_timeout_seconds() * 1000)
    prompt = _build_prompt(metrics)
    fallback_model = (os.getenv("GEMINI_FALLBACK_MODEL") or DEFAULT_FALLBACK_MODEL).strip()

    candidate_models = [model_name]
    if fallback_model and fallback_model != model_name:
        candidate_models.append(fallback_model)

    client = genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(timeout=timeout_ms),
    )

    last_reason: str | None = None
    for candidate in candidate_models:
        try:
            response = client.models.generate_content(
                model=candidate,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=SYSTEM_INSTRUCTION,
                    temperature=0.2,
                ),
            )
            raw_text = (response.text or "").strip()
            cleaned_text = strip_markdown(raw_text)
            if not cleaned_text:
                raise ValueError("Gemini mengembalikan respons teks kosong.")

            return SummaryResult(
                month=month,
                summary=cleaned_text,
                source="gemini",
                model_name=candidate,
                fallback_reason=None,
            )
        except Exception as exc:
            last_reason = f"{candidate}: {type(exc).__name__}: {str(exc)[:180]}"
            logger.warning(
                "Gagal memanggil Gemini (%s) untuk periode %s. Detail: %s",
                candidate,
                month,
                last_reason,
            )

    return SummaryResult(
        month=month,
        summary=build_fallback_summary(metrics),
        source="fallback",
        model_name=model_name,
        fallback_reason=last_reason,
    )
