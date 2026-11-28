import os
import sys
import re
import struct
import shutil
import zipfile
import gc
import logging
from pathlib import Path
from collections import defaultdict

import numpy as np
from PIL import Image, ImageOps
import imagehash
from tqdm import tqdm
import torch
import open_clip

# ==============================================================================
# KONFIGURASI UTAMA
# ==============================================================================
INPUT_DIR       = "."
TEMP_DIR        = "_temp_extract"
OUT_STRICT_DIR  = "dataset_train_strict"   # Folder 1: Filter MAXX (200 clean, 200 messy)
OUT_MINIMAL_DIR = "dataset_dump_minimal"   # Folder 2: Filter MINIM (dump semua sisa bersih)

TARGET_STRICT_PER_CLASS = 200
MAX_SIDE                = 1024
JPEG_QUALITY            = 92

# --- Threshold Folder 1: STRICT (MAXX) ---
STRICT_MIN_SIDE         = 256
STRICT_MIN_LAPLACIAN    = 55.0   # Ketajaman tinggi (buang blur ringan sekalipun)
STRICT_MAX_BLOCKINESS   = 0.38   # Buang gambar pixelated / pecah kotak-kotak
STRICT_PHASH_DIST       = 10     # Jarak pHash (full + mirror + center-crop)
STRICT_CLIP_SIM_MAX     = 0.89   # Kemiripan semantik CLIP maks (buang burst shot / geser sudut)
STRICT_WIDE_MIN         = 0.65   # Harus foto ruangan utuh (bukan close-up)
STRICT_AI_MAX           = 0.65   # Harus foto kamera asli (bukan render/ilustrasi)
STRICT_CROSSCHECK_MAX   = 0.75   # Harus sesuai labelnya dengan yakin

# --- Threshold Folder 2: MINIMAL (DUMP) ---
MINIMAL_MIN_SIDE        = 160
MINIMAL_MIN_LAPLACIAN   = 20.0   # Hanya buang yang benar-benar buram parah
MINIMAL_MAX_BLOCKINESS  = 0.48
MINIMAL_PHASH_DIST      = 4      # Hanya buang duplikat identik / hampir identik
MINIMAL_WIDE_MIN        = 0.45
MINIMAL_AI_MAX          = 0.90
MINIMAL_CROSSCHECK_MAX  = 0.92

CLIP_MODEL_NAME = "ViT-B-32"
CLIP_PRETRAINED = "laion2b_s34b_b79k"

logging.basicConfig(
    level=logging.INFO,
    format="[%(levelname)s] %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)]
)
log = logging.getLogger(__name__)

ZIP_FILES = {
    "archive":        "archive.zip",
    "clean_vs_messy": "Clean Vs Messy Room.v1i.folder.zip",
    "messy_imgs":     "Messy Imgs.v1i.tensorflow.zip",
    "messy_kitchen":  "Messy Kitchen.v1-roboflow-instant-1--eval-.tensorflow.zip",
    "messy_room_v5":  "messy room.v5i.tensorflow.zip",
    "room_v1":        "room.v1i.tensorflow.zip",
    "room_qualifier": "Room Qualifier.v3i.folder.zip",
    "messyclean_v2":  "MessyClean_classifier.v2i.folder.zip",
    "unclean_room":   "Unclean Room.v1i.tensorflow.zip",
    "tfrecord_v5":    "--.v5i.tfrecord.zip",
}

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".bmp", ".webp", ".tiff", ".tif"}

# ==============================================================================
# PARSER TFRECORD MURNI PYTHON (TANPA TENSORFLOW)
# ==============================================================================
def _read_varint(buf: bytes, pos: int) -> tuple[int, int]:
    result = 0
    shift = 0
    while True:
        b = buf[pos]
        pos += 1
        result |= (b & 0x7F) << shift
        if not (b & 0x80):
            return result, pos
        shift += 7

def _skip_field(buf: bytes, pos: int, wire_type: int) -> int:
    if wire_type == 0:
        _, pos = _read_varint(buf, pos)
    elif wire_type == 1:
        pos += 8
    elif wire_type == 2:
        length, pos = _read_varint(buf, pos)
        pos += length
    elif wire_type == 5:
        pos += 4
    return pos

