import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  DoorOpen,
  RefreshCw,
} from "lucide-react";

import { DashboardDateFilter } from "@/components/dashboard/dashboard-date-filter";
import {
  DailyActivityChart,
  OverdueStatisticsChart,
  PerformanceTrendsChart,
} from "@/components/dashboard/dashboard-charts";
import { DashboardStatCard } from "@/components/dashboard/dashboard-stat-card";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { PageContainer } from "@/components/shared/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useDashboardOverview } from "@/hooks/use-dashboard-overview";
import { useAuth } from "@/hooks/use-auth";
import { resolvePresetRange, type DashboardDateRange } from "@/lib/dashboard";
import type { ApiError } from "@/api/client";

function RangeErrorState({
  error,
  onRetry,
}: {
  error: ApiError | null;
  onRetry: () => void;
}) {
  return (
    <Card className="border-destructive/40">
      <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
        <span
          aria-hidden="true"
          className="flex size-11 items-center justify-center rounded-full bg-destructive/10 text-destructive"
        >
          <AlertTriangle className="size-5" />
        </span>
        <div className="flex max-w-md flex-col gap-1">
          <p className="font-semibold">Unable to load dashboard data</p>
          <p role="alert" className="break-words text-sm text-muted-foreground">
            {error?.message ?? "An unexpected error occurred."}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw aria-hidden="true" />
          Retry
        </Button>
      </CardContent>
    </Card>
  );
}

export function OverviewPage() {
  const { user } = useAuth();
  const [range, setRange] = useState<DashboardDateRange>(() =>
    resolvePresetRange("7d"),
  );
  const { staticState, rangeState, retryStatic, retryRange } =
    useDashboardOverview(user, range);

  if (!user) {
    return null;
  }

  const staticData = staticState.data;
  const rangeData = rangeState.data;
  const staticLoading =
    staticState.status === "loading" || staticState.status === "idle";
  const rangeLoading =
    rangeState.status === "loading" || rangeState.status === "idle";
  const rangeError =
    rangeState.status === "error" ? (rangeState.error ?? null) : null;
  const staticError =
    staticState.status === "error" ? (staticState.error ?? null) : null;

  return (
    <PageContainer>
      <PageHeader
        title="Overview"
        description="Monitor cleaning operations, schedule compliance, and team activity at a glance."
      />

      <DashboardDateFilter value={range} onChange={setRange} />

      {staticError ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3 text-destructive">
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            <div className="flex flex-col gap-0.5">
              <p className="text-sm font-medium">
                Unable to load summary statistics
              </p>
              <p className="break-words text-sm">{staticError.message}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={retryStatic}
            className="self-start sm:self-auto"
          >
            <RefreshCw aria-hidden="true" />
            Retry
          </Button>
        </div>
      ) : null}

      {rangeError ? (
        <RangeErrorState error={rangeError} onRetry={retryRange} />
      ) : (
        <>
          <section
            aria-label="Dashboard statistics"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <DashboardStatCard
              label="Total rooms"
              value={staticData?.roomCount ?? "—"}
              description="All rooms in the workspace"
              icon={DoorOpen}
              loading={staticLoading}
            />
            <DashboardStatCard
              label="Completed cleaning tasks"
              value={rangeData?.completedCount ?? "—"}
              description="Completed scans in selected range"
              icon={CheckCircle2}
              loading={rangeLoading}
            />
            <DashboardStatCard
              label="Overdue today"
              value={rangeData?.overdueSummary?.overdue ?? "—"}
              description="Past cleaning window today"
              icon={AlertTriangle}
              loading={rangeLoading}
            />
            <DashboardStatCard
              label="Missed tasks"
              value={rangeData?.overdueSummary?.missed ?? "—"}
              description="Missed windows in selected range"
              icon={Clock}
              loading={rangeLoading}
            />
          </section>

          <section
            aria-label="Dashboard charts"
            className="grid gap-4 lg:grid-cols-2"
          >
            <DailyActivityChart
              points={rangeData?.daily ?? []}
              loading={rangeLoading}
            />
            <PerformanceTrendsChart
              points={rangeData?.daily ?? []}
              loading={rangeLoading}
            />
            <div className="lg:col-span-2">
              <OverdueStatisticsChart
                points={rangeData?.daily ?? []}
                summary={rangeData?.overdueSummary ?? null}
                loading={rangeLoading}
              />
            </div>
          </section>

          <RecentActivity
            items={rangeData?.recentScans ?? []}
            loading={rangeLoading}
          />
        </>
      )}
    </PageContainer>
  );
}

OverviewPage.displayName = "OverviewPage";
