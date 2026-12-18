import type { OverdueReportSummary } from "@/api/reports.api";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { DailyActivityPoint } from "@/lib/dashboard";
import { cn } from "@/lib/utils";

type BarSeries = {
  key: string;
  label: string;
  colorClass: string;
  values: number[];
};

function ChartSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-52 w-full" />
    </div>
  );
}

function ChartEmpty({ message }: { message: string }) {
  return (
    <div className="flex h-52 items-center justify-center rounded-lg border border-dashed px-4 text-center text-sm text-muted-foreground">
      {message}
    </div>
  );
}

function ChartLegend({ series }: { series: readonly BarSeries[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {series.map((item) => (
        <span key={item.key} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={cn("size-2.5 rounded-sm", item.colorClass)}
          />
          {item.label}
        </span>
      ))}
    </div>
  );
}

function BarChart({
  labels,
  series,
  ariaLabel,
}: {
  labels: readonly string[];
  series: readonly BarSeries[];
  ariaLabel: string;
}) {
  const values = series.flatMap((item) => item.values);
  const maxValue = Math.max(1, ...values);
  const labelStride = Math.max(1, Math.ceil(labels.length / 10));
  const compactBars = labels.length > 45;

  return (
    <div className="flex flex-col gap-3">
      <ChartLegend series={series} />
      <div
        role="img"
        aria-label={ariaLabel}
        className="flex h-52 items-stretch gap-1 overflow-x-auto pb-1"
      >
        {labels.map((label, index) => {
          const showLabel =
            labels.length <= 14 ||
            index % labelStride === 0 ||
            index === labels.length - 1;
          const pointTitle = `${label}: ${series
            .map((item) => `${item.label} ${item.values[index] ?? 0}`)
            .join(", ")}`;

          return (
            <div
              key={`${label}-${index}`}
              title={pointTitle}
              className={cn(
                "flex flex-1 flex-col items-center gap-1",
                compactBars ? "min-w-3" : "min-w-5",
              )}
            >
              <div className="flex h-44 w-full items-end justify-center gap-0.5">
                {series.map((item) => {
                  const value = item.values[index] ?? 0;
                  const height =
                    value > 0
                      ? `${Math.max(3, (value / maxValue) * 100)}%`
                      : "0%";
                  return (
                    <div
                      key={item.key}
                      aria-hidden="true"
                      className={cn(
                        "w-full max-w-2.5 rounded-t-sm",
                        item.colorClass,
                      )}
                      style={{ height }}
                    />
                  );
                })}
              </div>
              <span
                className={cn(
                  "h-4 w-full truncate text-center text-[10px] leading-4 text-muted-foreground",
                  !showLabel && "invisible",
                )}
              >
                {label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DailyActivityChart({
  points,
  loading = false,
}: {
  points: readonly DailyActivityPoint[];
  loading?: boolean;
}) {
  const completedValues = points.map((point) => point.completed);
  const hasData = completedValues.some((value) => value > 0);

  return (
    <Card className="gap-4 py-5">
      <CardHeader className="px-5">
        <CardTitle>Daily cleaning activity</CardTitle>
        <CardDescription>
          Completed cleaning scans recorded per day.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-5">
        {loading ? (
          <ChartSkeleton />
        ) : !hasData ? (
          <ChartEmpty message="No completed scans in this date range." />
        ) : (
          <BarChart
            labels={points.map((point) => point.label)}
            series={[
              {
                key: "completed",
                label: "Completed",
                colorClass: "bg-chart-1",
                values: completedValues,
              },
            ]}
            ariaLabel="Daily completed cleaning scans"
          />
        )}
      </CardContent>
    </Card>
  );
}

DailyActivityChart.displayName = "DailyActivityChart";

export function PerformanceTrendsChart({
  points,
  loading = false,
}: {
  points: readonly DailyActivityPoint[];
  loading?: boolean;
}) {
  const completedValues = points.map((point) => point.completed);
  const missedValues = points.map((point) => point.missed);
  const overdueValues = points.map((point) => point.overdue);
  const hasData = points.some(
    (point) => point.completed + point.missed + point.overdue > 0,
  );

  return (
    <Card className="gap-4 py-5">
      <CardHeader className="px-5">
        <CardTitle>Cleaning performance trends</CardTitle>
        <CardDescription>
          Completed scans compared with missed and overdue schedule
          occurrences.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-5">
        {loading ? (
          <ChartSkeleton />
        ) : !hasData ? (
          <ChartEmpty message="No performance activity in this date range." />
        ) : (
          <BarChart
            labels={points.map((point) => point.label)}
            series={[
              {
                key: "completed",
                label: "Completed scans",
                colorClass: "bg-chart-1",
                values: completedValues,
              },
              {
                key: "missed",
                label: "Missed",
                colorClass: "bg-chart-4",
                values: missedValues,
              },
              {
                key: "overdue",
                label: "Overdue",
                colorClass: "bg-chart-5",
                values: overdueValues,
              },
            ]}
            ariaLabel="Daily completed scans compared with missed and overdue schedule occurrences"
          />
        )}
      </CardContent>
    </Card>
  );
}

PerformanceTrendsChart.displayName = "PerformanceTrendsChart";

export function OverdueStatisticsChart({
  points,
  summary,
  loading = false,
}: {
  points: readonly DailyActivityPoint[];
  summary: OverdueReportSummary | null;
  loading?: boolean;
}) {
  const missedValues = points.map((point) => point.missed);
  const overdueValues = points.map((point) => point.overdue);
  const hasData = points.some(
    (point) => point.missed + point.overdue > 0,
  );

  return (
    <Card className="gap-4 py-5">
      <CardHeader className="px-5">
        <CardTitle>Overdue cleaning statistics</CardTitle>
        <CardDescription>
          Overdue occurrences today and missed occurrences across the selected
          range.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-5">
        {loading ? (
          <ChartSkeleton />
        ) : !summary ? (
          <ChartEmpty message="Overdue statistics are unavailable." />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">Overdue today</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {summary.overdue}
                </p>
              </div>
              <div className="rounded-lg border bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">Missed in range</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {summary.missed}
                </p>
              </div>
            </div>
            {!hasData ? (
              <ChartEmpty message="No overdue or missed cleanings in this date range." />
            ) : (
              <BarChart
                labels={points.map((point) => point.label)}
                series={[
                  {
                    key: "missed",
                    label: "Missed",
                    colorClass: "bg-chart-4",
                    values: missedValues,
                  },
                  {
                    key: "overdue",
                    label: "Overdue",
                    colorClass: "bg-chart-5",
                    values: overdueValues,
                  },
                ]}
                ariaLabel="Daily missed and overdue schedule occurrences"
              />
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

OverdueStatisticsChart.displayName = "OverdueStatisticsChart";