def _parse_feature_value(buf: bytes) -> dict:
    pos = 0
    out = {"bytes": [], "ints": []}
    while pos < len(buf):
        tag, pos = _read_varint(buf, pos)
        field_num, wire_type = tag >> 3, tag & 0x07
        if field_num == 1 and wire_type == 2:  # bytes_list
            length, pos = _read_varint(buf, pos)
            sub = buf[pos:pos + length]
            pos += length
            sp = 0
            while sp < len(sub):
                stag, sp = _read_varint(sub, sp)
                if (stag >> 3) == 1 and (stag & 0x07) == 2:
                    blen, sp = _read_varint(sub, sp)
                    out["bytes"].append(sub[sp:sp + blen])
                    sp += blen
                else:
                    sp = _skip_field(sub, sp, stag & 0x07)
        elif field_num == 3 and wire_type == 2:  # int64_list
            length, pos = _read_varint(buf, pos)
            sub = buf[pos:pos + length]
            pos += length
            sp = 0
            while sp < len(sub):
                stag, sp = _read_varint(sub, sp)
                if (stag >> 3) == 1:
                    if (stag & 0x07) == 2:
                        plen, sp = _read_varint(sub, sp)
                        end_p = sp + plen
                        while sp < end_p:
                            val, sp = _read_varint(sub, sp)
                            out["ints"].append(val)
                    elif (stag & 0x07) == 0:
                        val, sp = _read_varint(sub, sp)
                        out["ints"].append(val)
                else:
                    sp = _skip_field(sub, sp, stag & 0x07)
        else:
            pos = _skip_field(buf, pos, wire_type)
    return out

def _parse_tf_example(data: bytes) -> dict[str, dict]:
    features = {}
    pos = 0
    while pos < len(data):
        tag, pos = _read_varint(data, pos)
        if (tag >> 3) == 1 and (tag & 0x07) == 2:
            flen, pos = _read_varint(data, pos)
            fbuf = data[pos:pos + flen]
            pos += flen
            fp = 0
            while fp < len(fbuf):
                ftag, fp = _read_varint(fbuf, fp)
                if (ftag >> 3) == 1 and (ftag & 0x07) == 2:
                    elen, fp = _read_varint(fbuf, fp)
                    ebuf = fbuf[fp:fp + elen]
                    fp += elen
                    ep = 0
                    key = ""
                    val = {"bytes": [], "ints": []}
                    while ep < len(ebuf):
                        etag, ep = _read_varint(ebuf, ep)
                        efn, ewt = etag >> 3, etag & 0x07
                        if efn == 1 and ewt == 2:
                            klen, ep = _read_varint(ebuf, ep)
                            key = ebuf[ep:ep + klen].decode("utf-8", errors="ignore")
                            ep += klen
                        elif efn == 2 and ewt == 2:
                            vlen, ep = _read_varint(ebuf, ep)
                            val = _parse_feature_value(ebuf[ep:ep + vlen])
                            ep += vlen
                        else:
                            ep = _skip_field(ebuf, ep, ewt)
                    if key:
                        features[key] = val
                else:
                    fp = _skip_field(fbuf, fp, ftag & 0x07)
        else:
            pos = _skip_field(data, pos, tag & 0x07)
    return features

def extract_tfrecord_zip(zip_path: Path, extract_to: Path) -> list[tuple[Path, str]]:
    """Ekstrak semua gambar dari file .tfrecord di dalam ZIP."""
    with zipfile.ZipFile(zip_path, "r") as zf:
        zf.extractall(extract_to)

    # Baca label map jika tersedia
    id_to_name = {}
    for pbtxt in extract_to.rglob("*.pbtxt"):
        txt = pbtxt.read_text(encoding="utf-8", errors="ignore")
        for m in re.finditer(r"id:\s*(\d+).*?name:\s*['\"]([^'\"]+)['\"]", txt, re.S):
            id_to_name[int(m.group(1))] = m.group(2).lower()

    out_imgs_dir = extract_to / "_decoded_imgs"
    out_imgs_dir.mkdir(parents=True, exist_ok=True)
    results = []
    counter = 0

    for tfr_path in sorted(extract_to.rglob("*.tfrecord")):
        with open(tfr_path, "rb") as f:
            while True:
                header = f.read(12)
                if len(header) < 12:
                    break
                length = struct.unpack("<Q", header[:8])[0]
                data = f.read(length)
                footer = f.read(4)
                if len(data) < length:
                    break

                feats = _parse_tf_example(data)
                img_bytes_list = feats.get("image/encoded", {}).get("bytes", [])
                if not img_bytes_list:
                    continue

                img_bytes = img_bytes_list[0]
                ext = ".png" if img_bytes.startswith(b"\x89PNG") else ".jpg"
                counter += 1
                img_file = out_imgs_dir / f"tfr_{counter}{ext}"
                img_file.write_bytes(img_bytes)

                # Tentukan label awal jika ada teks/id kelas clean/messy
                raw_texts = []
                for k in ("image/class/text", "image/object/class/text"):
                    raw_texts.extend(b.decode("utf-8", errors="ignore").lower() for b in feats.get(k, {}).get("bytes", []))
                for k in ("image/class/label", "image/object/class/label"):
                    for cid in feats.get(k, {}).get("ints", []):
                        if cid in id_to_name:
                            raw_texts.append(id_to_name[cid])

                joined = " ".join(raw_texts)
                if "clean" in joined and "unclean" not in joined:
                    lbl = "clean"
                elif any(w in joined for w in ("messy", "unclean", "dirty", "clutter")):
                    lbl = "messy"
                else:
                    lbl = "unlabeled"

                results.append((img_file, lbl))

    log.info(f"  → Berhasil mengekstrak {len(results)} gambar dari TFRecord.")
    return results

