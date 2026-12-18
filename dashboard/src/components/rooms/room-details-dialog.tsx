import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  AlertTriangle,
  CalendarClock,
  Loader2,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Trash2,
} from "lucide-react";

import { toApiError, type ApiError } from "@/api/client";
import type {
  AdminRoomItem,
  PaginationMeta,
  ScheduleRoomItem,
} from "@/api/rooms.api";
import { DataPagination } from "@/components/shared/data-pagination";
import { RoomStatusBadge } from "@/components/rooms/room-badges";
import { RoomQrCode } from "@/components/rooms/room-qr-code";
import { RoomScheduleList } from "@/components/rooms/room-schedule-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/dashboard";
import {
  formatTimeWindow,
  getFrequencyLabel,
} from "@/lib/rooms";
import { cn } from "@/lib/utils";

function DetailField({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-sm">{children}</dd>
    </div>
  );
}

type AdminRoomDetailsDialogProps = {
  open: boolean;
  room: AdminRoomItem;
  schedules: readonly ScheduleRoomItem[];
  schedulesStatus: "idle" | "loading" | "success" | "error";
  schedulesError: ApiError | null;
  schedulesPagination: PaginationMeta | null;
  onRetrySchedules: () => void;
  onSchedulesPageChange: (page: number) => void;
  onOpenChange: (open: boolean) => void;
  onEdit: (room: AdminRoomItem) => void;
  onAddSchedule: (room: AdminRoomItem) => void;
  onRegenerateQr: (roomId: string) => Promise<void>;
  onToggleSchedule: (schedule: ScheduleRoomItem) => Promise<void>;
  onDeleteSchedule: (schedule: ScheduleRoomItem) => Promise<void>;
};

