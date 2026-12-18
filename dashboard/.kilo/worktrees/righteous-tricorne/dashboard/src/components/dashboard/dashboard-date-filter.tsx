import { useState, type FormEvent } from "react";
import { CalendarDays } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  formatRangeLabel,
  resolvePresetRange,
  type DashboardDatePreset,
  type DashboardDateRange,
  validateCustomDateRange,
} from "@/lib/dashboard";

type DashboardDateFilterProps = {
  value: DashboardDateRange;
  onChange: (range: DashboardDateRange) => void;
};

const PRESET_OPTIONS: Array<{
  value: Exclude<DashboardDatePreset, "custom">;
  label: string;
}> = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
];

export function DashboardDateFilter({
  value,
  onChange,
}: DashboardDateFilterProps) {
  const [showCustom, setShowCustom] = useState(value.preset === "custom");
  const [draftFrom, setDraftFrom] = useState(value.from);
  const [draftTo, setDraftTo] = useState(value.to);
  const [customError, setCustomError] = useState<string | null>(null);

  const handlePresetChange = (
    preset: Exclude<DashboardDatePreset, "custom">,
  ) => {
    setShowCustom(false);
    setCustomError(null);
    onChange(resolvePresetRange(preset));
  };

  const handleCustomToggle = () => {
    if (!showCustom) {
      if (value.preset !== "custom") {
        setDraftFrom(value.from);
        setDraftTo(value.to);
      }
      setCustomError(null);
    }
    setShowCustom((current) => !current);
  };

  const handleApplyCustom = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const error = validateCustomDateRange(draftFrom, draftTo);
    if (error) {
      setCustomError(error);
      return;
    }
    setCustomError(null);
    onChange({ preset: "custom", from: draftFrom, to: draftTo });
  };

  return (
    <section
      aria-label="Dashboard date range"
      className="flex flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground shadow-sm"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-2 text-sm font-medium">
            <CalendarDays
              aria-hidden="true"
              className="size-4 text-muted-foreground"
            />
            Date range
          </span>
          <div
            role="group"
            aria-label="Preset date ranges"
            className="flex flex-wrap items-center gap-2"
          >
            {PRESET_OPTIONS.map((option) => {
              const isActive = value.preset === option.value;
              return (
                <Button
                  key={option.value}
                  type="button"
                  size="sm"
                  variant={isActive ? "default" : "outline"}
                  aria-pressed={isActive}
                  onClick={() => handlePresetChange(option.value)}
                >
                  {option.label}
                </Button>
              );
            })}
            <Button
              type="button"
              size="sm"
              variant={showCustom ? "default" : "outline"}
              aria-expanded={showCustom}
              aria-controls="custom-date-range-panel"
              onClick={handleCustomToggle}
            >
              Custom
            </Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Showing {formatRangeLabel(value.from, value.to)}
        </p>
      </div>

      {showCustom ? (
        <form
          id="custom-date-range-panel"
          onSubmit={handleApplyCustom}
          noValidate
          className="flex flex-col gap-2 border-t pt-3"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <div className="flex flex-col gap-1.5 sm:w-48">
              <Label htmlFor="dashboard-range-from" className="text-xs">
                From
              </Label>
              <Input
                id="dashboard-range-from"
                type="date"
                value={draftFrom}
                onChange={(event) => {
                  setDraftFrom(event.target.value);
                  if (customError) setCustomError(null);
                }}
                aria-invalid={Boolean(customError)}
                aria-describedby={
                  customError ? "dashboard-range-error" : undefined
                }
              />
            </div>
            <div className="flex flex-col gap-1.5 sm:w-48">
              <Label htmlFor="dashboard-range-to" className="text-xs">
                To
              </Label>
              <Input
                id="dashboard-range-to"
                type="date"
                value={draftTo}
                onChange={(event) => {
                  setDraftTo(event.target.value);
                  if (customError) setCustomError(null);
                }}
                aria-invalid={Boolean(customError)}
                aria-describedby={
                  customError ? "dashboard-range-error" : undefined
                }
              />
            </div>
            <Button type="submit" size="sm">
              Apply range
            </Button>
          </div>
          <p
            id="dashboard-range-error"
            role={customError ? "alert" : undefined}
            className={cn(
              "min-h-4 text-xs",
              customError ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {customError ?? "Date-only filters are evaluated by the API time zone."}
          </p>
        </form>
      ) : null}
    </section>
  );
}

DashboardDateFilter.displayName = "DashboardDateFilter";
