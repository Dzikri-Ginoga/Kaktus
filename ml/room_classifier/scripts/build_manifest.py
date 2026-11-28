"""
Bangun manifest dataset clean-vs-messy dengan split TANPA kebocoran (near-duplicate).

Kenapa perlu:
  - dataset_dump_minimal hanya dideduplikasi longgar (pHash <= 4), jadi masih banyak foto kembar
    (burst shot, geser sudut, hasil augmentasi Roboflow). Kalau di-split acak, foto kembar jatuh di
    train DAN test -> akurasi test palsu tinggi.
  - dataset_train_strict adalah subset dump yang sudah dikurasi. Digabung tanpa dicek = hitung ganda.

Yang dilakukan:
  1. Gabungkan dump + strict berdasarkan sha256 (strict ditandai in_strict=True).
  2. Hitung embedding CLIP, kelompokkan foto yang mirip (cosine >= --sim) jadi satu group.
     Default memakai average-linkage agar tidak terjadi "efek rantai" (A~B, B~C -> A dan C ikut satu group
     walau tidak mirip) yang bisa menghasilkan group raksasa.
  3. Group yang berisi label campuran (foto mirip dilabeli clean DAN messy) = label noise -> dibuang.
  4. Split 80/10/10 per GROUP (bukan per foto), stratified per label, seed tetap.

Pemakaian (dari folder berisi dataset_dump_minimal & dataset_train_strict):
  python build_manifest.py --dump dataset_dump_minimal --strict dataset_train_strict --out manifest.csv
"""
import argparse
import hashlib
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components
from sklearn.cluster import AgglomerativeClustering
from sklearn.model_selection import StratifiedGroupKFold

EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def sha256_of(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def scan(root: Path) -> pd.DataFrame:
    rows = []
    for f in sorted(root.rglob("*")):
        if f.is_file() and f.suffix.lower() in EXTS:
            rows.append({"path": str(f), "label": f.parent.name, "sha256": sha256_of(f)})
    return pd.DataFrame(rows)


def embed_images(paths, batch_size=32):
    """Embedding CLIP ViT-B-32 (model yang sama dengan process_dataset.py), CPU."""
    import open_clip
    import torch
    from PIL import Image

    model, _, preprocess = open_clip.create_model_and_transforms(
        "ViT-B-32", pretrained="laion2b_s34b_b79k", device="cpu"
    )
    model.eval()
    out = []
    with torch.no_grad():
        for i in range(0, len(paths), batch_size):
            batch = []
            for p in paths[i : i + batch_size]:
                with Image.open(p) as im:
                    batch.append(preprocess(im.convert("RGB")))
            feats = model.encode_image(torch.stack(batch))
            feats = feats / feats.norm(dim=-1, keepdim=True)
            out.append(feats.numpy())
            print(f"  embedding {min(i + batch_size, len(paths))}/{len(paths)}", end="\r")
    print()
    return np.concatenate(out)


def cluster_groups(emb: np.ndarray, sim: float, linkage: str) -> np.ndarray:
    """Kembalikan label group per foto."""
    if linkage == "single":
        # Cepat, tapi rentan efek rantai: satu foto 'jembatan' bisa menyatukan ratusan foto berbeda.
        _, g = connected_components(csr_matrix(emb @ emb.T >= sim), directed=False)
        return g
    # average: sebuah foto masuk group hanya jika RATA-RATA kemiripannya ke seluruh anggota >= sim
    model = AgglomerativeClustering(
        n_clusters=None, metric="cosine", linkage="average", distance_threshold=1.0 - sim
    )
    return model.fit_predict(emb)


def save_montage(paths, out, n=48, thumb=128, cols=8):
    from PIL import Image

    paths = list(paths)[:n]
    rows = (len(paths) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * thumb, rows * thumb), "white")
    for i, p in enumerate(paths):
        with Image.open(p) as im:
            im = im.convert("RGB")
            im.thumbnail((thumb, thumb))
            sheet.paste(im, ((i % cols) * thumb, (i // cols) * thumb))
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--dump", required=True)
    ap.add_argument("--strict", required=True)
    ap.add_argument("--out", default="manifest.csv")
    ap.add_argument("--sim", type=float, default=0.90, help="ambang cosine CLIP untuk 1 group")
    ap.add_argument("--linkage", choices=["average", "single"], default="average")
    ap.add_argument("--montage", default="largest_group.jpg", help="simpan kolase group terbesar untuk dicek mata")
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--keep-conflicts", action="store_true", help="jangan buang group berlabel campuran")
    a = ap.parse_args(argv)

    dump, strict = scan(Path(a.dump)), scan(Path(a.strict))
    print(f"dump: {len(dump)} | strict: {len(strict)}")

    # 1. Gabung berdasarkan isi file (sha256)
    strict_shas = set(strict["sha256"])
    dump["in_strict"] = dump["sha256"].isin(strict_shas)
    extra = strict[~strict["sha256"].isin(set(dump["sha256"]))].copy()
    extra["in_strict"] = True
    df = pd.concat([dump, extra], ignore_index=True)
    df = df.drop_duplicates("sha256").reset_index(drop=True)
    print(f"strict yang cocok dengan dump: {int(dump['in_strict'].sum())}/{len(strict)} "
          f"| strict yang tidak ada di dump: {len(extra)}")
    print(f"pool gabungan (unik per sha256): {len(df)}")

    # 2. Group near-duplicate lewat embedding CLIP
    emb = embed_images(df["path"].tolist())
    group = cluster_groups(emb, a.sim, a.linkage)
    df["group"] = group
    df["group_size"] = df.groupby("group")["group"].transform("size")
    sizes = df.groupby("group").size().sort_values(ascending=False)
    print(f"linkage={a.linkage} sim>={a.sim} | group: {len(sizes)} | group berisi >1 foto: {(sizes > 1).sum()}")
    print("5 group terbesar (ukuran | komposisi label | jumlah in_strict):")
    for gid in sizes.index[:5]:
        sub = df[df["group"] == gid]
        print(f"  group {gid}: {len(sub)} | {sub['label'].value_counts().to_dict()} | strict={int(sub['in_strict'].sum())}")
    big = df[df["group"] == sizes.index[0]]
    save_montage(big["path"], a.montage)
    print(f"  kolase group terbesar: {a.montage}  <- BUKA dan lihat apakah isinya memang foto yang sama")

    # 3. Label noise: group dengan label campuran
    mixed = df.groupby("group")["label"].nunique()
    mixed_groups = set(mixed[mixed > 1].index)
    print(f"group berlabel campuran (indikasi label noise): {len(mixed_groups)}")
    if mixed_groups and not a.keep_conflicts:
        n_drop = int(df["group"].isin(mixed_groups).sum())
        df = df[~df["group"].isin(mixed_groups)].reset_index(drop=True)
        print(f"  -> dibuang {n_drop} foto")

    # 4. Split per group, stratified per label: 10 fold -> fold0 = test, fold1 = val, sisanya train
    sgkf = StratifiedGroupKFold(n_splits=10, shuffle=True, random_state=a.seed)
    folds = [te for _, te in sgkf.split(df, df["label"], df["group"])]
    df["split"] = "train"
    df.loc[folds[0], "split"] = "test"
    df.loc[folds[1], "split"] = "val"

    # Pastikan tidak ada group yang bocor antar split
    leak = df.groupby("group")["split"].nunique().gt(1).sum()
    assert leak == 0, f"{leak} group bocor antar split"

    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(a.out, index=False)
    print("\nJumlah foto per split x label:")
    print(df.groupby(["split", "label"]).size().unstack(fill_value=0))
    print("\nPangsa group terbesar per split (makin kecil makin beragam):")
    for sp, sub in df.groupby("split"):
        top = sub.groupby("group").size().max()
        print(f"  {sp}: group terbesar = {top} foto ({top / len(sub):.1%} dari split)")
    print("\nFoto strict per split:")
    print(df[df["in_strict"]].groupby(["split", "label"]).size().unstack(fill_value=0))
    print(f"\nManifest tersimpan: {a.out}")
    return df


if __name__ == "__main__":
    main()
