"""
Koneksi PostgreSQL read-only (analytics_ro) & agregasi metrik monitoring bulanan.

Seluruh angka statistik dihitung secara deterministik dari PostgreSQL sebelum
dikirim ke LLM agar narasi yang dihasilkan bebas halusinasi.
"""

from __future__ import annotations

import os
import re
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from zoneinfo import ZoneInfo

import psycopg
from dotenv import load_dotenv
from psycopg.rows import dict_row

ENV_PATH = Path(__file__).resolve().parents[1] / ".env"
load_dotenv(ENV_PATH, override=False)

DEFAULT_TIMEZONE = "Asia/Jakarta"
MONTH_PATTERN = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")

VALIDATION_STATUSES = (
    "VALID",
    "TANPA_JADWAL",
    "BUKAN_PETUGAS",
    "DI_LUAR_JAM",
    "MERAGUKAN",
)

CV_STATUSES = ("CLEAN", "MERAGUKAN", "MESSY")

ASPECT_CONFIG: dict[str, tuple[str, str]] = {
    "cleanliness": ("cleanlinessStatus", "bersih"),
    "furniture": ("furnitureStatus", "rapi"),
    "outlets": ("outletsStatus", "normal"),
    "ac": ("acStatus", "dingin"),
    "plants": ("plantsStatus", "segar"),
}


@dataclass(frozen=True)
class MonthWindow:
    month: str
    timezone: str
    start_local: datetime
    end_local: datetime
    start_utc: datetime
    end_utc: datetime


def _get_timezone_name(tz_name: str | None = None) -> str:
    return (tz_name or os.getenv("APP_TIMEZONE") or DEFAULT_TIMEZONE).strip()


_PRISMA_ONLY_QUERY_PARAMS = {"schema", "pgbouncer", "connection_limit", "pool_timeout"}


def _sanitize_postgres_url(url: str) -> str:
    """Hapus parameter query khusus Prisma agar kompatibel dengan psycopg & Supavisor."""
    parts = urlsplit(url)
    if not parts.query:
        return url
    filtered_params = [
        (k, v)
        for k, v in parse_qsl(parts.query, keep_blank_values=True)
        if k.lower() not in _PRISMA_ONLY_QUERY_PARAMS
    ]
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(filtered_params), parts.fragment))


def get_analytics_database_url() -> str:
    raw_url = (os.getenv("ANALYTICS_DATABASE_URL") or os.getenv("DATABASE_URL") or "").strip()
    if not raw_url:
        raise RuntimeError(
            "ANALYTICS_DATABASE_URL belum dikonfigurasi. Periksa file services/ai/.env."
        )
    return _sanitize_postgres_url(raw_url)


def resolve_month_window(
    month: str | None = None,
    tz_name: str | None = None,
    now_utc: datetime | None = None,
) -> MonthWindow:
    """
    Konversi string 'YYYY-MM' menjadi rentang [start_utc, end_utc) untuk 1 bulan kalender WIB.

    Jika `month` tidak diisi, otomatis memilih bulan kalender selesai terakhir pada zona waktu
    operasional (menyamai logika getAdminAnalytics() di apps/web).
    """
    resolved_tz_name = _get_timezone_name(tz_name)
    tz = ZoneInfo(resolved_tz_name)

    if month is None or not month.strip():
        reference_utc = now_utc or datetime.now(timezone.utc)
        local_now = reference_utc.astimezone(tz)
        if local_now.month == 1:
            year, month_num = local_now.year - 1, 12
        else:
            year, month_num = local_now.year, local_now.month - 1
        month_str = f"{year:04d}-{month_num:02d}"
    else:
        month_str = month.strip()
        if not MONTH_PATTERN.match(month_str):
            raise ValueError("Format parameter 'month' harus YYYY-MM (contoh: 2026-12).")
        year_str, month_num_str = month_str.split("-")
        year, month_num = int(year_str), int(month_num_str)

    start_local = datetime(year, month_num, 1, 0, 0, 0, tzinfo=tz)
    if month_num == 12:
        end_local = datetime(year + 1, 1, 1, 0, 0, 0, tzinfo=tz)
    else:
        end_local = datetime(year, month_num + 1, 1, 0, 0, 0, tzinfo=tz)

    return MonthWindow(
        month=month_str,
        timezone=resolved_tz_name,
        start_local=start_local,
        end_local=end_local,
        start_utc=start_local.astimezone(timezone.utc),
        end_utc=end_local.astimezone(timezone.utc),
    )


