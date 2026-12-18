import { useCallback, useEffect, useId, useState } from "react";
import type { FormEvent } from "react";
import { Loader2 } from "lucide-react";

import { toApiError } from "@/api/client";
import type {
  AdminRoomItem,
  CleaningFrequency,
  CreateSchedulePayload,
} from "@/api/rooms.api";
import type { StaffAccountItem } from "@/api/staff.api";
import { StaffAssigneeCombobox } from "@/components/rooms/staff-assignee-combobox";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  buildCreateSchedulePayload,
  CLEANING_FREQUENCY_OPTIONS,
  resolveExactStaffMatch,
  validateScheduleFormValues,
  type ScheduleFormErrors,
  type ScheduleFormValues,
} from "@/lib/rooms";

type RoomScheduleFormDialogProps = {
  open: boolean;
  room: AdminRoomItem;
  onOpenChange: (open: boolean) => void;
  onSubmit: (
    payload: CreateSchedulePayload,
    assignedStaff?: StaffAccountItem | null,
  ) => Promise<void>;
};

const DEFAULT_VALUES: ScheduleFormValues = {
  assigned_to: "",
  frequency: "daily",
  window_start: "08:00",
  window_end: "09:00",
  start_date: "",
};

export function RoomScheduleFormDialog({
  open,
  room,
  onOpenChange,
  onSubmit,
}: RoomScheduleFormDialogProps) {
  const formId = useId();
  const assignedId = `${formId}-assigned-to`;
  const assignedHelpId = `${formId}-assigned-help`;
  const frequencyId = `${formId}-frequency`;
  const windowStartId = `${formId}-window-start`;
  const windowEndId = `${formId}-window-end`;
  const startDateId = `${formId}-start-date`;

  const [values, setValues] = useState<ScheduleFormValues>(DEFAULT_VALUES);
  const [selectedStaff, setSelectedStaff] = useState<StaffAccountItem | null>(
    null,
  );
  const [knownStaffById, setKnownStaffById] = useState<
    Record<string, StaffAccountItem>
  >({});
  const [fieldErrors, setFieldErrors] = useState<ScheduleFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setValues(DEFAULT_VALUES);
    setSelectedStaff(null);
    setFieldErrors({});
    setSubmitError(null);
    setIsSubmitting(false);
  }, [open, room.id]);

  const handleKnownStaffLoaded = useCallback(
    (staff: readonly StaffAccountItem[]) => {
      if (staff.length === 0) {
        return;
      }
      setKnownStaffById((current) => {
        const next = { ...current };
        for (const item of staff) {
          next[item.id] = item;
        }
        return next;
      });
    },
    [],
  );

  const handleOpenChange = (nextOpen: boolean) => {
    if (!isSubmitting) {
      onOpenChange(nextOpen);
    }
  };

  const updateField = <K extends keyof ScheduleFormValues>(
    field: K,
    value: ScheduleFormValues[K],
  ) => {
    setValues((current) => ({ ...current, [field]: value }));
    setSubmitError(null);
    if (fieldErrors[field]) {
      setFieldErrors((current) => ({ ...current, [field]: undefined }));
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);

    const errors = validateScheduleFormValues(values);
    let resolvedStaff: StaffAccountItem | null = selectedStaff;
    let resolvedAssignedTo = selectedStaff
      ? selectedStaff.id
      : values.assigned_to.trim();

    if (!errors.assigned_to && !resolvedStaff) {
      const exactMatch = resolveExactStaffMatch(
        Object.values(knownStaffById),
        values.assigned_to,
      );
      if (exactMatch.status === "matched") {
        resolvedStaff = exactMatch.staff;
        resolvedAssignedTo = exactMatch.staff.id;
      } else if (exactMatch.status === "ambiguous") {
        errors.assigned_to =
          "Multiple staff accounts match this name. Select a staff member from the list or use their ID or email.";
      }
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    const payload = buildCreateSchedulePayload({
      ...values,
      assigned_to: resolvedAssignedTo,
    });
    setIsSubmitting(true);
    try {
      await onSubmit(payload, resolvedStaff);
      onOpenChange(false);
    } catch (error) {
      setSubmitError(toApiError(error).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add cleaning schedule</DialogTitle>
          <DialogDescription>
            Configure a recurring cleaning schedule for{" "}
            <span className="font-medium text-foreground">{room.name}</span>.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          {submitError ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {submitError}
            </div>
          ) : null}

          {!room.is_active ? (
            <div
              role="note"
              className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300"
            >
              This room is inactive. The backend rejects new schedules for
              inactive rooms until it is reactivated.
            </div>
          ) : null}

          <div className="flex flex-col gap-2">
            <Label htmlFor={assignedId}>Assigned staff</Label>
            <StaffAssigneeCombobox
              id={assignedId}
              open={open}
              value={values.assigned_to}
              selectedStaff={selectedStaff}
              disabled={isSubmitting}
              hasError={Boolean(fieldErrors.assigned_to)}
              describedBy={[
                fieldErrors.assigned_to ? `${assignedId}-error` : null,
                assignedHelpId,
              ]
                .filter(Boolean)
                .join(" ")}
              autoFocus
              onValueChange={(nextValue) =>
                updateField("assigned_to", nextValue)
              }
              onSelectStaff={(staff) => {
                setSelectedStaff(staff);
                setSubmitError(null);
                if (fieldErrors.assigned_to) {
                  setFieldErrors((current) => ({
                    ...current,
                    assigned_to: undefined,
                  }));
                }
              }}
              onKnownStaffLoaded={handleKnownStaffLoaded}
            />
            {fieldErrors.assigned_to ? (
              <p
                id={`${assignedId}-error`}
                className="text-sm text-destructive"
              >
                {fieldErrors.assigned_to}
              </p>
            ) : null}
            <p id={assignedHelpId} className="text-xs text-muted-foreground">
              Type a staff ID, name, or email to filter staff accounts and
              select someone to assign.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor={frequencyId}>Frequency</Label>
            <Select
              name="frequency"
              value={values.frequency}
              onValueChange={(value) =>
                updateField("frequency", value as CleaningFrequency)
              }
              disabled={isSubmitting}
            >
              <SelectTrigger
                id={frequencyId}
                className="w-full"
                aria-invalid={Boolean(fieldErrors.frequency)}
                aria-describedby={
                  fieldErrors.frequency ? `${frequencyId}-error` : undefined
                }
              >
                <SelectValue placeholder="Select frequency" />
              </SelectTrigger>
              <SelectContent>
                {CLEANING_FREQUENCY_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {fieldErrors.frequency ? (
              <p id={`${frequencyId}-error`} className="text-sm text-destructive">
                {fieldErrors.frequency}
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor={windowStartId}>Window start</Label>
              <Input
                id={windowStartId}
                name="window_start"
                type="time"
                value={values.window_start}
                onChange={(event) =>
                  updateField("window_start", event.target.value)
                }
                aria-invalid={Boolean(fieldErrors.window_start)}
                aria-describedby={
                  fieldErrors.window_start
                    ? `${windowStartId}-error`
                    : undefined
                }
                disabled={isSubmitting}
              />
              {fieldErrors.window_start ? (
                <p
                  id={`${windowStartId}-error`}
                  className="text-sm text-destructive"
                >
                  {fieldErrors.window_start}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor={windowEndId}>Window end</Label>
              <Input
                id={windowEndId}
                name="window_end"
                type="time"
                value={values.window_end}
                onChange={(event) =>
                  updateField("window_end", event.target.value)
                }
                aria-invalid={Boolean(fieldErrors.window_end)}
                aria-describedby={
                  fieldErrors.window_end ? `${windowEndId}-error` : undefined
                }
                disabled={isSubmitting}
              />
              {fieldErrors.window_end ? (
                <p
                  id={`${windowEndId}-error`}
                  className="text-sm text-destructive"
                >
                  {fieldErrors.window_end}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor={startDateId}>Start date (optional)</Label>
            <Input
              id={startDateId}
              name="start_date"
              type="date"
              value={values.start_date}
              onChange={(event) => updateField("start_date", event.target.value)}
              aria-invalid={Boolean(fieldErrors.start_date)}
              aria-describedby={
                fieldErrors.start_date ? `${startDateId}-error` : undefined
              }
              disabled={isSubmitting}
            />
            {fieldErrors.start_date ? (
              <p id={`${startDateId}-error`} className="text-sm text-destructive">
                {fieldErrors.start_date}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Leave blank to use today&apos;s calendar date in the backend time
                zone. Frequency cycles are anchored to this date.
              </p>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || !room.is_active}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="animate-spin" aria-hidden="true" />
                  <span>Adding schedule...</span>
                </>
              ) : (
                "Add schedule"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

RoomScheduleFormDialog.displayName = "RoomScheduleFormDialog";