export function AdminRoomDetailsDialog({
  open,
  room,
  schedules,
  schedulesStatus,
  schedulesError,
  schedulesPagination,
  onRetrySchedules,
  onSchedulesPageChange,
  onOpenChange,
  onEdit,
  onAddSchedule,
  onRegenerateQr,
  onToggleSchedule,
  onDeleteSchedule,
}: AdminRoomDetailsDialogProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [regenError, setRegenError] = useState<string | null>(null);
  const [schedulePendingDelete, setSchedulePendingDelete] =
    useState<ScheduleRoomItem | null>(null);
  const [isDeletingSchedule, setIsDeletingSchedule] = useState(false);
  const [deleteScheduleError, setDeleteScheduleError] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (!open) {
      setConfirmOpen(false);
      setRegenError(null);
      setIsRegenerating(false);
      setSchedulePendingDelete(null);
      setDeleteScheduleError(null);
      setIsDeletingSchedule(false);
    }
  }, [open]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!isRegenerating) {
      onOpenChange(nextOpen);
    }
  };

  const handleConfirmRegenerate = async () => {
    setIsRegenerating(true);
    setRegenError(null);
    try {
      await onRegenerateQr(room.id);
      setConfirmOpen(false);
    } catch (error) {
      setRegenError(toApiError(error).message);
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleRequestDeleteSchedule = (schedule: ScheduleRoomItem) => {
    setDeleteScheduleError(null);
    setSchedulePendingDelete(schedule);
  };

  const handleConfirmDeleteSchedule = async () => {
    if (!schedulePendingDelete) {
      return;
    }
    setIsDeletingSchedule(true);
    setDeleteScheduleError(null);
    try {
      await onDeleteSchedule(schedulePendingDelete);
      setSchedulePendingDelete(null);
    } catch (error) {
      setDeleteScheduleError(toApiError(error).message);
    } finally {
      setIsDeletingSchedule(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 pr-6">
            <span className="break-words">{room.name}</span>
            <RoomStatusBadge isActive={room.is_active} />
          </DialogTitle>
          <DialogDescription>{room.floor}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-5">
          <dl
            aria-label="Room information"
            className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2"
          >
            <DetailField label="Room ID" className="sm:col-span-2">
              <code className="break-all font-mono text-xs">{room.id}</code>
            </DetailField>
            <DetailField label="Floor">{room.floor}</DetailField>
            <DetailField label="Status">
              <RoomStatusBadge isActive={room.is_active} />
            </DetailField>
            <DetailField label="Created">
              {formatDateTime(room.created_at)}
            </DetailField>
            <DetailField label="Last updated">
              {formatDateTime(room.updated_at)}
            </DetailField>
          </dl>

          <section aria-label="QR code" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <QrCode aria-hidden="true" className="size-4" />
                QR code
              </h3>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setRegenError(null);
                  setConfirmOpen(true);
                }}
                disabled={isRegenerating}
              >
                <RefreshCw aria-hidden="true" />
                Regenerate QR
              </Button>
            </div>

            <RoomQrCode
              token={room.qr_token}
              roomName={room.name}
              roomFloor={room.floor}
            />

            {!room.is_active ? (
              <p className="text-xs text-muted-foreground">
                This room is inactive. Its QR codes will be rejected by the scan
                API until the room is reactivated.
              </p>
            ) : null}
          </section>

          <section
            aria-label="Cleaning schedules"
            className="flex flex-col gap-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <CalendarClock aria-hidden="true" className="size-4" />
                <span>Cleaning schedules</span>
                {schedulesPagination && schedulesPagination.total > 0 ? (
                  <Badge variant="secondary">{schedulesPagination.total}</Badge>
                ) : null}
              </h3>
              <Button
                type="button"
                size="sm"
                onClick={() => onAddSchedule(room)}
                disabled={!room.is_active || isRegenerating}
              >
                <Plus aria-hidden="true" />
                Add schedule
              </Button>
            </div>

            {(schedulesStatus === "idle" || schedulesStatus === "loading") &&
            schedules.length === 0 ? (
              <div
                aria-label="Loading cleaning schedules"
                className="flex flex-col gap-2.5"
              >
                <div className="flex flex-col gap-2 rounded-lg border p-3">
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-5 w-14 rounded-full" />
                  </div>
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3.5 w-52" />
                </div>
                <div className="flex flex-col gap-2 rounded-lg border p-3">
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-4 w-20" />
                    <Skeleton className="h-5 w-14 rounded-full" />
                  </div>
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3.5 w-48" />
                </div>
              </div>
            ) : schedulesStatus === "error" ? (
              <div
                role="alert"
                className="flex flex-col items-start justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-destructive"
                  />
                  <div className="flex flex-col gap-0.5">
                    <p className="font-medium text-foreground">
                      Unable to load cleaning schedules
                    </p>
                    <p className="break-words text-xs text-muted-foreground">
                      {schedulesError?.message ??
                        "An unexpected error occurred while loading schedules."}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onRetrySchedules}
                >
                  <RefreshCw aria-hidden="true" />
                  Retry
                </Button>
              </div>
            ) : schedules.length > 0 ? (
              <>
                <RoomScheduleList
                  schedules={schedules}
                  showAssignee
                  onToggleActive={onToggleSchedule}
                  onDelete={handleRequestDeleteSchedule}
                />
                {schedulesPagination && schedulesPagination.totalPages > 1 ? (
                  <DataPagination
                    pagination={schedulesPagination}
                    itemLabel="schedules"
                    onPageChange={onSchedulesPageChange}
                    disabled={schedulesStatus === "loading"}
                  />
                ) : null}
              </>
            ) : (
              <div className="flex flex-col gap-1 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                <p className="font-medium text-foreground">
                  No cleaning schedules yet
                </p>
                <p>
                  {room.is_active
                    ? "Add a cleaning schedule to assign a staff member and recurring time window to this room."
                    : "No cleaning schedules are configured for this room."}
                </p>
              </div>
            )}

            {!room.is_active ? (
              <p className="text-xs text-muted-foreground">
                Reactivate this room to add cleaning schedules.
              </p>
            ) : null}
          </section>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={isRegenerating}
          >
            Close
          </Button>
          <Button
            type="button"
            onClick={() => onEdit(room)}
            disabled={isRegenerating}
          >
            <Pencil aria-hidden="true" />
            Edit room
          </Button>
        </DialogFooter>
      </DialogContent>

      <Dialog
        open={schedulePendingDelete !== null}
        onOpenChange={(nextOpen) => {
          if (!isDeletingSchedule) {
            setSchedulePendingDelete(
              nextOpen ? schedulePendingDelete : null,
            );
            if (!nextOpen) {
              setDeleteScheduleError(null);
            }
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete cleaning schedule?</DialogTitle>
            <DialogDescription>
              {schedulePendingDelete ? (
                <>
                  This permanently deletes the{" "}
                  {getFrequencyLabel(schedulePendingDelete.frequency)} schedule
                  for{" "}
                  <span className="font-medium text-foreground">
                    {room.name}
                  </span>{" "}
                  (
                  {formatTimeWindow(
                    schedulePendingDelete.window_start,
                    schedulePendingDelete.window_end,
                  )}
                  {", assigned to "}
                  {schedulePendingDelete.assigned_staff?.name ??
                    schedulePendingDelete.assigned_to}
                  ). This action cannot be undone; deactivate the schedule
                  instead if you want to keep its history.
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>

          {deleteScheduleError ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {deleteScheduleError}
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSchedulePendingDelete(null);
                setDeleteScheduleError(null);
              }}
              disabled={isDeletingSchedule}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleConfirmDeleteSchedule()}
              disabled={isDeletingSchedule}
            >
              {isDeletingSchedule ? (
                <>
                  <Loader2 className="animate-spin" aria-hidden="true" />
                  <span>Deleting...</span>
                </>
              ) : (
                <>
                  <Trash2 aria-hidden="true" />
                  Delete schedule
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={confirmOpen}
        onOpenChange={(nextOpen) => {
          if (!isRegenerating) {
            setConfirmOpen(nextOpen);
            if (!nextOpen) {
              setRegenError(null);
            }
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Regenerate QR code?</DialogTitle>
            <DialogDescription>
              This immediately replaces the QR token for{" "}
              <span className="font-medium text-foreground">{room.name}</span>.
              Any previously printed or downloaded QR codes for this room will
              stop working and must be replaced.
            </DialogDescription>
          </DialogHeader>

          {regenError ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {regenError}
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setConfirmOpen(false);
                setRegenError(null);
              }}
              disabled={isRegenerating}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleConfirmRegenerate()}
              disabled={isRegenerating}
            >
              {isRegenerating ? (
                <>
                  <Loader2 className="animate-spin" aria-hidden="true" />
                  <span>Regenerating...</span>
                </>
              ) : (
                "Regenerate QR code"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}

AdminRoomDetailsDialog.displayName = "AdminRoomDetailsDialog";