def _fetch_month_rows(window: MonthWindow) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    db_url = get_analytics_database_url()

    reports_sql = """
        SELECT
            r.id,
            r."workerId",
            u.name AS worker_name,
            r."shiftId",
            r."roomId",
            COALESCE(rm.name, 'Tanpa Ruangan') AS room_name,
            r."cleanlinessStatus",
            r."furnitureStatus",
            r."outletsStatus",
            r."acStatus",
            r."plantsStatus",
            r."isCompliant",
            r."validationStatus"::text AS "validationStatus",
            r."viaManual",
            r."verifiedAt",
            r."aiStatus"::text AS "aiStatus",
            r."aiProbMessy",
            r."aiModelName",
            r.notes,
            r."adminNotes",
            r."createdAt"
        FROM "MonitoringReport" r
        LEFT JOIN "Room" rm ON rm.id = r."roomId"
        LEFT JOIN "User" u ON u.id = r."workerId"
        WHERE r."createdAt" >= %(start_utc)s
          AND r."createdAt" < %(end_utc)s
        ORDER BY r."createdAt" DESC
    """

    shifts_sql = """
        SELECT
            s.id,
            s."workerId",
            u.name AS worker_name,
            s."roomId",
            COALESCE(rm.name, 'Tanpa Ruangan') AS room_name,
            s."shiftName",
            s."startsAt",
            s."endsAt",
            EXISTS (
                SELECT 1
                FROM "MonitoringReport" r
                WHERE r."shiftId" = s.id
                  AND r."createdAt" >= %(start_utc)s
                  AND r."createdAt" < %(end_utc)s
            ) AS has_report
        FROM "WorkerShift" s
        LEFT JOIN "Room" rm ON rm.id = s."roomId"
        LEFT JOIN "User" u ON u.id = s."workerId"
        WHERE s."startsAt" >= %(start_utc)s
          AND s."startsAt" < %(end_utc)s
        ORDER BY s."startsAt" ASC
    """

    params = {"start_utc": window.start_utc, "end_utc": window.end_utc}
    with psycopg.connect(
        db_url,
        connect_timeout=10,
        prepare_threshold=None,
        row_factory=dict_row,
    ) as conn:
        with conn.cursor() as cur:
            cur.execute("SET TRANSACTION READ ONLY")
            cur.execute(reports_sql, params)
            reports = list(cur.fetchall())

            cur.execute(shifts_sql, params)
            shifts = list(cur.fetchall())

    return reports, shifts


def _pct(numerator: int, denominator: int) -> float | None:
    if denominator <= 0:
        return None
    return round((numerator / denominator) * 100.0, 1)


