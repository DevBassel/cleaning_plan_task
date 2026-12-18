import type { TodayCleaningStatus } from "@/api/rooms.api";
import { Badge } from "@/components/ui/badge";
import { getTodayStatusLabel } from "@/lib/rooms";
import { cn } from "@/lib/utils";

type RoomStatusBadgeProps = {
  isActive: boolean;
  className?: string;
};

export function RoomStatusBadge({
  isActive,
  className,
}: RoomStatusBadgeProps) {
  return (
    <Badge
      variant="outline"
      className={cn(
        isActive
          ? "border-transparent bg-accent text-accent-foreground"
          : "border-transparent bg-muted text-muted-foreground",
        className,
      )}
    >
      {isActive ? "Active" : "Inactive"}
    </Badge>
  );
}

const STATUS_CLASSES: Record<TodayCleaningStatus, string> = {
  due: "border-transparent bg-amber-500/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300",
  completed:
    "border-transparent bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
  overdue: "border-transparent bg-destructive/10 text-destructive",
  not_due: "border-transparent bg-muted text-muted-foreground",
};

type TodayStatusBadgeProps = {
  status: TodayCleaningStatus;
  className?: string;
};

export function TodayStatusBadge({
  status,
  className,
}: TodayStatusBadgeProps) {
  return (
    <Badge
      variant="outline"
      className={cn(STATUS_CLASSES[status], className)}
    >
      {getTodayStatusLabel(status)}
    </Badge>
  );
}

RoomStatusBadge.displayName = "RoomStatusBadge";
TodayStatusBadge.displayName = "TodayStatusBadge";