# ==============================================================================
# TAHAP 1: EKSTRAKSI & PEMETAAN SEMUA ZIP
# ==============================================================================
def _collect_images(base: Path) -> list[Path]:
    return [p for p in base.rglob("*") if p.is_file() and p.suffix.lower() in IMAGE_EXTENSIONS]

def extract_all_zips(input_dir: Path, temp_dir: Path) -> list[tuple[Path, str]]:
    if temp_dir.exists():
        shutil.rmtree(temp_dir)
    temp_dir.mkdir(parents=True, exist_ok=True)
    result: list[tuple[Path, str]] = []

    for key, zip_name in ZIP_FILES.items():
        zip_path = input_dir / zip_name
        if not zip_path.exists():
            log.warning(f"File ZIP tidak ditemukan, dilewati: {zip_path}")
            continue

        extract_to = temp_dir / key
        extract_to.mkdir(parents=True, exist_ok=True)
        log.info(f"Mengekstrak: {zip_name}")

        if key == "tfrecord_v5":
            result.extend(extract_tfrecord_zip(zip_path, extract_to))
            continue

        with zipfile.ZipFile(zip_path, "r") as zf:
            for member in zf.infolist():
                if not member.is_dir() and Path(member.filename).suffix.lower() in IMAGE_EXTENSIONS:
                    zf.extract(member, extract_to)

        if key == "archive":
            seen = set()
            for split in ("train", "val"):
                for lbl in ("clean", "messy"):
                    for folder in list(extract_to.rglob(f"{split}/**/{lbl}")) + list(extract_to.rglob(f"{split}/{lbl}")):
                        if folder.is_dir():
                            for p in _collect_images(folder):
                                rp = str(p.resolve())
                                if rp not in seen:
                                    seen.add(rp)
                                    result.append((p, lbl))
        elif key in ("clean_vs_messy", "messyclean_v2"):
            for p in _collect_images(extract_to):
                for part in p.relative_to(extract_to).parts[:-1]:
                    if part.lower() in ("clean", "messy"):
                        result.append((p, part.lower()))
                        break
        elif key in ("messy_imgs", "messy_kitchen", "messy_room_v5", "unclean_room"):
            result.extend((p, "messy") for p in _collect_images(extract_to))
        elif key == "room_qualifier":
            fmap = {"high": "clean", "super_high": "clean", "low": "messy", "super_low": "messy", "medium": "unlabeled"}
            for p in _collect_images(extract_to):
                for part in p.relative_to(extract_to).parts[:-1]:
                    if part.lower() in fmap:
                        result.append((p, fmap[part.lower()]))
                        break
        elif key == "room_v1":
            result.extend((p, "unlabeled") for p in _collect_images(extract_to))

    log.info(f"Total gambar terkumpul dari seluruh arsip: {len(result):,}")
    return result

# ==============================================================================
# TAHAP 2: ANALISIS KUALITAS FISIK GAMBAR (SEKALI BACA UNTUK 2 PIPELINE)
# ==============================================================================
def has_rotation_border(arr: np.ndarray) -> bool:
    """
    Deteksi sudut padding rotasi Roboflow (baik hitam pekat RGB~0 maupun abu-abu gelap RGB~38).
    Ciri khasnya: pojok 4x4 px sangat seragam (std < 3.0) dan gelap (mean < 70.0).
    """
    h, w, _ = arr.shape
    s = 4
    if w < 32 or h < 32:
        return True
    corners = [
        arr[0:s, 0:s],
        arr[0:s, w-s:w],
        arr[h-s:h, 0:s],
        arr[h-s:h, w-s:w],
    ]
    solid_dark_hits = sum(1 for c in corners if c.std() < 3.0 and c.mean() < 70.0)
    return solid_dark_hits >= 2

