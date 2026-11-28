import shutil
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps
import imagehash

STRICT_DIR   = Path("dataset_train_strict")
MINIMAL_DIR  = Path("dataset_dump_minimal")
TARGET_COUNT = 200

def has_cutmix_box_rgb(arr: np.ndarray) -> bool:
    """
    Deteksi kotak tempelan CutMix menggunakan jarak warna RGB:
    Mencari garis lurus horizontal DAN vertikal (panjang 40 px, minimal 30 px melompat tajam)
    yang tidak diikuti oleh gradien alami di baris/kolom sebelahnya.
    """
    # Lompatan warna Euclidean RGB antar baris
    dv = np.linalg.norm(arr[1:, :, :] - arr[:-1, :, :], axis=2)
    # Bandingkan lompatan tepat di garis batas dengan 1 piksel sebelum & sesudahnya
    smooth_v = np.maximum(dv[:-2, :], dv[2:, :]) + 1e-5
    edge_h = ((dv[1:-1, :] > 42.0) & ((dv[1:-1, :] / smooth_v) > 2.2)).astype(np.int32)

    csum_h = np.cumsum(np.pad(edge_h, ((0, 0), (1, 0))), axis=1)
    has_horiz_cut = ((csum_h[:, 40:] - csum_h[:, :-40]) >= 30).any()

    if not has_horiz_cut:
        return False

    # Lompatan warna Euclidean RGB antar kolom
    dh = np.linalg.norm(arr[:, 1:, :] - arr[:, :-1, :], axis=2)
    smooth_h = np.maximum(dh[:, :-2], dh[:, 2:]) + 1e-5
    edge_v = ((dh[:, 1:-1] > 42.0) & ((dh[:, 1:-1] / smooth_h) > 2.2)).astype(np.int32)

    csum_v = np.cumsum(np.pad(edge_v, ((1, 0), (0, 0))), axis=0)
    has_vert_cut = ((csum_v[40:, :] - csum_v[:-40, :]) >= 30).any()

    return bool(has_horiz_cut and has_vert_cut)

def laplacian_sharpness(arr: np.ndarray) -> float:
    gray = arr.mean(axis=2)
    lap = (
        gray[:-2, 1:-1] + gray[2:, 1:-1] +
        gray[1:-1, :-2] + gray[1:-1, 2:] -
        4.0 * gray[1:-1, 1:-1]
    )
    return float(lap.var())

for cls in ("clean", "messy"):
    s_dir = STRICT_DIR / cls
    m_dir = MINIMAL_DIR / cls

    kept_paths, seen_hashes = [], []
    removed = 0

    for p in sorted(s_dir.glob("*.jpg"), key=lambda x: int(x.stem)):
        with Image.open(p) as img:
            rgb = img.convert("RGB")
            arr = np.asarray(rgb, dtype=np.float32)
            ph = imagehash.phash(rgb)

        if has_cutmix_box_rgb(arr):
            p.unlink()
            removed += 1
        else:
            kept_paths.append(p)
            seen_hashes.append(ph)

    needed = TARGET_COUNT - len(kept_paths)
    added = 0

    if needed > 0:
        candidates = []
        for p in m_dir.glob("*.jpg"):
            with Image.open(p) as img:
                w, h = img.size
                if min(w, h) < 256:
                    continue
                rgb = img.convert("RGB")
                arr = np.asarray(rgb, dtype=np.float32)
                if has_cutmix_box_rgb(arr):
                    continue
                sharp = laplacian_sharpness(arr)
                if sharp < 55.0:
                    continue
                ph = imagehash.phash(rgb)
                ph_m = imagehash.phash(ImageOps.mirror(rgb))
                candidates.append((sharp, p, ph, ph_m))

        candidates.sort(key=lambda x: x[0], reverse=True)
        for _, cand_path, ph, ph_m in candidates:
            if added >= needed:
                break
            if any((ph - h) <= 10 or (ph_m - h) <= 10 for h in seen_hashes):
                continue
            seen_hashes.append(ph)
            added += 1
            shutil.copy2(cand_path, s_dir / f"_new_{added}.jpg")

    all_final = sorted(s_dir.glob("*.jpg"))
    for idx, old_p in enumerate(all_final, start=1):
        old_p.rename(s_dir / f"_tmp_{idx}.jpg")
    for idx in range(1, len(all_final) + 1):
        (s_dir / f"_tmp_{idx}.jpg").rename(s_dir / f"{idx}.jpg")

    print(f"[{cls}] CutMix dibuang: {removed} | Pengganti ditambah: {added} | Total akhir: {len(all_final)}")
