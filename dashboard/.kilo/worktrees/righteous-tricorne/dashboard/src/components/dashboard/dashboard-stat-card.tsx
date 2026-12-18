import type { LucideIcon } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

type DashboardStatCardProps = {
  label: string;
  value: string | number;
  description?: string;
  icon: LucideIcon;
  loading?: boolean;
};

export function DashboardStatCard({
  label,
  value,
  description,
  icon: Icon,
  loading = false,
}: DashboardStatCardProps) {
  return (
    <Card
      className="gap-4 py-5"
      aria-busy={loading}
      data-slot="dashboard-stat-card"
    >
      <CardContent className="flex items-start justify-between gap-3 px-5">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          {loading ? (
            <>
              <Skeleton className="mt-1 h-8 w-20" />
              {description ? (
                <Skeleton className="mt-1 h-3 w-32" />
              ) : null}
            </>
          ) : (
            <>
              <p className="text-2xl font-bold tracking-tight sm:text-3xl">
                {value}
              </p>
              {description ? (
                <p className="break-words text-xs text-muted-foreground">
                  {description}
                </p>
              ) : null}
            </>
          )}
        </div>
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
        >
          <Icon className="size-4" />
        </span>
      </CardContent>
    </Card>
  );
}

DashboardStatCard.displayName = "DashboardStatCard";
