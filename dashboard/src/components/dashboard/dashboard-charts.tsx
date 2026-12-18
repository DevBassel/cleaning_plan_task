import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";

import type { OverdueReportSummary } from "@/api/reports.api";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRangeLabel, type DailyActivityPoint } from "@/lib/dashboard";
import { cn } from "@/lib/utils";

type BarSeries = {
  key: string;
  label: string;
  colorClass: string;
  values: number[];
};

type HoveredPoint = {
  index: number;
  rect: DOMRect;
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

function ChartTooltip({
  hovered,
  title,
  series,
  tooltipRef,
}: {
  hovered: HoveredPoint;
  title: string;
  series: readonly BarSeries[];
  tooltipRef: RefObject<HTMLDivElement | null>;
}) {
  return createPortal(
    <div
      ref={tooltipRef}
      role="tooltip"
      className="pointer-events-none fixed left-0 top-0 z-50 w-max min-w-44 max-w-64 rounded-lg border bg-popover px-3 py-2 text-popover-foreground shadow-lg"
    >
      <p className="text-xs font-semibold">{title}</p>
      <dl className="mt-2 flex flex-col gap-1.5">
        {series.map((item) => (
          <div
            key={item.key}
            className="flex items-center justify-between gap-4 text-xs"
          >
            <dt className="flex items-center gap-1.5 text-muted-foreground">
              <span
                aria-hidden="true"
                className={cn(
                  "size-2.5 shrink-0 rounded-sm",
                  item.colorClass,
                )}
              />
              {item.label}
            </dt>
            <dd className="font-medium tabular-nums">
              {item.values[hovered.index] ?? 0}
            </dd>
          </div>
        ))}
      </dl>
    </div>,
    document.body,
  );
}

function BarChart({
  labels,
  pointTitles,
  series,
  ariaLabel,
}: {
  labels: readonly string[];
  pointTitles?: readonly string[];
  series: readonly BarSeries[];
  ariaLabel: string;
}) {
  const [hovered, setHovered] = useState<HoveredPoint | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const values = series.flatMap((item) => item.values);
  const maxValue = Math.max(1, ...values);
  const labelStride = Math.max(1, Math.ceil(labels.length / 10));
  const compactBars = labels.length > 45;

  useLayoutEffect(() => {
    const tooltip = tooltipRef.current;
    if (!hovered || !tooltip) {
      return;
    }

    const margin = 8;
    const gap = 10;
    const tooltipRect = tooltip.getBoundingClientRect();
    const centerX = hovered.rect.left + hovered.rect.width / 2;
    const left = Math.min(
      Math.max(margin, centerX - tooltipRect.width / 2),
      window.innerWidth - tooltipRect.width - margin,
    );
    let top = hovered.rect.top - tooltipRect.height - gap;
    if (top < margin) {
      top = hovered.rect.bottom + gap;
    }
    top = Math.min(
      Math.max(margin, top),
      window.innerHeight - tooltipRect.height - margin,
    );

    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  }, [hovered]);

  useEffect(() => {
    if (!hovered) {
      return;
    }

    const dismiss = () => setHovered(null);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [hovered]);

  const showPoint = (index: number, element: HTMLElement) => {
    setHovered({ index, rect: element.getBoundingClientRect() });
  };

  const hoveredTitle = hovered
    ? (pointTitles?.[hovered.index] ?? labels[hovered.index])
    : null;

  return (
    <div className="flex flex-col gap-3">
      <ChartLegend series={series} />
      <div
        role="group"
        aria-label={ariaLabel}
        className="flex h-52 items-stretch gap-1 overflow-x-auto pb-1"
      >
        {labels.map((label, index) => {
          const showLabel =
            labels.length <= 14 ||
            index % labelStride === 0 ||
            index === labels.length - 1;
          const pointTitle = `${pointTitles?.[index] ?? label}: ${series
            .map((item) => `${item.label} ${item.values[index] ?? 0}`)
            .join(", ")}`;

          return (
            <div
              key={`${label}-${index}`}
              tabIndex={0}
              aria-label={pointTitle}
              onMouseEnter={(event) => showPoint(index, event.currentTarget)}
              onMouseLeave={() => setHovered(null)}
              onFocus={(event) => showPoint(index, event.currentTarget)}
              onBlur={() => setHovered(null)}
              className={cn(
                "flex flex-1 flex-col items-center gap-1 rounded-sm outline-none transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring",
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
      {hovered && hoveredTitle ? (
        <ChartTooltip
          hovered={hovered}
          title={hoveredTitle}
          series={series}
          tooltipRef={tooltipRef}
        />
      ) : null}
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
            pointTitles={points.map((point) =>
              formatRangeLabel(point.date, point.date),
            )}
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
            pointTitles={points.map((point) =>
              formatRangeLabel(point.date, point.date),
            )}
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
                pointTitles={points.map((point) =>
                  formatRangeLabel(point.date, point.date),
                )}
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
