export const WORKER_STATUS_LABEL: Record<string, string> = {
  VALID: "VALID — sesuai jadwal dan ruangan",
  TANPA_JADWAL: "TANPA JADWAL — tidak ada shift aktif",
  BUKAN_PETUGAS: "BUKAN PETUGAS — ruangan bukan tanggung jawab Anda",
  DI_LUAR_JAM: "DI LUAR JAM — di luar rentang shift",
  MERAGUKAN: "MERAGUKAN — validasi manual diperlukan (kode/jadwal tidak jelas)",
};

export function workerStatusClass(status: string) {
  if (status === "VALID")
    return "border-kaktus-green/30 bg-kaktus-green-dark text-kaktus-green";
  if (
    status === "TANPA_JADWAL" ||
    status === "DI_LUAR_JAM" ||
    status === "MERAGUKAN"
  )
    return "border-kaktus-amber/30 bg-kaktus-amber-dark text-kaktus-amber";
  return "border-kaktus-danger/30 bg-kaktus-danger-dark text-kaktus-danger";
}
