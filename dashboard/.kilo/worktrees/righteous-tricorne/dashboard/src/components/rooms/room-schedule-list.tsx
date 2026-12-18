import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";

import type { ScheduleRoomItem } from "@/api/rooms.api";
import type { StaffAccountItem } from "@/api/staff.api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  formatCalendarDate,
  formatTimeWindow,
  getFrequencyLabel,
} from "@/lib/rooms";
import { cn } from "@/lib/utils";

type StaffAssigneeSummary = Pick<StaffAccountItem, "id" | "name" | "email">;

type RoomScheduleListProps = {
  schedules: readonly ScheduleRoomItem[];
  showAssignee?: boolean;
  assigneeById?: Readonly<Record<string, StaffAssigneeSummary>>;
  onToggleActive?: (schedule: ScheduleRoomItem) => Promise<void>;
  onDelete?: (schedule: ScheduleRoomItem) => void;
};

export function RoomScheduleList({
  schedules,
  showAssignee = false,
  assigneeById,
  onToggleActive,
  onDelete,
}: RoomScheduleListProps) {
  const [pendingId, setPendingId] = useState<string | null>(null);

  const handleToggle = async (schedule: ScheduleRoomItem) => {
    if (!onToggleActive || pendingId) {
      return;
    }

    setPendingId(schedule.id);
    try {
      await onToggleActive(schedule);
    } catch {
      // The parent reports the API error with a toast notification.
    } finally {
      setPendingId(null);
    }
  };

  return (
    <ul className="flex flex-col gap-2.5">
      {schedules.map((schedule) => {
        const isPending = pendingId === schedule.id;
        const assignee =
          schedule.assigned_staff ?? assigneeById?.[schedule.assigned_to];
        return (
          <li
            key={schedule.id}
            className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium">
                  {getFrequencyLabel(schedule.frequency)}
                </p>
                <Badge
                  variant="outline"
                  className={cn(
                    schedule.is_active
                      ? "border-transparent bg-accent text-accent-foreground"
                      : "border-transparent bg-muted text-muted-foreground",
                  )}
                >
                  {schedule.is_active ? "Active" : "Inactive"}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {formatTimeWindow(schedule.window_start, schedule.window_end)}
              </p>
              <p className="text-xs text-muted-foreground">
                Starts {formatCalendarDate(schedule.start_date)}
              </p>
              {showAssignee ? (
                <p className="break-all text-xs text-muted-foreground">
                  {assignee ? (
                    <>
                      Assigned to:{" "}
                      <span className="font-medium text-foreground">
                        {assignee.name}
                      </span>
                      {assignee.email ? ` (${assignee.email})` : null}
                      {" · "}
                      <code className="font-mono">{schedule.assigned_to}</code>
                    </>
                  ) : (
                    <>
                      Staff ID:{" "}
                      <code className="font-mono">{schedule.assigned_to}</code>
                    </>
                  )}
                </p>
              ) : null}
            </div>

            {onToggleActive || onDelete ? (
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                {onToggleActive ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleToggle(schedule)}
                    disabled={pendingId !== null}
                  >
                    {isPending ? (
                      <Loader2 className="animate-spin" aria-hidden="true" />
                    ) : null}
                    {schedule.is_active ? "Deactivate" : "Activate"}
                  </Button>
                ) : null}
                {onDelete ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onDelete(schedule)}
                    disabled={pendingId !== null}
                    aria-label={`Delete ${getFrequencyLabel(
                      schedule.frequency,
                    )} schedule (${formatTimeWindow(
                      schedule.window_start,
                      schedule.window_end,
                    )})`}
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 aria-hidden="true" />
                    Delete
                  </Button>
                ) : null}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

RoomScheduleList.displayName = "RoomScheduleList";
