import { WorkerScanFlow } from "@/features/worker/components/WorkerScanFlow";

export default function WorkerScanPage() {
  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[2px] text-kaktus-green">
          Validasi ruangan
        </p>
        <h1 className="mt-2 font-serif text-2xl font-semibold">Scan QR</h1>
      </header>
      <WorkerScanFlow />
    </div>
  );
}
