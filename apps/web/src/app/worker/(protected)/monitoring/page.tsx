import { MonitoringForm } from "@/features/worker/components/MonitoringForm";
import { validateRoomTokenAction } from "@/features/worker/actions/worker-actions";

export default async function WorkerMonitoringPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; via?: string }>;
}) {
  const params = await searchParams;
  const via = params.via === "qr" ? "qr" : "manual";
  const validation = params.token
    ? await validateRoomTokenAction(params.token)
    : undefined;
  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[2px] text-kaktus-green">
          Checklist ruangan
        </p>
        <h1 className="mt-2 font-serif text-2xl font-semibold">Monitoring</h1>
        <p className="mt-1 text-xs text-kaktus-muted">
          Status validasi ditentukan server berdasarkan shift dan waktu WIB.
        </p>
      </header>
      <MonitoringForm
        initialToken={params.token}
        initialVia={via}
        initialValidation={validation}
      />
    </div>
  );
}
