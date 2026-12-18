import { AlertCircle, Camera, CameraOff, CheckCircle2, Clock } from "lucide-react";

import type { OverdueStatus } from "@/api/reports.api";
import type { ScanStatus } from "@/api/scans.api";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types/auth";

export function ScanStatusBadge({
  status,
  className,
}: {
  status: ScanStatus;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1 border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
        className,
      )}
    >
      <CheckCircle2 aria-hidden="true" className="size-3" />
      {status === "completed" ? "Completed" : status}
    </Badge>
  );
}

export function OverdueStatusBadge({
  status,
  className,
}: {
  status: OverdueStatus;
  className?: string;
}) {
  if (status === "missed") {
    return (
      <Badge
        variant="outline"
        className={cn(
          "gap-1 border-destructive/40 bg-destructive/10 text-destructive",
          className,
        )}
      >
        <AlertCircle aria-hidden="true" className="size-3" />
        Missed
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1 border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
        className,
      )}
    >
      <Clock aria-hidden="true" className="size-3" />
      Overdue
    </Badge>
  );
}

export function ProofPhotoBadge({
  hasPhoto,
  className,
}: {
  hasPhoto: boolean;
  className?: string;
}) {
  if (hasPhoto) {
    return (
      <Badge
        variant="outline"
        className={cn(
          "gap-1 border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400",
          className,
        )}
      >
        <Camera aria-hidden="true" className="size-3" />
        Photo attached
      </Badge>
    );
  }

  return (
    <Badge
      variant="secondary"
      className={cn("gap-1 text-muted-foreground", className)}
    >
      <CameraOff aria-hidden="true" className="size-3" />
      No photo
    </Badge>
  );
}

export function StaffRoleBadge({
  role,
  className,
}: {
  role: UserRole;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        role === "admin"
          ? "border-transparent bg-primary/15 text-primary"
          : "border-transparent bg-accent text-accent-foreground",
        className,
      )}
    >
      {role === "admin" ? "Admin" : "Staff"}
    </Badge>
  );
}

ScanStatusBadge.displayName = "ScanStatusBadge";
OverdueStatusBadge.displayName = "OverdueStatusBadge";
ProofPhotoBadge.displayName = "ProofPhotoBadge";
StaffRoleBadge.displayName = "StaffRoleBadge";
