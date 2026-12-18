import { DoorOpen, ScanLine } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime, type DashboardScanItem } from "@/lib/dashboard";

function RecentActivitySkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      {Array.from({ length: 5 }).map((_, index) => (
        <div
          key={index}
          className="flex flex-col gap-2 border-b pb-3 last:border-b-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="size-9 rounded-lg" />
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-5 w-20 rounded-md" />
            <Skeleton className="h-5 w-24 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function RecentActivity({
  items,
  loading = false,
}: {
  items: readonly DashboardScanItem[];
  loading?: boolean;
}) {
  return (
    <Card className="gap-4 py-5">
      <CardHeader className="px-5">
        <CardTitle>Recent cleaning activity</CardTitle>
        <CardDescription>
          Latest completed cleaning scans in the selected date range.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-5">
        {loading ? (
          <RecentActivitySkeleton />
        ) : items.length === 0 ? (
          <EmptyState
            icon={ScanLine}
            title="No cleaning scans in this range"
            description="Completed cleaning scans with room, staff, and proof details will appear here."
            className="border-0 bg-transparent px-4 py-8"
          />
        ) : (
          <ul className="flex flex-col divide-y">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
                  >
                    <DoorOpen className="size-4" />
                  </span>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <p className="truncate font-medium">{item.roomName}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.roomFloor}
                      {item.staffName ? ` · ${item.staffName}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pl-12 sm:justify-end sm:pl-0">
                  <time
                    dateTime={item.scannedAt}
                    className="text-xs text-muted-foreground"
                  >
                    {formatDateTime(item.scannedAt)}
                  </time>
                  <Badge variant="secondary">
                    {item.status === "completed" ? "Completed" : item.status}
                  </Badge>
                  <Badge variant={item.hasProof ? "outline" : "secondary"}>
                    {item.hasProof ? "Proof available" : "No proof"}
                  </Badge>
                  {item.proofUrl ? (
                    <Button asChild variant="ghost" size="sm">
                      <a
                        href={item.proofUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        View proof
                      </a>
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

RecentActivity.displayName = "RecentActivity";
