"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  KeyRound,
  Loader2,
  Pencil,
  Power,
  QrCode,
  Search,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import {
  createWorkerAction,
  deleteWorkerAction,
  resetWorkerPasswordAction,
  toggleWorkerActiveAction,
  updateWorkerAction,
  updateWorkerFeatureSettingAction,
} from "@/features/admin/actions/admin-actions";

export type WorkerListItem = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  isActive: boolean;
  createdAt: string;
  shiftsCount: number;
  reportsCount: number;
};

type StatusFilter = "all" | "active" | "inactive";
type ActiveModal =
  | { type: "create" }
  | { type: "edit"; worker: WorkerListItem }
  | { type: "password"; worker: WorkerListItem }
  | { type: "delete"; worker: WorkerListItem }
  | null;

export function WorkerManagementPanel({
  initialWorkers,
  initialAllowManualToken,
}: {
  initialWorkers: WorkerListItem[];
  initialAllowManualToken: boolean;
}) {
  const [workers, setWorkers] = useState<WorkerListItem[]>(initialWorkers);
  const [allowManualToken, setAllowManualToken] = useState(
    initialAllowManualToken,
  );
  const [savingFeature, setSavingFeature] = useState(false);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [modal, setModal] = useState<ActiveModal>(null);
  const [pendingToggleId, setPendingToggleId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formPassword, setFormPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, startSubmit] = useTransition();

  const counts = useMemo(() => {
    let active = 0;
    for (const w of workers) {
      if (w.isActive) active += 1;
    }
    return {
      total: workers.length,
      active,
      inactive: workers.length - active,
    };
  }, [workers]);

  const filteredWorkers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return workers.filter((w) => {
      if (statusFilter === "active" && !w.isActive) return false;
      if (statusFilter === "inactive" && w.isActive) return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        w.phone.toLowerCase().includes(q) ||
        (w.email ?? "").toLowerCase().includes(q)
      );
    });
  }, [workers, query, statusFilter]);

  const closeModal = () => {
    setModal(null);
    setFormError(null);
    setFormPassword("");
  };

  const openCreateModal = () => {
    setFormName("");
    setFormPhone("");
    setFormEmail("");
    setFormPassword("");
    setFormError(null);
    setModal({ type: "create" });
  };

  const openEditModal = (worker: WorkerListItem) => {
    setFormName(worker.name);
    setFormPhone(worker.phone);
    setFormEmail(worker.email ?? "");
    setFormError(null);
    setModal({ type: "edit", worker });
  };

  const openPasswordModal = (worker: WorkerListItem) => {
    setFormPassword("");
    setFormError(null);
    setModal({ type: "password", worker });
  };

  const openDeleteModal = (worker: WorkerListItem) => {
    setFormError(null);
    setModal({ type: "delete", worker });
  };

  const handleToggleManualToken = async () => {
    const nextValue = !allowManualToken;
    setAllowManualToken(nextValue);
    setSavingFeature(true);
    setFeedback(null);

    const res = await updateWorkerFeatureSettingAction({
      allowManualToken: nextValue,
    });
    setSavingFeature(false);

    if (!res.success) {
      setAllowManualToken(!nextValue);
      setFeedback({ ok: false, message: res.error });
      return;
    }

    setFeedback({
      ok: true,
      message: nextValue
        ? "Input manual kode ruangan diaktifkan. Worker dapat scan QR atau ketik kode."
        : "Input manual kode ruangan dinonaktifkan. Worker kini wajib menggunakan Scan QR.",
    });
  };

  const handleToggleActive = async (worker: WorkerListItem) => {
    const nextActive = !worker.isActive;
    setPendingToggleId(worker.id);
    setFeedback(null);

    // Optimistic update
    setWorkers((prev) =>
      prev.map((item) =>
        item.id === worker.id ? { ...item, isActive: nextActive } : item,
      ),
    );

    const res = await toggleWorkerActiveAction({
      workerId: worker.id,
      isActive: nextActive,
    });
    setPendingToggleId(null);

    if (!res.success) {
      // Rollback
      setWorkers((prev) =>
        prev.map((item) =>
          item.id === worker.id ? { ...item, isActive: !nextActive } : item,
        ),
      );
      setFeedback({ ok: false, message: res.error });
      return;
    }

    setFeedback({
      ok: true,
      message: nextActive
        ? `Akun ${worker.name} diaktifkan kembali.`
        : `Akun ${worker.name} dinonaktifkan dan tidak bisa login.`,
    });
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    startSubmit(async () => {
      const res = await createWorkerAction({
        name: formName,
        phone: formPhone,
        email: formEmail,
        password: formPassword,
      });
      if (!res.success) {
        setFormError(res.error);
        return;
      }
      setWorkers((prev) =>
        [res.worker, ...prev].sort((a, b) => {
          if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
          return a.name.localeCompare(b.name, "id");
        }),
      );
      setFeedback({
        ok: true,
        message: `Worker ${res.worker.name} berhasil ditambahkan.`,
      });
      closeModal();
    });
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (modal?.type !== "edit") return;
    setFormError(null);
    const targetId = modal.worker.id;
    startSubmit(async () => {
      const res = await updateWorkerAction({
        workerId: targetId,
        name: formName,
        phone: formPhone,
        email: formEmail,
      });
      if (!res.success) {
        setFormError(res.error);
        return;
      }
      setWorkers((prev) =>
        prev
          .map((item) =>
            item.id === targetId
              ? {
                  ...item,
                  name: res.worker.name,
                  phone: res.worker.phone,
                  email: res.worker.email,
                }
              : item,
          )
          .sort((a, b) => {
            if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
            return a.name.localeCompare(b.name, "id");
          }),
      );
      setFeedback({
        ok: true,
        message: `Profil ${res.worker.name} berhasil diperbarui.`,
      });
      closeModal();
    });
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (modal?.type !== "password") return;
    setFormError(null);
    const target = modal.worker;
    startSubmit(async () => {
      const res = await resetWorkerPasswordAction({
        workerId: target.id,
        newPassword: formPassword,
      });
      if (!res.success) {
        setFormError(res.error);
        return;
      }
      setFeedback({
        ok: true,
        message: `Password ${target.name} berhasil direset.`,
      });
      closeModal();
    });
  };

  const handleDeleteConfirm = () => {
    if (modal?.type !== "delete") return;
    setFormError(null);
    const target = modal.worker;
    startSubmit(async () => {
      const res = await deleteWorkerAction(target.id);
      if (!res.success) {
        setFormError(res.error);
        return;
      }
      setWorkers((prev) => prev.filter((item) => item.id !== target.id));
      setFeedback({
        ok: true,
        message: `Akun ${target.name} berhasil dihapus.`,
      });
      closeModal();
    });
  };

  return (
    <div className="space-y-6">
      {/* Pengaturan Fitur Portal Worker */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-xl bg-kaktus-green-dark p-2.5 text-kaktus-green">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold">
                Izinkan Input Manual Kode Ruangan
              </p>
              <p className="mt-0.5 text-xs text-kaktus-muted">
                {allowManualToken
                  ? "Aktif: Worker dapat memindai QR kamera atau mengetik kode ruangan manual di /worker/scan."
                  : "Nonaktif: Worker wajib menggunakan kamera Scan QR ruangan (input manual disembunyikan & ditolak server)."}
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={allowManualToken}
            disabled={savingFeature}
            onClick={() => void handleToggleManualToken()}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors disabled:opacity-60 ${
              allowManualToken
                ? "border-kaktus-green bg-kaktus-green-solid"
                : "border-kaktus-border bg-kaktus-surface-alt"
            }`}
          >
            <span className="sr-only">Toggle input manual kode ruangan</span>
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                allowManualToken ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </CardContent>
      </Card>

      {/* Ringkasan Metrik */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs text-kaktus-muted">Total Worker</p>
            <p className="mt-2 text-2xl font-semibold">{counts.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs text-kaktus-muted">Worker Aktif</p>
            <p className="mt-2 text-2xl font-semibold text-kaktus-green">
              {counts.active}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs text-kaktus-muted">Worker Nonaktif</p>
            <p className="mt-2 text-2xl font-semibold text-kaktus-muted">
              {counts.inactive}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
            feedback.ok
              ? "border-kaktus-green/30 bg-kaktus-green-dark text-kaktus-green"
              : "border-kaktus-danger/30 bg-kaktus-danger-dark text-kaktus-danger"
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.ok && <CheckCircle2 className="h-4 w-4 shrink-0" />}
            {feedback.message}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="opacity-70 hover:opacity-100"
            aria-label="Tutup pesan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Daftar Worker + Toolbar */}
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Daftar Akun Worker</CardTitle>
            <p className="mt-1 text-xs text-kaktus-muted">
              Kelola akun login, profil, password, dan status aktif petugas.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/jadwal"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-kaktus-border px-3.5 text-xs font-medium text-kaktus-text hover:bg-kaktus-surface-alt"
            >
              <CalendarClock className="h-4 w-4 text-kaktus-green" />
              Kelola Jadwal Shift
            </Link>
            <Button type="button" size="sm" onClick={openCreateModal}>
              <UserPlus className="h-4 w-4" />
              Tambah Worker
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Search & Status Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[220px] flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-kaktus-muted" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nama, HP, atau email..."
                className="h-10 pl-9 text-xs"
              />
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-kaktus-border bg-kaktus-surface-alt p-1">
              {(
                [
                  ["all", "Semua"],
                  ["active", "Aktif"],
                  ["inactive", "Nonaktif"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setStatusFilter(value)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    statusFilter === value
                      ? "bg-kaktus-green-solid text-kaktus-green-ink"
                      : "text-kaktus-muted hover:text-kaktus-text"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-sm">
              <thead className="border-b border-kaktus-border text-xs text-kaktus-muted">
                <tr>
                  <th className="pb-3 pr-3 font-medium">Nama</th>
                  <th className="pb-3 pr-3 font-medium">Kontak</th>
                  <th className="pb-3 pr-3 font-medium">Aktivitas</th>
                  <th className="pb-3 pr-3 font-medium">Status</th>
                  <th className="pb-3 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-kaktus-border">
                {filteredWorkers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 text-center text-xs text-kaktus-muted"
                    >
                      Tidak ada akun worker yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredWorkers.map((w) => {
                    const hasHistory = w.shiftsCount > 0 || w.reportsCount > 0;
                    const toggling = pendingToggleId === w.id;
                    return (
                      <tr key={w.id}>
                        <td className="py-3 pr-3 font-medium">{w.name}</td>
                        <td className="py-3 pr-3 text-xs text-kaktus-muted">
                          <p className="font-mono text-kaktus-text">
                            {w.phone}
                          </p>
                          <p>{w.email ?? "—"}</p>
                        </td>
                        <td className="py-3 pr-3 text-xs text-kaktus-muted">
                          {w.shiftsCount} shift · {w.reportsCount} laporan
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`inline-flex rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                              w.isActive
                                ? "bg-kaktus-green-dark text-kaktus-green"
                                : "bg-kaktus-danger-dark text-kaktus-danger"
                            }`}
                          >
                            {w.isActive ? "Aktif" : "Nonaktif"}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-8 px-2.5 text-xs"
                              onClick={() => openEditModal(w)}
                              title="Edit profil"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-8 px-2.5 text-xs"
                              onClick={() => openPasswordModal(w)}
                              title="Reset password"
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              Password
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              className="h-8 px-2.5 text-xs"
                              disabled={toggling}
                              onClick={() => void handleToggleActive(w)}
                              title={
                                w.isActive
                                  ? "Nonaktifkan akun"
                                  : "Aktifkan akun"
                              }
                            >
                              {toggling ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Power className="h-3.5 w-3.5" />
                              )}
                              {w.isActive ? "Nonaktifkan" : "Aktifkan"}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className={`h-8 px-2.5 text-xs ${
                                hasHistory
                                  ? "opacity-45"
                                  : "border-kaktus-danger/40 text-kaktus-danger hover:bg-kaktus-danger-dark"
                              }`}
                              disabled={hasHistory}
                              onClick={() => openDeleteModal(w)}
                              title={
                                hasHistory
                                  ? "Tidak bisa dihapus karena sudah punya riwayat shift/laporan. Gunakan Nonaktifkan."
                                  : "Hapus akun worker"
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Modal Dialog */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-kaktus-border bg-kaktus-surface p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-lg font-semibold">
                {modal.type === "create" && "Tambah Worker Baru"}
                {modal.type === "edit" && `Edit Worker: ${modal.worker.name}`}
                {modal.type === "password" &&
                  `Reset Password: ${modal.worker.name}`}
                {modal.type === "delete" && "Hapus Akun Worker"}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg p-1 text-kaktus-muted hover:bg-kaktus-surface-alt hover:text-kaktus-text"
                aria-label="Tutup modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <p className="mt-3 rounded-xl border border-kaktus-danger/30 bg-kaktus-danger-dark p-3 text-xs text-kaktus-danger">
                {formError}
              </p>
            )}

            {(modal.type === "create" || modal.type === "edit") && (
              <form
                onSubmit={
                  modal.type === "create"
                    ? handleCreateSubmit
                    : handleEditSubmit
                }
                className="mt-4 space-y-4"
              >
                <div className="space-y-1.5">
                  <Label htmlFor="worker-name">Nama lengkap *</Label>
                  <Input
                    id="worker-name"
                    required
                    minLength={2}
                    maxLength={100}
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Contoh: Bima Satrio"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="worker-phone">Nomor HP *</Label>
                  <Input
                    id="worker-phone"
                    required
                    minLength={9}
                    maxLength={20}
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="Contoh: 081234567890"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="worker-email">Email (opsional)</Label>
                  <Input
                    id="worker-email"
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="worker@kaktuscoffee.com"
                  />
                </div>
                {modal.type === "create" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="worker-password">Password awal *</Label>
                    <Input
                      id="worker-password"
                      type="password"
                      required
                      minLength={8}
                      maxLength={100}
                      value={formPassword}
                      onChange={(e) => setFormPassword(e.target.value)}
                      placeholder="Minimal 8 karakter"
                    />
                  </div>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={closeModal}
                    disabled={isSubmitting}
                  >
                    Batal
                  </Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    {modal.type === "create"
                      ? "Simpan Worker"
                      : "Simpan Perubahan"}
                  </Button>
                </div>
              </form>
            )}

            {modal.type === "password" && (
              <form onSubmit={handlePasswordSubmit} className="mt-4 space-y-4">
                <p className="text-xs text-kaktus-muted">
                  Masukkan password baru untuk{" "}
                  <span className="font-medium text-kaktus-text">
                    {modal.worker.name}
                  </span>{" "}
                  ({modal.worker.phone}).
                </p>
                <div className="space-y-1.5">
                  <Label htmlFor="reset-password">Password baru *</Label>
                  <Input
                    id="reset-password"
                    type="password"
                    required
                    minLength={8}
                    maxLength={100}
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder="Minimal 8 karakter"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={closeModal}
                    disabled={isSubmitting}
                  >
                    Batal
                  </Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    Reset Password
                  </Button>
                </div>
              </form>
            )}

            {modal.type === "delete" && (
              <div className="mt-4 space-y-4">
                <p className="text-sm text-kaktus-muted">
                  Yakin ingin menghapus permanen akun{" "}
                  <span className="font-semibold text-kaktus-text">
                    {modal.worker.name}
                  </span>{" "}
                  ({modal.worker.phone})? Aksi ini tidak dapat dibatalkan.
                </p>
                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={closeModal}
                    disabled={isSubmitting}
                  >
                    Batal
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="border-kaktus-danger/50 bg-kaktus-danger-dark text-kaktus-danger hover:bg-kaktus-danger hover:text-white"
                    onClick={handleDeleteConfirm}
                    disabled={isSubmitting}
                  >
                    {isSubmitting && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    Hapus Permanen
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
