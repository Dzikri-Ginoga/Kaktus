import { MonitoringForm } from "@/features/worker/components/MonitoringForm";
import { validateRoomTokenAction } from "@/features/worker/actions/worker-actions";
import { getWorkerFeatureSettings } from "@/features/admin/queries/admin-queries";

export default async function WorkerMonitoringPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; via?: string }>;
}) {
  const [params, settings] = await Promise.all([
    searchParams,
    getWorkerFeatureSettings(),
  ]);
  const via = params.via === "qr" ? "qr" : "manual";
  const allowInitialToken = Boolean(
    params.token && (via === "qr" || settings.allowManualToken),
  );
  const validation =
    allowInitialToken && params.token
      ? await validateRoomTokenAction(params.token, via)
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
        initialToken={allowInitialToken ? params.token : undefined}
        initialVia={via}
        initialValidation={validation}
        allowManualToken={settings.allowManualToken}
        cameraOnly={settings.cameraOnly}
        geofenceEnabled={settings.geofenceEnabled}
        cafeLatitude={settings.cafeLatitude}
        cafeLongitude={settings.cafeLongitude}
        geofenceRadiusMeters={settings.geofenceRadiusMeters}
      />
    </div>
  );
}
