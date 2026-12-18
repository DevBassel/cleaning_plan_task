import { useMemo, useState } from "react";
import {
  CheckCircle2,
  DoorOpen,
  Filter,
  RefreshCw,
} from "lucide-react";
import { Link } from "react-router";

import type { ApiError } from "@/api/client";
import type { OverdueReportResponse } from "@/api/reports.api";
import { OverdueStatusBadge } from "@/components/proof-trail/proof-trail-badges";
import { ProofTableSkeleton } from "@/components/proof-trail/proof-trail-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  filterOverdueItemsByStatus,
  truncateIdentifier,
  type OverdueStatusFilter,
} from "@/lib/proof-trail";
import {
  formatCalendarDate,
  formatTimeWindow,
  getFrequencyLabel,
} from "@/lib/rooms";
import { cn } from "@/lib/utils";

type ProofOverdueSectionProps = {
  report: OverdueReportResponse | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: ApiError | null;
  onRefresh: () => void;
  onFilterByRoom: (roomId: string) => void;
  onFilterByStaff: (staffId: string) => void;
};

export function ProofOverdueSection({
  report,
  isLoading,
  isRefreshing,
  error,
  onRefresh,
  onFilterByRoom,
  onFilterByStaff,
}: ProofOverdueSectionProps) {
  const [statusFilter, setStatusFilter] = useState<OverdueStatusFilter>("all");

  const visibleItems = useMemo(
    () => filterOverdueItemsByStatus(report?.data ?? [], statusFilter),
    [report?.data, statusFilter],
  );

  const summary = report?.summary;

  return (
    <Card className="gap-4 py-5">
      <CardHeader className="flex flex-col gap-3 px-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Overdue &amp; missed cleanings</CardTitle>
            {summary ? (
              <Badge variant="secondary">
                {summary.total} {summary.total === 1 ? "issue" : "issues"}
              </Badge>
            ) : null}
          </div>
          <CardDescription>
            Schedule compliance evaluated by the backend via{" "}
            <code className="font-mono text-xs">GET /reports/overdue</code>
            {report?.filters.time_zone
              ? ` (${report.filters.time_zone}).`
              : "."}
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/rooms">
              <DoorOpen aria-hidden="true" className="size-3.5" />
              Manage rooms
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={isLoading || isRefreshing}
          >
            <RefreshCw
              aria-hidden="true"
              className={cn("size-3.5", isRefreshing && "animate-spin")}
            />
            Refresh
          </Button>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4 px-5">
        {summary && summary.total > 0 ? (
          <div
            role="group"
            aria-label="Filter overdue records by status"
            className="flex flex-wrap items-center gap-2"
          >
            <Button
              type="button"
              size="sm"
              variant={statusFilter === "all" ? "default" : "outline"}
              aria-pressed={statusFilter === "all"}
              onClick={() => setStatusFilter("all")}
            >
              All ({summary.total})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={statusFilter === "overdue" ? "default" : "outline"}
              aria-pressed={statusFilter === "overdue"}
              onClick={() => setStatusFilter("overdue")}
            >
              Overdue ({summary.overdue})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={statusFilter === "missed" ? "default" : "outline"}
              aria-pressed={statusFilter === "missed"}
              onClick={() => setStatusFilter("missed")}
            >
              Missed ({summary.missed})
            </Button>
          </div>
        ) : null}

        {isLoading ? (
          <ProofTableSkeleton rows={4} columns={6} />
        ) : error ? (
          <ErrorState
            title="Unable to load overdue cleaning report"
            error={error}
            onRetry={onRefresh}
          />
        ) : !report || report.data.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="No overdue or missed cleanings"
            description="All scheduled cleaning windows in the selected period and filters are compliant."
          />
        ) : visibleItems.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title={`No ${statusFilter} records in this view`}
            description="Switch the status filter back to All to inspect the other non-compliant records."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStatusFilter("all")}
              >
                Show all ({summary?.total ?? report.data.length})
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-xs font-medium text-muted-foreground">
                  <th scope="col" className="px-4 py-3">
                    Room
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Schedule
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Assigned staff
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Expected window
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Scheduled date
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Quick filter
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visibleItems.map((item) => (
                  <tr
                    key={`${item.schedule_id}-${item.scheduled_date}`}
                    className="transition-colors hover:bg-muted/30"
                  >
                    <td className="px-4 py-3 align-middle">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-medium text-foreground">
                          {item.room.name}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {item.room.floor} ·{" "}
                          <code
                            title={item.room.id}
                            className="font-mono text-[11px]"
                          >
                            {truncateIdentifier(item.room.id)}
                          </code>
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-medium">
                          {getFrequencyLabel(item.frequency)}
                        </span>
                        <code
                          title={item.schedule_id}
                          className="font-mono text-[11px] text-muted-foreground"
                        >
                          {truncateIdentifier(item.schedule_id)}
                        </code>
                      </div>
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-medium">
                          {item.assigned_staff.name}
                        </span>
                        <span className="text-xs capitalize text-muted-foreground">
                          {item.assigned_staff.role}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 align-middle whitespace-nowrap">
                      {formatTimeWindow(item.window_start, item.window_end)}
                    </td>
                    <td className="px-4 py-3 align-middle whitespace-nowrap">
                      {formatCalendarDate(item.scheduled_date)}
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <OverdueStatusBadge status={item.status} />
                    </td>
                    <td className="px-4 py-3 text-right align-middle">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => onFilterByRoom(item.room.id)}
                          title={`Filter Proof Trail by ${item.room.name}`}
                        >
                          <Filter aria-hidden="true" className="size-3.5" />
                          Room
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => onFilterByStaff(item.assigned_staff.id)}
                          title={`Filter Proof Trail by ${item.assigned_staff.name}`}
                        >
                          Staff
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

ProofOverdueSection.displayName = "ProofOverdueSection";
