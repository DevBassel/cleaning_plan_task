import { useCallback, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileSpreadsheet,
  FileText,
  Info,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import { Link } from "react-router";
import { toast } from "sonner";

import {
  parseBlobApiError,
  reportsApi,
  type ProofExportFormat,
  type ProofExportParams,
} from "@/api/reports.api";
import type { AdminScanItem } from "@/api/scans.api";
import { DashboardStatCard } from "@/components/dashboard/dashboard-stat-card";
import { ProofOverdueSection } from "@/components/proof-trail/proof-overdue-section";
import { ProofScanDetailsDialog } from "@/components/proof-trail/proof-scan-details-dialog";
import { ProofScansTable } from "@/components/proof-trail/proof-scans-table";
import { ProofTrailFilters } from "@/components/proof-trail/proof-trail-filters";
import { EmptyState } from "@/components/shared/empty-state";
import { PageContainer } from "@/components/shared/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import {
  useProofTrailFilterOptions,
  useProofTrailOverdue,
  useProofTrailScans,
} from "@/hooks/use-proof-trail";
import {
  buildFallbackProofFilename,
  createDefaultProofTrailFilters,
  hasNonDefaultProofFilters,
  mergeRoomFilterOptions,
  mergeStaffFilterOptions,
  triggerBlobDownload,
  type ProofTrailFilters as ProofTrailFiltersValue,
} from "@/lib/proof-trail";

const SCANS_PAGE_SIZE = 20;

function AdminOnlyNotice() {
  return (
    <PageContainer>
      <PageHeader
        title="Audit Logs"
        description="Audit cleaning history, overdue operations, and exportable proof reports."
      />
      <EmptyState
        icon={ShieldAlert}
        title="Administrator access required"
        description="The Proof Trail audit log, overdue compliance report, and proof exports are restricted to administrators."
        action={
          <Button asChild variant="outline" size="sm">
            <Link to="/">Return to Overview</Link>
          </Button>
        }
      />
    </PageContainer>
  );
}

