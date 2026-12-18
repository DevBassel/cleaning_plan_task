import { useMemo, useState } from "react";
import {
  ArrowUpDown,
  Camera,
  Eye,
  RefreshCw,
  ScanLine,
  Search,
  SearchX,
  X,
} from "lucide-react";

import type { ApiError } from "@/api/client";
import type { PaginationMeta } from "@/api/rooms.api";
import type { AdminScanItem } from "@/api/scans.api";
import {
  ProofPhotoBadge,
  ScanStatusBadge,
} from "@/components/proof-trail/proof-trail-badges";
import { ProofTableSkeleton } from "@/components/proof-trail/proof-trail-skeleton";
import { DataPagination } from "@/components/shared/data-pagination";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDateTime } from "@/lib/dashboard";
import {
  filterAndSortProofScans,
  truncateIdentifier,
  type ProofScanSortKey,
} from "@/lib/proof-trail";
import { cn } from "@/lib/utils";

type ProofScansTableProps = {
  scans: readonly AdminScanItem[];
  pagination: PaginationMeta | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: ApiError | null;
  hasActiveFilters: boolean;
  onPageChange: (page: number) => void;
  onRefresh: () => void;
  onResetFilters: () => void;
  onSelectScan: (scan: AdminScanItem) => void;
};

export function ProofScansTable({
  scans,
  pagination,
  isLoading,
  isRefreshing,
  error,
  hasActiveFilters,
  onPageChange,
  onRefresh,
  onResetFilters,
  onSelectScan,
}: ProofScansTableProps) {
  const [searchInput, setSearchInput] = useState("");
  const [sortKey, setSortKey] = useState<ProofScanSortKey>("scanned_desc");

  const visibleScans = useMemo(
    () =>
      filterAndSortProofScans({
        scans,
        search: searchInput,
        sortKey,
      }),
    [scans, searchInput, sortKey],
  );

  const hasLocalSearch = searchInput.trim().length > 0;

  return (
    <Card className="gap-4 py-5">
      <CardHeader className="flex flex-col gap-3 px-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <CardTitle>Cleaning audit log</CardTitle>
          <CardDescription>
            Verified cleaning scans returned by{" "}
            <code className="font-mono text-xs">GET /scans</code>.
            {pagination
              ? ` ${pagination.total} ${pagination.total === 1 ? "record" : "records"} matching active filters.`
              : ""}
          </CardDescription>
        </div>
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
      </CardHeader>

      <CardContent className="flex flex-col gap-4 px-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search current page by room, staff, or scan ID..."
              aria-label="Search cleaning audit records on current page"
              className="pr-9 pl-9"
            />
            {hasLocalSearch ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute top-1/2 right-1 size-7 -translate-y-1/2"
                onClick={() => setSearchInput("")}
                aria-label="Clear search"
              >
                <X className="size-3.5" />
              </Button>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <ArrowUpDown
              aria-hidden="true"
              className="size-3.5 shrink-0 text-muted-foreground"
            />
            <Select
              value={sortKey}
              onValueChange={(next) => setSortKey(next as ProofScanSortKey)}
            >
              <SelectTrigger
                aria-label="Sort cleaning audit records"
                className="w-full sm:w-48"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="scanned_desc">Newest scan first</SelectItem>
                <SelectItem value="scanned_asc">Oldest scan first</SelectItem>
                <SelectItem value="room_asc">Room name (A–Z)</SelectItem>
                <SelectItem value="staff_asc">Staff name (A–Z)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {isLoading ? (
          <ProofTableSkeleton rows={6} columns={7} />
        ) : error ? (
          <ErrorState
            title="Unable to load cleaning audit log"
            error={error}
            onRetry={onRefresh}
          />
        ) : scans.length === 0 ? (
          <EmptyState
            icon={ScanLine}
            title="No cleaning records found"
            description={
              hasActiveFilters
                ? "No completed cleaning scans matched your selected room, staff, or date range."
                : "Completed cleaning scans will appear here once staff submit room verifications."
            }
            action={
              hasActiveFilters ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onResetFilters}
                >
                  Reset filters
                </Button>
              ) : undefined
            }
          />
        ) : visibleScans.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No matching records on this page"
            description="Try a different search term or clear the search box to see all records on this page."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSearchInput("")}
              >
                Clear search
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
                    Staff
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Scan timestamp
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Scan ID
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Proof photo
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visibleScans.map((scan) => (
                  <tr
                    key={scan.id}
                    className="transition-colors hover:bg-muted/30"
                  >
                    <td className="px-4 py-3 align-middle">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-medium text-foreground">
                          {scan.room.name}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {scan.room.floor} ·{" "}
                          <code
                            title={scan.room.id}
                            className="font-mono text-[11px]"
                          >
                            {truncateIdentifier(scan.room.id)}
                          </code>
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-medium">{scan.staff.name}</span>
                        <span className="text-xs capitalize text-muted-foreground">
                          {scan.staff.role}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <div className="flex flex-col gap-0.5">
                        <time
                          dateTime={scan.scanned_at}
                          className="whitespace-nowrap font-medium"
                        >
                          {formatDateTime(scan.scanned_at)}
                        </time>
                        <span className="whitespace-nowrap text-xs text-muted-foreground">
                          Synced {formatDateTime(scan.synced_at)}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <ScanStatusBadge status={scan.status} />
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <code
                        title={scan.id}
                        className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs"
                      >
                        {truncateIdentifier(scan.id)}
                      </code>
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <ProofPhotoBadge hasPhoto={Boolean(scan.photo_url)} />
                    </td>
                    <td className="px-4 py-3 text-right align-middle">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onSelectScan(scan)}
                      >
                        {scan.photo_url ? (
                          <Camera aria-hidden="true" className="size-3.5" />
                        ) : (
                          <Eye aria-hidden="true" className="size-3.5" />
                        )}
                        Details
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination && pagination.total > 0 && !error ? (
          <DataPagination
            pagination={pagination}
            itemLabel="cleaning records"
            onPageChange={onPageChange}
            disabled={isLoading || isRefreshing}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}

ProofScansTable.displayName = "ProofScansTable";
