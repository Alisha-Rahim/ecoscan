interface PageSkeletonProps {
  title?: string;
}

export function PageSkeleton({ title }: PageSkeletonProps) {
  return (
    <section
      aria-busy="true"
      aria-label={title ? `Loading ${title}` : "Loading page"}
      className="flex flex-1 flex-col gap-4 px-5 py-6"
    >
      <div className="space-y-2">
        <div className="h-7 w-40 animate-pulse rounded-lg bg-green-100" />
        <div className="h-4 w-64 animate-pulse rounded-lg bg-green-50" />
      </div>
      <div className="h-28 w-full animate-pulse rounded-2xl bg-green-50" />
      <div className="h-24 w-full animate-pulse rounded-2xl bg-green-50" />
      <div className="h-24 w-full animate-pulse rounded-2xl bg-green-50" />
    </section>
  );
}