export function AuditLogsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [filters, setFilters] = useState<ProofTrailFiltersValue>(() =>
    createDefaultProofTrailFilters(),
  );
  const [page, setPage] = useState(1);
  const [selectedScan, setSelectedScan] = useState<AdminScanItem | null>(null);
  const [exportingFormat, setExportingFormat] =
    useState<ProofExportFormat | null>(null);

  const filterOptions = useProofTrailFilterOptions(isAdmin);
  const scansQuery = useProofTrailScans({
    filters,
    page,
    limit: SCANS_PAGE_SIZE,
    enabled: isAdmin,
  });
  const overdueQuery = useProofTrailOverdue({
    filters,
    enabled: isAdmin,
  });

  const roomOptions = useMemo(
    () =>
      mergeRoomFilterOptions({
        rooms: filterOptions.state.data?.rooms ?? [],
        scans: scansQuery.state.data?.data ?? [],
        overdueItems: overdueQuery.state.data?.data ?? [],
      }),
    [
      filterOptions.state.data?.rooms,
      scansQuery.state.data?.data,
      overdueQuery.state.data?.data,
    ],
  );

  const staffOptions = useMemo(
    () =>
      mergeStaffFilterOptions({
        staffDirectory: filterOptions.state.data?.staff ?? [],
        scans: scansQuery.state.data?.data ?? [],
        overdueItems: overdueQuery.state.data?.data ?? [],
      }),
    [
      filterOptions.state.data?.staff,
      scansQuery.state.data?.data,
      overdueQuery.state.data?.data,
    ],
  );

  const selectedRoomOption = useMemo(
    () =>
      filters.roomId
        ? (roomOptions.find((room) => room.id === filters.roomId) ?? null)
        : null,
    [filters.roomId, roomOptions],
  );

  const handleFiltersChange = useCallback((next: ProofTrailFiltersValue) => {
    setFilters(next);
    setPage(1);
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters(createDefaultProofTrailFilters());
    setPage(1);
  }, []);

  const handleQuickFilterByRoom = useCallback((roomId: string) => {
    setFilters((current) => ({ ...current, roomId }));
    setPage(1);
  }, []);

  const handleQuickFilterByStaff = useCallback((staffId: string) => {
    setFilters((current) => ({ ...current, staffId }));
    setPage(1);
  }, []);

  const handleExport = useCallback(
    async (format: ProofExportFormat) => {
      if (exportingFormat !== null) {
        return;
      }

      setExportingFormat(format);
      try {
        const params: ProofExportParams = {
          format,
          ...(filters.roomId ? { room_id: filters.roomId } : {}),
          ...(filters.dateRange.from ? { from: filters.dateRange.from } : {}),
          ...(filters.dateRange.to ? { to: filters.dateRange.to } : {}),
        };

        const result = await reportsApi.exportProofReport(params);
        const filename =
          result.filename ??
          buildFallbackProofFilename({
            format,
            roomName: selectedRoomOption?.name ?? null,
            roomId: filters.roomId,
            from: filters.dateRange.from,
            to: filters.dateRange.to,
          });

        triggerBlobDownload(result.blob, filename);
        toast.success(`${format.toUpperCase()} report downloaded`, {
          description: filename,
        });
      } catch (error: unknown) {
        const apiError = await parseBlobApiError(error);
        toast.error(`Failed to export ${format.toUpperCase()} report`, {
          description: apiError.message,
        });
      } finally {
        setExportingFormat(null);
      }
    },
    [
      exportingFormat,
      filters.roomId,
      filters.dateRange.from,
      filters.dateRange.to,
      selectedRoomOption?.name,
    ],
  );

  if (!user) {
    return null;
  }

  if (!isAdmin) {
    return <AdminOnlyNotice />;
  }

  const scansData = scansQuery.state.data;
  const overdueData = overdueQuery.state.data;

  const isInitialScansLoading =
    scansQuery.state.status === "loading" && !scansData;
  const isScansRefreshing =
    scansQuery.state.status === "loading" && Boolean(scansData);

  const isInitialOverdueLoading =
    overdueQuery.state.status === "loading" && !overdueData;
  const isOverdueRefreshing =
    overdueQuery.state.status === "loading" && Boolean(overdueData);

  const completedCount = scansData?.pagination.total ?? null;
  const overdueCount = overdueData?.summary.overdue ?? null;
  const missedCount = overdueData?.summary.missed ?? null;
  const totalRecords =
    completedCount !== null && overdueData
      ? completedCount + overdueData.summary.total
      : null;

  const isExporting = exportingFormat !== null;

  return (
    <PageContainer>
      <PageHeader
        title="Proof Trail"
        description="Audit completed cleaning scans, track overdue and missed schedules, and export proof reports."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleExport("csv")}
              disabled={isExporting}
            >
              {exportingFormat === "csv" ? (
                <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              ) : (
                <FileSpreadsheet aria-hidden="true" className="size-4" />
              )}
              {exportingFormat === "csv" ? "Exporting CSV..." : "Export CSV"}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => void handleExport("pdf")}
              disabled={isExporting}
            >
              {exportingFormat === "pdf" ? (
                <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              ) : (
                <FileText aria-hidden="true" className="size-4" />
              )}
              {exportingFormat === "pdf" ? "Exporting PDF..." : "Export PDF"}
            </Button>
          </div>
        }
      />

      <section
        aria-label="Proof Trail overview metrics"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <DashboardStatCard
          label="Total cleaning records"
          value={totalRecords !== null ? totalRecords : "—"}
          description="Completed, overdue, and missed in range"
          icon={ClipboardList}
          loading={isInitialScansLoading || isInitialOverdueLoading}
        />
        <DashboardStatCard
          label="Completed operations"
          value={completedCount !== null ? completedCount : "—"}
          description="Verified scans from GET /scans"
          icon={CheckCircle2}
          loading={isInitialScansLoading}
        />
        <DashboardStatCard
          label="Overdue cleanings"
          value={overdueCount !== null ? overdueCount : "—"}
          description="Past cleaning window today"
          icon={Clock}
          loading={isInitialOverdueLoading}
        />
        <DashboardStatCard
          label="Missed cleanings"
          value={missedCount !== null ? missedCount : "—"}
          description="Uncompleted past schedule dates"
          icon={AlertCircle}
          loading={isInitialOverdueLoading}
        />
      </section>

      <ProofTrailFilters
        value={filters}
        rooms={roomOptions}
        staff={staffOptions}
        loadingOptions={filterOptions.state.status === "loading"}
        onChange={handleFiltersChange}
        onReset={handleResetFilters}
      />

      {filters.staffId ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-sky-500/30 bg-sky-500/5 px-3.5 py-2.5 text-xs text-muted-foreground"
        >
          <Info
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400"
          />
          <p>
            Staff filter applies to the Cleaning Audit Log and Overdue Report
            tables. Backend proof exports (
            <code className="font-mono">GET /reports/proof</code>) filter by
            room and date range only.
          </p>
        </div>
      ) : null}

      <ProofScansTable
        scans={scansData?.data ?? []}
        pagination={scansData?.pagination ?? null}
        isLoading={isInitialScansLoading}
        isRefreshing={isScansRefreshing}
        error={scansQuery.state.error}
        hasActiveFilters={hasNonDefaultProofFilters(filters)}
        onPageChange={setPage}
        onRefresh={scansQuery.refresh}
        onResetFilters={handleResetFilters}
        onSelectScan={setSelectedScan}
      />

      <ProofOverdueSection
        report={overdueData}
        isLoading={isInitialOverdueLoading}
        isRefreshing={isOverdueRefreshing}
        error={overdueQuery.state.error}
        onRefresh={overdueQuery.refresh}
        onFilterByRoom={handleQuickFilterByRoom}
        onFilterByStaff={handleQuickFilterByStaff}
      />

      <ProofScanDetailsDialog
        scan={selectedScan}
        open={selectedScan !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedScan(null);
          }
        }}
      />
    </PageContainer>
  );
}

AuditLogsPage.displayName = "AuditLogsPage";
