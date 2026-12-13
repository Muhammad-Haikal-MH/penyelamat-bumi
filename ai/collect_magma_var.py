"""Collect daily MAGMA VAR seismic counts into PostgreSQL via the local backend.

Runs with the backend virtualenv. All MAGMA traffic goes through the SuaraBumi
backend, so its allowlist, cache and request budget apply.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
from collections import deque
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import httpx
import psycopg
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from seismic import parse_counts, volcanic_total  # noqa: E402

load_dotenv(ROOT / "backend" / ".env")

GAPS_FILE = ROOT / "data" / "datasets" / "magma-var-gaps.json"

SCHEMA = """
CREATE TABLE IF NOT EXISTS seismic_daily (
    volcano_code TEXT NOT NULL,
    day DATE NOT NULL,
    notice_number TEXT NOT NULL,
    counts JSONB NOT NULL,
    total_volcanic INTEGER NOT NULL,
    raw_description JSONB,
    collected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (volcano_code, day)
)
"""

UPSERT = """
INSERT INTO seismic_daily (volcano_code, day, notice_number, counts, total_volcanic, raw_description)
VALUES (%s, %s, %s, %s, %s, %s)
ON CONFLICT (volcano_code, day) DO UPDATE SET
    notice_number = EXCLUDED.notice_number, counts = EXCLUDED.counts,
    total_volcanic = EXCLUDED.total_volcanic, raw_description = EXCLUDED.raw_description,
    collected_at = now()
