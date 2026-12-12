export default function AdminWorkerLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-3 w-28 rounded bg-kaktus-surface-alt" />
        <div className="h-8 w-56 rounded bg-kaktus-surface-alt" />
        <div className="h-4 w-80 rounded bg-kaktus-surface-alt" />
      </div>

      <div className="h-20 rounded-2xl border border-kaktus-border bg-kaktus-surface" />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="h-24 rounded-2xl border border-kaktus-border bg-kaktus-surface" />
        <div className="h-24 rounded-2xl border border-kaktus-border bg-kaktus-surface" />
        <div className="h-24 rounded-2xl border border-kaktus-border bg-kaktus-surface" />
      </div>

      <div className="space-y-3 rounded-2xl border border-kaktus-border bg-kaktus-surface p-5">
        <div className="h-6 w-44 rounded bg-kaktus-surface-alt" />
        <div className="h-10 w-full rounded-xl bg-kaktus-surface-alt" />
        <div className="h-12 w-full rounded-xl bg-kaktus-surface-alt" />
        <div className="h-12 w-full rounded-xl bg-kaktus-surface-alt" />
        <div className="h-12 w-full rounded-xl bg-kaktus-surface-alt" />
      </div>
    </div>
  );
}
