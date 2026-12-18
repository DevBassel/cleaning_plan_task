import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

type RoomsListSkeletonProps = {
  count?: number;
};

export function RoomsListSkeleton({ count = 4 }: RoomsListSkeletonProps) {
  return (
    <div
      role="status"
      aria-label="Loading rooms"
      className="grid gap-3"
    >
      {Array.from({ length: count }).map((_, index) => (
        <Card key={index} className="gap-0 py-4">
          <CardContent className="flex flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="flex min-w-0 items-start gap-3">
              <Skeleton className="size-9 shrink-0 rounded-lg" />
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-5 w-16 rounded-md" />
                  <Skeleton className="h-5 w-24 rounded-md" />
                </div>
                <Skeleton className="h-3 w-56" />
              </div>
            </div>
            <div className="flex items-center gap-2 pl-12 sm:pl-0">
              <Skeleton className="h-8 w-20 rounded-md" />
              <Skeleton className="h-8 w-16 rounded-md" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

RoomsListSkeleton.displayName = "RoomsListSkeleton";
