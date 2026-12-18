import { useEffect, useState, type FormEvent } from "react";
import { CalendarDays, DoorOpen, RotateCcw, Users, X } from "lucide-react";

import { Button } from "@/components/ui/button";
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
  formatProofRangeLabel,
  hasNonDefaultProofFilters,
  PROOF_DATE_PRESET_OPTIONS,
  resolveProofDatePresetRange,
  validateProofCustomRange,
  type FilterRoomOption,
  type FilterStaffOption,
  type ProofTrailDatePreset,
  type ProofTrailFilters as ProofTrailFiltersValue,
} from "@/lib/proof-trail";
import { cn } from "@/lib/utils";

const ALL_VALUE = "__all__";

type ProofTrailFiltersProps = {
  value: ProofTrailFiltersValue;
  rooms: readonly FilterRoomOption[];
  staff: readonly FilterStaffOption[];
  loadingOptions?: boolean;
  onChange: (next: ProofTrailFiltersValue) => void;
  onReset: () => void;
};

export function ProofTrailFilters({
  value,
  rooms,
  staff,
  loadingOptions = false,
  onChange,
  onReset,
}: ProofTrailFiltersProps) {
  const [showCustom, setShowCustom] = useState(
    value.dateRange.preset === "custom",
  );
  const [draftFrom, setDraftFrom] = useState(value.dateRange.from);
  const [draftTo, setDraftTo] = useState(value.dateRange.to);
  const [customError, setCustomError] = useState<string | null>(null);

  useEffect(() => {
    setDraftFrom(value.dateRange.from);
    setDraftTo(value.dateRange.to);
    if (value.dateRange.preset !== "custom") {
      setShowCustom(false);
      setCustomError(null);
    }
  }, [value.dateRange.from, value.dateRange.to, value.dateRange.preset]);

  const canReset = hasNonDefaultProofFilters(value);

  const handleRoomChange = (nextValue: string) => {
    onChange({
      ...value,
      roomId: nextValue === ALL_VALUE ? null : nextValue,
    });
  };

  const handleStaffChange = (nextValue: string) => {
    onChange({
      ...value,
      staffId: nextValue === ALL_VALUE ? null : nextValue,
    });
  };

  const handlePresetClick = (
    preset: Exclude<ProofTrailDatePreset, "custom">,
  ) => {
    setShowCustom(false);
    setCustomError(null);
    onChange({
      ...value,
      dateRange: resolveProofDatePresetRange(preset),
    });
  };

  const handleToggleCustom = () => {
    if (!showCustom) {
      setDraftFrom(value.dateRange.from);
      setDraftTo(value.dateRange.to);
      setCustomError(null);
    }
    setShowCustom((current) => !current);
  };

  const handleApplyCustom = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const error = validateProofCustomRange(draftFrom, draftTo);
    if (error) {
      setCustomError(error);
      return;
    }
    setCustomError(null);
    onChange({
      ...value,
      dateRange: {
        preset: "custom",
        from: draftFrom,
        to: draftTo,
      },
    });
  };

  return (
    <section
      aria-label="Proof Trail filters"
      className="flex flex-col gap-4 rounded-xl border bg-card p-4 text-card-foreground shadow-sm"
    >
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
        <div className="flex flex-col gap-1.5">
          <Label
            htmlFor="proof-filter-room"
            className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
          >
            <DoorOpen aria-hidden="true" className="size-3.5" />
            Room
          </Label>
          <div className="flex items-center gap-1.5">
            <Select
              value={value.roomId ?? ALL_VALUE}
              onValueChange={handleRoomChange}
              disabled={loadingOptions && rooms.length === 0}
            >
              <SelectTrigger id="proof-filter-room" className="w-full">
                <SelectValue
                  placeholder={
                    loadingOptions ? "Loading rooms..." : "All rooms"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_VALUE}>All rooms</SelectItem>
                {rooms.map((room) => (
                  <SelectItem key={room.id} value={room.id}>
                    {room.name} ({room.floor})
                    {!room.isActive ? " · Inactive" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {value.roomId ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9 shrink-0"
                onClick={() => onChange({ ...value, roomId: null })}
                aria-label="Clear room filter"
              >
                <X className="size-4" />
              </Button>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label
            htmlFor="proof-filter-staff"
            className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
          >
            <Users aria-hidden="true" className="size-3.5" />
            Staff member
          </Label>
          <div className="flex items-center gap-1.5">
            <Select
              value={value.staffId ?? ALL_VALUE}
              onValueChange={handleStaffChange}
              disabled={loadingOptions && staff.length === 0}
            >
              <SelectTrigger id="proof-filter-staff" className="w-full">
                <SelectValue
                  placeholder={
                    loadingOptions ? "Loading staff..." : "All staff"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_VALUE}>All staff</SelectItem>
                {staff.map((member) => (
                  <SelectItem key={member.id} value={member.id}>
                    {member.name}
                    {member.role === "admin" ? " (Admin)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {value.staffId ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9 shrink-0"
                onClick={() => onChange({ ...value, staffId: null })}
                aria-label="Clear staff filter"
              >
                <X className="size-4" />
              </Button>
            ) : null}
          </div>
        </div>

        <div className="flex items-center justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onReset}
            disabled={!canReset}
          >
            <RotateCcw aria-hidden="true" className="size-3.5" />
            Reset filters
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <CalendarDays aria-hidden="true" className="size-3.5" />
            Period
          </span>
          <div
            role="group"
            aria-label="Date range presets"
            className="flex flex-wrap items-center gap-1.5"
          >
            {PROOF_DATE_PRESET_OPTIONS.map((option) => {
              const isActive = value.dateRange.preset === option.value;
              return (
                <Button
                  key={option.value}
                  type="button"
                  size="sm"
                  variant={isActive ? "default" : "outline"}
                  aria-pressed={isActive}
                  onClick={() => handlePresetClick(option.value)}
                >
                  {option.label}
                </Button>
              );
            })}
            <Button
              type="button"
              size="sm"
              variant={
                showCustom || value.dateRange.preset === "custom"
                  ? "default"
                  : "outline"
              }
              aria-expanded={showCustom}
              aria-controls="proof-custom-date-range"
              onClick={handleToggleCustom}
            >
              Custom range
            </Button>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          Showing{" "}
          <span className="font-medium text-foreground">
            {formatProofRangeLabel(value.dateRange)}
          </span>
        </p>
      </div>

      {showCustom ? (
        <form
          id="proof-custom-date-range"
          onSubmit={handleApplyCustom}
          noValidate
          className="flex flex-col gap-2 border-t pt-3"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <div className="flex flex-col gap-1.5 sm:w-48">
              <Label htmlFor="proof-range-from" className="text-xs">
                From
              </Label>
              <Input
                id="proof-range-from"
                type="date"
                value={draftFrom}
                onChange={(event) => {
                  setDraftFrom(event.target.value);
                  if (customError) setCustomError(null);
                }}
                aria-invalid={Boolean(customError)}
                aria-describedby={customError ? "proof-range-error" : undefined}
              />
            </div>
            <div className="flex flex-col gap-1.5 sm:w-48">
              <Label htmlFor="proof-range-to" className="text-xs">
                To
              </Label>
              <Input
                id="proof-range-to"
                type="date"
                value={draftTo}
                onChange={(event) => {
                  setDraftTo(event.target.value);
                  if (customError) setCustomError(null);
                }}
                aria-invalid={Boolean(customError)}
                aria-describedby={customError ? "proof-range-error" : undefined}
              />
            </div>
            <Button type="submit" size="sm">
              Apply range
            </Button>
          </div>
          <p
            id="proof-range-error"
            role={customError ? "alert" : undefined}
            className={cn(
              "min-h-4 text-xs",
              customError ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {customError ??
              "Date-only filters are evaluated using the API time zone (up to 366 days)."}
          </p>
        </form>
      ) : null}
    </section>
  );
}

ProofTrailFilters.displayName = "ProofTrailFilters";