def aggregate_monthly_monitoring(
    month: str | None = None,
    tz_name: str | None = None,
) -> dict[str, Any]:
    """Ambil dan agregasi seluruh metrik monitoring patroli worker untuk 1 bulan kalender."""
    window = resolve_month_window(month=month, tz_name=tz_name)
    reports, shifts = _fetch_month_rows(window)

    total_reports = len(reports)
    compliant_reports = sum(1 for r in reports if r["isCompliant"])
    non_compliant_reports = total_reports - compliant_reports
    verified_reports = sum(1 for r in reports if r["verifiedAt"] is not None)
    unverified_reports = total_reports - verified_reports
    manual_reports = sum(1 for r in reports if r["viaManual"])

    unique_workers = len({r["workerId"] for r in reports if r["workerId"]})
    unique_rooms = len({r["roomId"] for r in reports if r["roomId"]})

    total_shifts = len(shifts)
    shifts_with_report = sum(1 for s in shifts if s["has_report"])
    shifts_without_report = total_shifts - shifts_with_report

    validation_counts: dict[str, int] = {status: 0 for status in VALIDATION_STATUSES}
    for r in reports:
        status = r["validationStatus"] or "UNKNOWN"
        validation_counts[status] = validation_counts.get(status, 0) + 1

    aspects_summary: dict[str, dict[str, Any]] = {}
    for aspect_key, (col_name, normal_val) in ASPECT_CONFIG.items():
        dist = Counter((r[col_name] or "tidak_diketahui") for r in reports)
        normal_count = dist.get(normal_val, 0)
        issue_count = total_reports - normal_count
        aspects_summary[aspect_key] = {
            "normal_value": normal_val,
            "normal_count": normal_count,
            "issue_count": issue_count,
            "distribution": dict(dist),
        }

    cv_counts: dict[str, int] = {status: 0 for status in CV_STATUSES}
    prob_messy_values: list[float] = []
    classified_reports = 0
    for r in reports:
        ai_status = r["aiStatus"]
        if ai_status:
            classified_reports += 1
            cv_counts[ai_status] = cv_counts.get(ai_status, 0) + 1
        if r["aiProbMessy"] is not None:
            prob_messy_values.append(float(r["aiProbMessy"]))

    unclassified_reports = total_reports - classified_reports
    avg_prob_messy = (
        round(sum(prob_messy_values) / len(prob_messy_values), 4)
        if prob_messy_values
        else None
    )
    max_prob_messy = round(max(prob_messy_values), 4) if prob_messy_values else None

    room_stats: dict[str, dict[str, Any]] = defaultdict(
        lambda: {
            "room_name": "",
            "total_reports": 0,
            "non_compliant_count": 0,
            "aspect_issue_counts": Counter(),
            "cv_messy_count": 0,
            "cv_meragukan_count": 0,
        }
    )

    for r in reports:
        room_name = r["room_name"]
        entry = room_stats[room_name]
        entry["room_name"] = room_name
        entry["total_reports"] += 1
        if not r["isCompliant"]:
            entry["non_compliant_count"] += 1
        for aspect_key, (col_name, normal_val) in ASPECT_CONFIG.items():
            if r[col_name] and r[col_name] != normal_val:
                entry["aspect_issue_counts"][f"{aspect_key}:{r[col_name]}"] += 1
        if r["aiStatus"] == "MESSY":
            entry["cv_messy_count"] += 1
        elif r["aiStatus"] == "MERAGUKAN":
            entry["cv_meragukan_count"] += 1

    problematic_rooms: list[dict[str, Any]] = []
    for entry in room_stats.values():
        total_aspect_issues = sum(entry["aspect_issue_counts"].values())
        severity_score = (
            entry["non_compliant_count"] * 3
            + entry["cv_messy_count"] * 2
            + entry["cv_meragukan_count"]
            + total_aspect_issues
        )
        if severity_score > 0:
            problematic_rooms.append(
                {
                    "room_name": entry["room_name"],
                    "total_reports": entry["total_reports"],
                    "non_compliant_count": entry["non_compliant_count"],
                    "aspect_issues": dict(entry["aspect_issue_counts"]),
                    "cv_messy_count": entry["cv_messy_count"],
                    "cv_meragukan_count": entry["cv_meragukan_count"],
                    "severity_score": severity_score,
                }
            )

    problematic_rooms.sort(
        key=lambda item: (-item["severity_score"], -item["non_compliant_count"], item["room_name"])
    )

    notable_notes: list[dict[str, Any]] = []
    for r in reports:
        worker_note = (r["notes"] or "").strip()
        admin_note = (r["adminNotes"] or "").strip()
        if not worker_note and not admin_note:
            continue
        notable_notes.append(
            {
                "room_name": r["room_name"],
                "worker_name": r["worker_name"] or "Tanpa Nama",
                "validation_status": r["validationStatus"],
                "is_compliant": bool(r["isCompliant"]),
                "ai_status": r["aiStatus"],
                "notes": worker_note or None,
                "admin_notes": admin_note or None,
            }
        )
        if len(notable_notes) >= 10:
            break

    return {
        "period": {
            "month": window.month,
            "timezone": window.timezone,
            "start_local": window.start_local.isoformat(),
            "end_local": window.end_local.isoformat(),
            "start_utc": window.start_utc.isoformat(),
            "end_utc": window.end_utc.isoformat(),
        },
        "has_data": total_reports > 0 or total_shifts > 0,
        "overview": {
            "total_reports": total_reports,
            "compliant_reports": compliant_reports,
            "non_compliant_reports": non_compliant_reports,
            "compliance_rate_pct": _pct(compliant_reports, total_reports),
            "verified_reports": verified_reports,
            "unverified_reports": unverified_reports,
            "manual_reports": manual_reports,
            "unique_workers_reporting": unique_workers,
            "unique_rooms_monitored": unique_rooms,
        },
        "shifts": {
            "total_shifts": total_shifts,
            "shifts_with_report": shifts_with_report,
            "shifts_without_report": shifts_without_report,
            "shift_coverage_rate_pct": _pct(shifts_with_report, total_shifts),
        },
        "validation_distribution": validation_counts,
        "aspects": aspects_summary,
        "cv_summary": {
            "classified_reports": classified_reports,
            "unclassified_reports": unclassified_reports,
            "status_distribution": cv_counts,
            "avg_prob_messy": avg_prob_messy,
            "max_prob_messy": max_prob_messy,
        },
        "problematic_rooms": problematic_rooms,
        "notable_notes": notable_notes,
    }