def compute_quality_metrics(arr: np.ndarray) -> tuple[float, float]:
    """Return (laplacian_variance, blockiness_ratio)."""
    gray = arr.mean(axis=2)
    same_h = float((gray[:, 1:] == gray[:, :-1]).mean())
    same_v = float((gray[1:, :] == gray[:-1, :]).mean())
    blockiness = min(same_h, same_v)

    lap = (
        gray[:-2, 1:-1] + gray[2:, 1:-1] +
        gray[1:-1, :-2] + gray[1:-1, 2:] -
        4.0 * gray[1:-1, 1:-1]
    )
    return float(lap.var()), blockiness

def analyze_images(items: list[tuple[Path, str]]) -> list[dict]:
    analyzed = []
    dropped_corrupt = 0
    dropped_rotated = 0
    dropped_tiny    = 0

    for img_path, init_label in tqdm(items, desc="[2] Audit Kualitas & Anti-Rotasi", unit="img"):
        try:
            with Image.open(img_path) as img:
                w, h = img.size
                min_side = min(w, h)
                if min_side < MINIMAL_MIN_SIDE:
                    dropped_tiny += 1
                    continue

                rgb = img.convert("RGB")
                arr = np.asarray(rgb, dtype=np.float32)

                if has_rotation_border(arr):
                    dropped_rotated += 1
                    continue

                lap_var, blockiness = compute_quality_metrics(arr)
                if lap_var < MINIMAL_MIN_LAPLACIAN or blockiness > MINIMAL_MAX_BLOCKINESS:
                    dropped_corrupt += 1
                    continue

                # Hitung pHash penuh, mirror, dan center-crop 85%
                ph_orig   = imagehash.phash(rgb)
                ph_mirror = imagehash.phash(ImageOps.mirror(rgb))
                cw, ch = int(w * 0.075), int(h * 0.075)
                ph_crop   = imagehash.phash(rgb.crop((cw, ch, w - cw, h - ch)))

                analyzed.append({
                    "path":       img_path,
                    "init_label": init_label,
                    "min_side":   min_side,
                    "lap_var":    lap_var,
                    "blockiness": blockiness,
                    "ph_orig":    ph_orig,
                    "ph_mirror":  ph_mirror,
                    "ph_crop":    ph_crop,
                })
        except Exception:
            dropped_corrupt += 1

    log.info(
        f"  Lolos audit dasar: {len(analyzed):,} | "
        f"Rotasi miring dibuang: {dropped_rotated:,} | "
        f"Blur/Pixel/Kecil dibuang: {dropped_corrupt + dropped_tiny:,}"
    )
    return analyzed

# ==============================================================================
# TAHAP 3: EKSTRAKSI EMBEDDING & SKOR CLIP (SATU KALI PROSES)
# ==============================================================================
ALL_PROMPTS = [
    "a wide angle interior photo of a whole room, bedroom, kitchen, living room, or bathroom",
    "a close-up macro photo of a single small object, dish, trash, or surface texture",
    "a real candid photograph taken with a camera",
    "3D render, CGI, cartoon, illustration, or AI generated digital art",
    "a very clean, neat, tidy, and organized room",
    "a very messy, cluttered, dirty, and disorganized room",
]

def resize_if_needed(img: Image.Image) -> Image.Image:
    w, h = img.size
    m = max(w, h)
    if m > MAX_SIDE:
        s = MAX_SIDE / m
        img = img.resize((max(1, int(w * s)), max(1, int(h * s))), Image.LANCZOS)
    return img

