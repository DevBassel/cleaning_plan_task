import { Skeleton } from "@/components/ui/skeleton";

export function ProofTableSkeleton({
  rows = 5,
  columns = 6,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <div
      className="flex flex-col divide-y rounded-lg border"
      aria-busy="true"
      aria-label="Loading records"
    >
      <div
        className="hidden gap-4 bg-muted/40 px-4 py-3 md:grid"
        style={{
          gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: columns }).map((_, index) => (
          <Skeleton key={index} className="h-3.5 w-20" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div
          key={rowIndex}
          className="flex flex-col gap-2.5 px-4 py-3.5 md:grid md:items-center md:gap-4"
          style={{
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: columns }).map((_, colIndex) => (
            <div key={colIndex} className="flex flex-col gap-1.5">
              <Skeleton
                className={
                  colIndex === 0
                    ? "h-4 w-32"
                    : colIndex === columns - 1
                      ? "h-7 w-20"
                      : "h-4 w-24"
                }
              />
              {colIndex === 0 ? <Skeleton className="h-3 w-20" /> : null}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

ProofTableSkeleton.displayName = "ProofTableSkeleton";