WHERE EXCLUDED.notice_number >= seismic_daily.notice_number
"""


class PageFailed(Exception):
    pass


class CollectionPaused(Exception):
    pass


def check_daily_budget(db: psycopg.Connection, limit: int) -> None:
    if db.execute("SELECT to_regclass('quota_events')").fetchone()[0] is None:
        return
    now = datetime.now(timezone.utc)
    day_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    used = db.execute("SELECT count(*) FROM quota_events WHERE at >= %s", (day_start.timestamp(),)).fetchone()[0]
    if used >= limit:
        reset = day_start + timedelta(days=1, hours=7)
        raise CollectionPaused(f"Kuota harian backend penuh ({used}/{limit}); berganti {reset:%d-%m-%Y %H:%M} WIB. Akses MAGMA tetap harus aktif.")


def get(client: httpx.Client, path: str, params: dict | None = None, retries: int = 3) -> dict:
    for attempt in range(retries):
        try:
            response = client.get(path, params=params, timeout=60)
        except httpx.HTTPError as exc:
            print(f"  jaringan gagal ({exc.__class__.__name__})", flush=True)
            if attempt + 1 == retries:
                raise CollectionPaused("Backend lokal tidak dapat dihubungi.") from None
            time.sleep(15)
            continue
        if response.status_code == 200:
            payload = response.json()
            if not payload.get("stale"):
                return payload
            # The backend falls back to its archive after any upstream hiccup, so retry before giving up.
            print(f"  {path} mengembalikan arsip (MAGMA belum menjawab); percobaan {attempt + 1}/{retries}", flush=True)
            if attempt + 1 == retries:
                raise PageFailed(path)
            time.sleep(20 * (attempt + 1))
            continue
        if response.status_code in (401, 403, 429, 503):
            raise CollectionPaused(f"HTTP {response.status_code} untuk {path}; periksa koneksi, akses atau kuota MAGMA.")
        print(f"  HTTP {response.status_code} untuk {path}", flush=True)
        if not response.is_server_error:
            break
        if attempt + 1 < retries:
            time.sleep(10 * 2 ** attempt)
    raise PageFailed(path)


def windows(start: date, end: date, span: int = 360):
    cursor = start
    while cursor <= end:
        stop = min(cursor + timedelta(days=span - 1), end)
        yield cursor, stop
        cursor = stop + timedelta(days=1)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--backend", default="http://localhost:8000")
    parser.add_argument("--codes", nargs="*", help="Kode gunung api; default semua gunung level >= --min-level")
    parser.add_argument("--min-level", type=int, default=2)
    parser.add_argument("--start", default="2025-01-01")
    parser.add_argument("--end", default=(datetime.now(timezone.utc).date() - timedelta(days=1)).isoformat())
    parser.add_argument("--sleep", type=float, default=4.0, help="Jeda minimum antarpermintaan, minimal 3 detik")
    parser.add_argument("--max-requests", type=int, default=1000, help="Batas permintaan ke backend per proses, termasuk percobaan ulang")
    parser.add_argument("--resume", action="store_true", help="Lewati jendela dengan laporan 24 jam untuk setiap tanggal")
    parser.add_argument("--plan-only", action="store_true", help="Simpan antrean dari --codes tanpa menghubungi MAGMA")
    parser.add_argument("--retry-passes", type=int, default=3, help="Berapa kali halaman yang gagal dicoba ulang setelah jeda pendinginan")
    parser.add_argument("--gaps-only", action="store_true", help="Lanjutkan antrean tersimpan tanpa meminta daftar gunung")
    parser.add_argument("--dry-run", action="store_true", help="Hanya perkirakan jumlah halaman (1 permintaan per jendela)")
    args = parser.parse_args()

    if not args.sleep >= 3 or args.max_requests < 1:
        parser.error("Jeda minimal 3 detik dan batas permintaan harus positif")
    start, end = date.fromisoformat(args.start), date.fromisoformat(args.end)
    if end < start or end >= datetime.now(timezone.utc).date():
        parser.error("Tanggal akhir sebelum hari ini (UTC) dan tidak sebelum tanggal awal")

    if args.plan_only and (not args.codes or args.gaps_only or args.dry_run):
        parser.error("--plan-only perlu --codes dan tidak bisa digabung dengan --gaps-only atau --dry-run")
    if args.codes and any(not re.fullmatch(r"[A-Z0-9]{2,6}", code) for code in args.codes):
        parser.error("Format kode gunung api tidak valid")
    if args.retry_passes < 0:
        parser.error("--retry-passes tidak boleh negatif")

    pending = deque(json.loads(GAPS_FILE.read_text(encoding="utf-8")) if not args.dry_run and GAPS_FILE.exists() else [])
    deferred = deque()
    sent = 0
    next_request = 0.0

    def checkpoint() -> None:
        if args.dry_run:
            return
        GAPS_FILE.parent.mkdir(parents=True, exist_ok=True)
        temporary = GAPS_FILE.with_suffix(".tmp")
        temporary.write_text(json.dumps([*pending, *deferred], indent=1), encoding="utf-8")
        temporary.replace(GAPS_FILE)

    def pace_requests(_request: httpx.Request) -> None:
        nonlocal sent, next_request
        if sent >= args.max_requests:
            raise CollectionPaused(f"Batas {sent} permintaan per proses tercapai.")
        check_daily_budget(db, int(os.getenv("MAGMA_RATE_LIMIT_PER_DAY") or "4000"))
        wait = next_request - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        sent += 1
        next_request = time.monotonic() + args.sleep

    def save_page(code: str, items: list[dict]) -> int:
        saved = 0
        with db.transaction():
            for item in items:
                report = item.get("laporan_terakhir") or {}
                notice, day = report.get("noticenumber"), report.get("tanggal")
                if not notice or not notice.endswith("2400") or not day:
                    continue
                lines = (report.get("gempa") or {}).get("deskripsi")
                counts = parse_counts(lines)
                db.execute(UPSERT, (code, day, notice, json.dumps(counts), volcanic_total(counts),
                                    json.dumps(lines, ensure_ascii=False)))
                saved += 1
        return saved

    try:
        with psycopg.connect(os.environ["DATABASE_URL"], autocommit=True) as db, httpx.Client(
            base_url=args.backend, event_hooks={"request": [pace_requests]},
        ) as client:
            db.execute(SCHEMA)
            if not args.gaps_only:
                codes = args.codes
                if not codes:
                    volcanoes = get(client, "/api/magma/volcanoes")["data"]
                    codes = [v["ga_code"] for v in volcanoes if v.get("ga_status", 1) >= args.min_level]
                queue_windows = {(item["code"], item["first"], item["last"]) for item in pending if not item.get("only_page")}
                for code in dict.fromkeys(codes):
                    for first, last in windows(start, end, span=180):
                        span = (code, first.isoformat(), last.isoformat())
                        if span in queue_windows:
                            continue
                        if args.resume and db.execute(
                            "SELECT count(*) FROM seismic_daily WHERE volcano_code=%s AND day BETWEEN %s AND %s "
                            "AND right(notice_number, 4)='2400'", (code, first, last),
                        ).fetchone()[0] == (last - first).days + 1:
                            continue
                        pending.append({"code": code, "first": span[1], "last": span[2], "page": 1, "only_page": False})
                checkpoint()
            if args.plan_only:
                print(f"Rencana tersimpan: {len(pending)} pekerjaan tertunda. Tidak ada permintaan ke API.", flush=True)
                return

            failures_in_a_row = 0
            for attempt in range(args.retry_passes + 1):
                if not pending:
                    break
                if attempt:
                    time.sleep(60 * attempt)
                while pending:
                    item = pending[0]
                    code, first, last, page = (item[k] for k in ("code", "first", "last", "page"))
                    try:
                        body = get(client, "/api/magma/reports/filter", {
                            "code": code, "start_date": first, "end_date": last, "page": page,
                        })["data"]
                    except PageFailed:
                        print(f"[{code}] {first}..{last} hal {page} tertunda (MAGMA tidak memberi data halaman ini)", flush=True)
                        failed = pending.popleft()
                        deferred.append({**failed, "only_page": True})
                        failures_in_a_row += 1
                        if failures_in_a_row >= 4:
                            raise CollectionPaused("Empat pekerjaan berturut-turut gagal; kemungkinan MAGMA sedang bermasalah.")
                        next_page = failed["page"] + 1
                        if not failed.get("only_page") and next_page <= failed.get("last_page", 0):
                            pending.appendleft({**failed, "page": next_page})
                    else:
                        failures_in_a_row = 0
                        last_page = int(body.get("last_page", 1))
                        if args.dry_run:
                            print(f"[{code}] {first}..{last}: {body.get('total', 0)} laporan = {last_page} halaman", flush=True)
                        else:
                            saved = save_page(code, body.get("data", []))
                            print(f"[{code}] {first}..{last} hal {page}/{last_page}: {saved} laporan 24 jam diproses", flush=True)
                        if not (args.dry_run or item.get("only_page")) and body.get("next_page_url") and page < last_page:
                            pending[0] = {**item, "page": page + 1, "last_page": last_page}
                        else:
                            pending.popleft()
                    checkpoint()
                pending, deferred = deferred, pending
    except (CollectionPaused, PageFailed, KeyboardInterrupt) as exc:
        if pending or deferred:
            checkpoint()
        print(f"Pengumpulan dijeda: {(str(exc) or 'dihentikan pengguna').rstrip('.')}. Data PostgreSQL tetap tersimpan.", flush=True)
        print(f"{len(pending) + len(deferred)} pekerjaan tersisa. Lanjutkan dengan --gaps-only setelah akses tersedia.", flush=True)
        raise SystemExit(2) from None

    if pending:
        print(f"{len(pending)} pekerjaan belum selesai; ulangi dengan --gaps-only.", flush=True)
        raise SystemExit(2)
    print("Antrean selesai. Hari tanpa laporan 24 jam tidak dianggap sebagai nol kejadian.", flush=True)


if __name__ == "__main__":
    main()