def score_with_clip(records: list[dict]) -> list[dict]:
    # Pre-filter pHash longgar (<= MINIMAL_PHASH_DIST) dulu supaya CLIP tidak menghitung duplikat persis
    unique_records = []
    seen_ph = []
    # Urutkan berdasarkan ketajaman (lap_var) tertinggi agar versi paling tajam yang dipertahankan
    for rec in sorted(records, key=lambda r: r["lap_var"], reverse=True):
        if any((rec["ph_orig"] - h) <= MINIMAL_PHASH_DIST or (rec["ph_mirror"] - h) <= MINIMAL_PHASH_DIST for h in seen_ph):
            continue
        seen_ph.append(rec["ph_orig"])
        unique_records.append(rec)

    log.info(f"  Lolos deduplikasi dasar (pHash <= {MINIMAL_PHASH_DIST}): {len(unique_records):,} gambar")
    log.info(f"Memuat OpenCLIP {CLIP_MODEL_NAME} di CPU …")

    model, _, preprocess = open_clip.create_model_and_transforms(
        CLIP_MODEL_NAME, pretrained=CLIP_PRETRAINED, device="cpu"
    )
    tokenizer = open_clip.get_tokenizer(CLIP_MODEL_NAME)
    model.eval()

    with torch.no_grad():
        t_feat = model.encode_text(tokenizer(ALL_PROMPTS))
        t_feat = t_feat / t_feat.norm(dim=-1, keepdim=True)

    scored = []
    for rec in tqdm(unique_records, desc="[3] CLIP Feature & Scoring", unit="img"):
        try:
            with Image.open(rec["path"]) as raw_img:
                rgb = resize_if_needed(raw_img.convert("RGB"))
            with torch.no_grad():
                inp = preprocess(rgb).unsqueeze(0)
                img_feat = model.encode_image(inp)
                img_feat = img_feat / img_feat.norm(dim=-1, keepdim=True)
                logits = (img_feat @ t_feat.T).squeeze(0) * 100.0

            p_wide, _  = logits[[0, 1]].softmax(dim=0).tolist()
            _, p_ai    = logits[[2, 3]].softmax(dim=0).tolist()
            p_cln, p_msy = logits[[4, 5]].softmax(dim=0).tolist()

            rec["clip_emb"]  = img_feat.squeeze(0).numpy()  # 512-d normalized vector
            rec["p_wide"]    = p_wide
            rec["p_ai"]      = p_ai
            rec["p_clean"]   = p_cln
            rec["p_messy"]   = p_msy
            scored.append(rec)
        except Exception:
            continue

    del model, preprocess, tokenizer
    gc.collect()
    return scored

# ==============================================================================
# TAHAP 4: BANGUN 2 FOLDER OUTPUT (STRICT 200/200 & MINIMAL DUMP)
# ==============================================================================
def save_folder(grouped_records: dict[str, list[dict]], out_dir: Path, desc_prefix: str):
    if out_dir.exists():
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    counts = {}
    for cls in ("clean", "messy"):
        cls_dir = out_dir / cls
        cls_dir.mkdir(parents=True, exist_ok=True)
        recs = grouped_records.get(cls, [])
        saved = 0
        for idx, r in enumerate(tqdm(recs, desc=f"{desc_prefix} → {cls}", unit="img"), start=1):
            try:
                with Image.open(r["path"]) as raw_img:
                    rgb = resize_if_needed(raw_img.convert("RGB"))
                rgb.save(cls_dir / f"{idx}.jpg", "JPEG", quality=JPEG_QUALITY)
                saved += 1
            except Exception:
                pass
        counts[cls] = saved
    return counts

