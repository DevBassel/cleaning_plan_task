import { useEffect, useState, type ReactNode } from "react";
import {
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  ImageOff,
  ListChecks,
} from "lucide-react";

import type { AdminScanItem } from "@/api/scans.api";
import {
  ProofPhotoBadge,
  ScanStatusBadge,
  StaffRoleBadge,
} from "@/components/proof-trail/proof-trail-badges";
import { RoomStatusBadge } from "@/components/rooms/room-badges";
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
import { Separator } from "@/components/ui/separator";
import { formatDateTime } from "@/lib/dashboard";
import {
  formatChecklistEntries,
  getViewableProofPhotoUrl,
} from "@/lib/proof-trail";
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

type ProofScanDetailsDialogProps = {
  scan: AdminScanItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function ProofScanDetailsDialog({
  scan,
  open,
  onOpenChange,
}: ProofScanDetailsDialogProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    setImageFailed(false);
    setCopiedId(false);
  }, [scan?.id, open]);

  if (!scan) {
    return null;
  }

  const viewablePhotoUrl = getViewableProofPhotoUrl(scan.photo_url);
  const checklistEntries = formatChecklistEntries(scan.checklist);

  const handleCopyScanId = async () => {
    try {
      await navigator.clipboard.writeText(scan.id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1_500);
    } catch {
      // Clipboard API may be unavailable in insecure contexts.
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>{scan.room.name}</DialogTitle>
            <ScanStatusBadge status={scan.status} />
            <ProofPhotoBadge hasPhoto={Boolean(scan.photo_url)} />
          </div>
          <DialogDescription>
            Cleaning audit record captured on {formatDateTime(scan.scanned_at)}.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-5">
          <dl className="grid gap-4 rounded-lg border bg-muted/30 p-4 sm:grid-cols-2">
            <DetailField label="Scan ID" className="sm:col-span-2">
              <div className="flex flex-wrap items-center gap-2">
                <code className="break-all rounded bg-muted px-2 py-0.5 font-mono text-xs">
                  {scan.id}
                </code>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => void handleCopyScanId()}
                >
                  {copiedId ? (
                    <>
                      <Check aria-hidden="true" className="size-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy aria-hidden="true" className="size-3.5" />
                      Copy
                    </>
                  )}
                </Button>
              </div>
            </DetailField>

            <DetailField label="Room">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{scan.room.name}</span>
                <RoomStatusBadge isActive={scan.room.is_active} />
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Floor: {scan.room.floor}
              </p>
              <code className="mt-1 block break-all font-mono text-[11px] text-muted-foreground">
                ID: {scan.room.id}
              </code>
            </DetailField>

            <DetailField label="Staff member">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{scan.staff.name}</span>
                <StaffRoleBadge role={scan.staff.role} />
              </div>
              <code className="mt-1 block break-all font-mono text-[11px] text-muted-foreground">
                ID: {scan.staff.id}
              </code>
            </DetailField>

            <DetailField label="Scanned at">
              <time dateTime={scan.scanned_at}>
                {formatDateTime(scan.scanned_at)}
              </time>
            </DetailField>

            <DetailField label="Synced at">
              <time dateTime={scan.synced_at}>
                {formatDateTime(scan.synced_at)}
              </time>
            </DetailField>

            <DetailField label="Recorded at">
              <time dateTime={scan.created_at}>
                {formatDateTime(scan.created_at)}
              </time>
            </DetailField>
          </dl>

          <Separator />

          <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                <Camera aria-hidden="true" className="size-4" />
                Proof photo
              </h3>
              {viewablePhotoUrl ? (
                <Button asChild variant="outline" size="sm">
                  <a
                    href={viewablePhotoUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink aria-hidden="true" className="size-3.5" />
                    Open full image
                  </a>
                </Button>
              ) : null}
            </div>

            {viewablePhotoUrl && !imageFailed ? (
              <div className="overflow-hidden rounded-lg border bg-muted/30">
                <img
                  src={viewablePhotoUrl}
                  alt={`Cleaning proof photo for ${scan.room.name}`}
                  className="max-h-80 w-full object-contain"
                  onError={() => setImageFailed(true)}
                />
              </div>
            ) : scan.photo_url ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/20 px-4 py-8 text-center">
                <ImageOff
                  aria-hidden="true"
                  className="size-6 text-muted-foreground"
                />
                <p className="text-sm font-medium">
                  Proof photo preview unavailable
                </p>
                <p className="max-w-md break-all text-xs text-muted-foreground">
                  {imageFailed
                    ? "The signed proof photo URL could not be loaded. Try opening it directly or refreshing the audit log."
                    : `Storage reference: ${scan.photo_url}`}
                </p>
              </div>
            ) : (
              <div className="flex items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 py-6 text-center text-sm text-muted-foreground">
                No proof photo was attached to this cleaning scan.
              </div>
            )}
          </section>

          <Separator />

          <section className="flex flex-col gap-2.5">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <ListChecks aria-hidden="true" className="size-4" />
              Checklist
            </h3>
            {checklistEntries.length > 0 ? (
              <ul className="grid gap-2 sm:grid-cols-2">
                {checklistEntries.map((entry) => (
                  <li
                    key={entry.key}
                    className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm"
                  >
                    <span className="min-w-0 truncate font-medium">
                      {entry.label}
                    </span>
                    <Badge
                      variant={entry.isBooleanTrue ? "outline" : "secondary"}
                      className={cn(
                        "shrink-0 gap-1",
                        entry.isBooleanTrue &&
                          "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
                      )}
                    >
                      {entry.isBooleanTrue ? (
                        <CheckCircle2 aria-hidden="true" className="size-3" />
                      ) : null}
                      {entry.value}
                    </Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                No checklist items recorded for this scan.
              </p>
            )}
          </section>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

ProofScanDetailsDialog.displayName = "ProofScanDetailsDialog";
