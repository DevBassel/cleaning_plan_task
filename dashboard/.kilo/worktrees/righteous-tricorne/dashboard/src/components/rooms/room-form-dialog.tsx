import { useEffect, useId, useState } from "react";
import type { FormEvent } from "react";
import { Loader2 } from "lucide-react";

import { toApiError } from "@/api/client";
import type {
  AdminRoomItem,
  CreateRoomPayload,
  UpdateRoomPayload,
} from "@/api/rooms.api";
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
  buildCreateRoomPayload,
  buildRoomUpdatePayload,
  FLOOR_MAX_LENGTH,
  ROOM_NAME_MAX_LENGTH,
  validateRoomFormValues,
} from "@/lib/rooms";

type RoomFormDialogBaseProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type CreateRoomFormDialogProps = RoomFormDialogBaseProps & {
  mode: "create";
  room?: never;
  onSubmit: (payload: CreateRoomPayload) => Promise<void>;
};

type EditRoomFormDialogProps = RoomFormDialogBaseProps & {
  mode: "edit";
  room: AdminRoomItem;
  onSubmit: (payload: UpdateRoomPayload) => Promise<void>;
};

export type RoomFormDialogProps =
  | CreateRoomFormDialogProps
  | EditRoomFormDialogProps;

type FieldErrors = {
  name?: string;
  floor?: string;
};

export function RoomFormDialog(props: RoomFormDialogProps) {
  const { open, onOpenChange, mode } = props;
  const room = mode === "edit" ? props.room : null;

  const formId = useId();
  const nameId = `${formId}-name`;
  const nameErrorId = `${formId}-name-error`;
  const floorId = `${formId}-floor`;
  const floorErrorId = `${formId}-floor-error`;
  const activeId = `${formId}-active`;

  const [name, setName] = useState(room?.name ?? "");
  const [floor, setFloor] = useState(room?.floor ?? "");
  const [isActive, setIsActive] = useState(room?.is_active ?? true);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setName(room?.name ?? "");
    setFloor(room?.floor ?? "");
    setIsActive(room?.is_active ?? true);
    setFieldErrors({});
    setSubmitError(null);
    setIsSubmitting(false);
  }, [open, mode, room]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!isSubmitting) {
      onOpenChange(nextOpen);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);

    const errors = validateRoomFormValues({ name, floor });
    setFieldErrors(errors);
    if (errors.name || errors.floor) {
      return;
    }

    let payload: CreateRoomPayload | UpdateRoomPayload;
    if (props.mode === "create") {
      payload = buildCreateRoomPayload({ name, floor });
    } else {
      payload = buildRoomUpdatePayload(props.room, { name, floor, isActive });
      if (Object.keys(payload).length === 0) {
        setSubmitError("No changes to save.");
        return;
      }
    }

    setIsSubmitting(true);
    try {
      if (props.mode === "create") {
        await props.onSubmit(payload as CreateRoomPayload);
      } else {
        await props.onSubmit(payload as UpdateRoomPayload);
      }
      onOpenChange(false);
    } catch (error) {
      setSubmitError(toApiError(error).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add room" : "Edit room"}</DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "Create a room. The backend generates its QR token automatically."
              : "Update the room's name, floor, or active status. QR token changes use the separate regenerate action."}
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

          <div className="flex flex-col gap-2">
            <Label htmlFor={nameId}>Room name</Label>
            <Input
              id={nameId}
              name="name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setSubmitError(null);
                if (fieldErrors.name) {
                  setFieldErrors((current) => ({
                    ...current,
                    name: undefined,
                  }));
                }
              }}
              placeholder="e.g. Main Lobby"
              maxLength={ROOM_NAME_MAX_LENGTH}
              autoComplete="off"
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? nameErrorId : undefined}
              disabled={isSubmitting}
              autoFocus
            />
            {fieldErrors.name ? (
              <p id={nameErrorId} className="text-sm text-destructive">
                {fieldErrors.name}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor={floorId}>Floor</Label>
            <Input
              id={floorId}
              name="floor"
              value={floor}
              onChange={(event) => {
                setFloor(event.target.value);
                setSubmitError(null);
                if (fieldErrors.floor) {
                  setFieldErrors((current) => ({
                    ...current,
                    floor: undefined,
                  }));
                }
              }}
              placeholder="e.g. Floor 1"
              maxLength={FLOOR_MAX_LENGTH}
              autoComplete="off"
              aria-invalid={Boolean(fieldErrors.floor)}
              aria-describedby={fieldErrors.floor ? floorErrorId : undefined}
              disabled={isSubmitting}
            />
            {fieldErrors.floor ? (
              <p id={floorErrorId} className="text-sm text-destructive">
                {fieldErrors.floor}
              </p>
            ) : null}
          </div>

          {mode === "edit" ? (
            <div className="flex items-start gap-3 rounded-lg border p-3">
              <input
                id={activeId}
                type="checkbox"
                checked={isActive}
                onChange={(event) => {
                  setIsActive(event.target.checked);
                  setSubmitError(null);
                }}
                disabled={isSubmitting}
                className="mt-0.5 size-4 shrink-0 accent-primary"
              />
              <div className="flex flex-col gap-1">
                <Label htmlFor={activeId}>Active room</Label>
                <p className="text-xs text-muted-foreground">
                  Inactive rooms are hidden from staff and cannot be scanned or
                  assigned new schedules. Historical records are preserved.
                </p>
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="animate-spin" aria-hidden="true" />
                  <span>{mode === "create" ? "Creating..." : "Saving..."}</span>
                </>
              ) : mode === "create" ? (
                "Create room"
              ) : (
                "Save changes"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

RoomFormDialog.displayName = "RoomFormDialog";