def build_outputs(scored: list[dict], strict_dir: Path, minimal_dir: Path):
    # ------------------------------------------------------------------
    # A. PIPELINE MINIMAL (DUMP SEMUA YANG BERSIH TANPA DISEIMBANGKAN)
    # ------------------------------------------------------------------
    minimal_groups = {"clean": [], "messy": []}
    for r in scored:
        if r["p_wide"] < MINIMAL_WIDE_MIN or r["p_ai"] > MINIMAL_AI_MAX:
            continue
        lbl = r["init_label"]
        if lbl == "unlabeled":
            if r["p_clean"] >= 0.65:
                lbl = "clean"
            elif r["p_messy"] >= 0.65:
                lbl = "messy"
            else:
                continue
        elif lbl == "clean" and r["p_messy"] > MINIMAL_CROSSCHECK_MAX:
            continue
        elif lbl == "messy" and r["p_clean"] > MINIMAL_CROSSCHECK_MAX:
            continue

        minimal_groups[lbl].append(r)

    # ------------------------------------------------------------------
    # B. PIPELINE STRICT / MAXX (200 CLEAN & 200 MESSY TERBAIK + ANTI-MIRIP)
    # ------------------------------------------------------------------
    strict_candidates = {"clean": [], "messy": []}
    for r in scored:
        if r["min_side"] < STRICT_MIN_SIDE:
            continue
        if r["lap_var"] < STRICT_MIN_LAPLACIAN or r["blockiness"] > STRICT_MAX_BLOCKINESS:
            continue
        if r["p_wide"] < STRICT_WIDE_MIN or r["p_ai"] > STRICT_AI_MAX:
            continue

        lbl = r["init_label"]
        if lbl == "unlabeled":
            if r["p_clean"] >= 0.80:
                lbl, conf = "clean", r["p_clean"]
            elif r["p_messy"] >= 0.80:
                lbl, conf = "messy", r["p_messy"]
            else:
                continue
        elif lbl == "clean":
            if r["p_messy"] > (1.0 - STRICT_CROSSCHECK_MAX):
                continue
            conf = r["p_clean"]
        elif lbl == "messy":
            if r["p_clean"] > (1.0 - STRICT_CROSSCHECK_MAX):
                continue
            conf = r["p_messy"]
        else:
            continue

        # Skor gabungan: kepercayaan CLIP + bonus ketajaman foto
        quality_score = conf + min(r["lap_var"] / 2000.0, 0.15)
        strict_candidates[lbl].append((quality_score, r))

    strict_groups = {"clean": [], "messy": []}
    for cls in ("clean", "messy"):
        # Urutkan dari kualitas & confidence tertinggi
        cands = [r for _, r in sorted(strict_candidates[cls], key=lambda x: x[0], reverse=True)]

        # Coba threshold kemiripan CLIP sangat ketat (0.89), longgarkan tipis hanya jika stok < 200
        selected = []
        for sim_limit in (STRICT_CLIP_SIM_MAX, 0.91, 0.93, 0.95):
            selected = []
            seen_ph = []
            seen_embs = []

            for r in cands:
                # 1. Cek pHash multi-view (full, mirror, center-crop)
                is_ph_dup = any(
                    (r["ph_orig"] - h) <= STRICT_PHASH_DIST or
                    (r["ph_mirror"] - h) <= STRICT_PHASH_DIST or
                    (r["ph_crop"] - h) <= STRICT_PHASH_DIST
                    for h in seen_ph
                )
                if is_ph_dup:
                    continue

                # 2. Cek kemiripan semantik CLIP (anti-burst / anti-geser sudut)
                if seen_embs:
                    sims = np.dot(np.stack(seen_embs), r["clip_emb"])
                    if float(sims.max()) >= sim_limit:
                        continue

                seen_ph.append(r["ph_orig"])
                seen_embs.append(r["clip_emb"])
                selected.append(r)

                if len(selected) >= TARGET_STRICT_PER_CLASS:
                    break

            if len(selected) >= TARGET_STRICT_PER_CLASS:
                log.info(f"  [STRICT - {cls}] Berhasil mengunci {len(selected)} gambar unik (CLIP sim < {sim_limit})")
                break
        else:
            log.warning(f"  [STRICT - {cls}] Hanya tersedia {len(selected)} gambar unik setelah filter ketat.")

        strict_groups[cls] = selected

    min_counts = save_folder(minimal_groups, minimal_dir, "[4A] Simpan MINIMAL")
    str_counts = save_folder(strict_groups, strict_dir, "[4B] Simpan STRICT")

    sep = "=" * 66
    print(f"\n{sep}")
    print(f"{'HASIL AKHIR 2 FOLDER DATASET':^66}")
    print(sep)
    print(f"1. {OUT_STRICT_DIR}/ (Filter MAXX - Anti-Mirip, Anti-Blur, Anti-Miring)")
    print(f"   → clean : {str_counts['clean']:>4} gambar")
    print(f"   → messy : {str_counts['messy']:>4} gambar")
    print("-" * 66)
    print(f"2. {OUT_MINIMAL_DIR}/ (Filter MINIM - Dump Semua Sisa Bersih)")
    print(f"   → clean : {min_counts['clean']:>4} gambar")
    print(f"   → messy : {min_counts['messy']:>4} gambar")
    print(sep)

def main():
    input_dir   = Path(INPUT_DIR).resolve()
    temp_dir    = input_dir / TEMP_DIR
    strict_dir  = input_dir / OUT_STRICT_DIR
    minimal_dir = input_dir / OUT_MINIMAL_DIR

    items = extract_all_zips(input_dir, temp_dir)
    if not items:
        sys.exit("[ERROR] Tidak ada file gambar yang ditemukan.")

    analyzed = analyze_images(items)
    del items; gc.collect()

    scored = score_with_clip(analyzed)
    del analyzed; gc.collect()

    build_outputs(scored, strict_dir, minimal_dir)
    del scored; gc.collect()

    if temp_dir.exists():
        shutil.rmtree(temp_dir)

if __name__ == "__main__":
    main()
