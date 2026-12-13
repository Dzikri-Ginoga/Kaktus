import { WorkerScanFlow } from "@/features/worker/components/WorkerScanFlow";
import { getWorkerFeatureSettings } from "@/features/admin/queries/admin-queries";

export default async function WorkerScanPage() {
  const { allowManualToken } = await getWorkerFeatureSettings();

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-serif text-2xl font-semibold">Scan QR</h1>
      </header>
      <WorkerScanFlow allowManualToken={allowManualToken} />
    </div>
  );
}
