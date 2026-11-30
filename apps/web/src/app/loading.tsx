export default function Loading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-6">
      <div className="w-full max-w-[390px] space-y-3">
        <div className="h-6 w-2/3 animate-pulse rounded-lg bg-kaktus-surface-hover" />
        <div className="h-28 animate-pulse rounded-2xl bg-kaktus-surface" />
        <div className="h-28 animate-pulse rounded-2xl bg-kaktus-surface" />
      </div>
    </div>
  );
}
