import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { FocusEvent, KeyboardEvent } from "react";
import { Check, ChevronDown, Loader2, Search, X } from "lucide-react";

import { toApiError } from "@/api/client";
import { staffApi, type StaffAccountItem } from "@/api/staff.api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { filterAndRankStaffAccounts } from "@/lib/rooms";
import { cn } from "@/lib/utils";

const INITIAL_STAFF_LIMIT = 50;
const REMOTE_SEARCH_LIMIT = 20;
const REMOTE_SEARCH_DEBOUNCE_MS = 200;

type StaffAssigneeComboboxProps = {
  id: string;
  open: boolean;
  value: string;
  selectedStaff: StaffAccountItem | null;
  disabled?: boolean;
  hasError?: boolean;
  describedBy?: string;
  autoFocus?: boolean;
  onValueChange: (value: string) => void;
  onSelectStaff: (staff: StaffAccountItem | null) => void;
  onKnownStaffLoaded?: (staff: readonly StaffAccountItem[]) => void;
};

type RemoteSearchState = {
  query: string;
  items: StaffAccountItem[];
};

export function StaffAssigneeCombobox({
  id,
  open,
  value,
  selectedStaff,
  disabled = false,
  hasError = false,
  describedBy,
  autoFocus = false,
  onValueChange,
  onSelectStaff,
  onKnownStaffLoaded,
}: StaffAssigneeComboboxProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);
  const onKnownStaffLoadedRef = useRef(onKnownStaffLoaded);
  useEffect(() => {
    onKnownStaffLoadedRef.current = onKnownStaffLoaded;
  }, [onKnownStaffLoaded]);

  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const [initialStaff, setInitialStaff] = useState<StaffAccountItem[]>([]);
  const [hasMoreServerStaff, setHasMoreServerStaff] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const [remoteSearch, setRemoteSearch] = useState<RemoteSearchState | null>(
    null,
  );
  const [isRemoteSearching, setIsRemoteSearching] = useState(false);

  const trimmedValue = value.trim();
  const effectiveQuery =
    selectedStaff && trimmedValue === selectedStaff.name ? "" : trimmedValue;

  useEffect(() => {
    if (!open) {
      setIsOpen(false);
      setActiveIndex(0);
      return;
    }

    const controller = new AbortController();
    setIsInitialLoading(true);
    setLoadError(null);

    staffApi
      .listStaff({ page: 1, limit: INITIAL_STAFF_LIMIT }, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) {
          return;
        }
        setInitialStaff(response.data);
        setHasMoreServerStaff(response.pagination.total > response.data.length);
        onKnownStaffLoadedRef.current?.(response.data);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setLoadError(toApiError(error).message);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsInitialLoading(false);
        }
      });

    return () => controller.abort();
  }, [open, retryKey]);

  useEffect(() => {
    if (!open || !hasMoreServerStaff || !effectiveQuery) {
      setIsRemoteSearching(false);
      return;
    }

    const controller = new AbortController();
    setIsRemoteSearching(true);

    const timer = window.setTimeout(() => {
      staffApi
        .listStaff(
          {
            search: effectiveQuery,
            page: 1,
            limit: REMOTE_SEARCH_LIMIT,
          },
          controller.signal,
        )
        .then((response) => {
          if (controller.signal.aborted) {
            return;
          }
          setRemoteSearch({
            query: effectiveQuery,
            items: response.data,
          });
          setLoadError(null);
          onKnownStaffLoadedRef.current?.(response.data);
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) {
            return;
          }
          setLoadError(toApiError(error).message);
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setIsRemoteSearching(false);
          }
        });
    }, REMOTE_SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, hasMoreServerStaff, effectiveQuery]);

  const visibleOptions = useMemo(() => {
    if (!effectiveQuery) {
      return initialStaff;
    }
    if (
      hasMoreServerStaff &&
      remoteSearch &&
      remoteSearch.query === effectiveQuery
    ) {
      return remoteSearch.items;
    }
    return filterAndRankStaffAccounts(initialStaff, effectiveQuery);
  }, [effectiveQuery, hasMoreServerStaff, initialStaff, remoteSearch]);

  const clampedActiveIndex =
    visibleOptions.length === 0
      ? -1
      : Math.min(Math.max(activeIndex, 0), visibleOptions.length - 1);

  useEffect(() => {
    if (!isOpen || clampedActiveIndex < 0) {
      return;
    }
    const optionEl = listboxRef.current?.querySelector<HTMLElement>(
      `[data-option-index="${clampedActiveIndex}"]`,
    );
    optionEl?.scrollIntoView({ block: "nearest" });
  }, [isOpen, clampedActiveIndex]);

  const handleSelect = (staff: StaffAccountItem) => {
    onSelectStaff(staff);
    onValueChange(staff.name);
    setIsOpen(false);
    setActiveIndex(0);
  };

  const handleClear = () => {
    onSelectStaff(null);
    onValueChange("");
    setActiveIndex(0);
    setIsOpen(true);
    inputRef.current?.focus();
  };

  const handleContainerBlur = (event: FocusEvent<HTMLDivElement>) => {
    const nextFocus = event.relatedTarget as Node | null;
    if (!containerRef.current?.contains(nextFocus)) {
      setIsOpen(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (disabled) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setActiveIndex(0);
      } else if (visibleOptions.length > 0) {
        setActiveIndex((prev) => (prev + 1) % visibleOptions.length);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setActiveIndex(Math.max(visibleOptions.length - 1, 0));
      } else if (visibleOptions.length > 0) {
        setActiveIndex(
          (prev) =>
            (prev - 1 + visibleOptions.length) % visibleOptions.length,
        );
      }
      return;
    }

    if (event.key === "Enter" && isOpen) {
      const activeOption =
        clampedActiveIndex >= 0 ? visibleOptions[clampedActiveIndex] : undefined;
      if (activeOption) {
        event.preventDefault();
        handleSelect(activeOption);
      }
      return;
    }

    if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      event.stopPropagation();
      setIsOpen(false);
    }
  };

  const isLoadingList = isInitialLoading || isRemoteSearching;
  const activeOptionId =
    isOpen && clampedActiveIndex >= 0
      ? `${listboxId}-option-${clampedActiveIndex}`
      : undefined;

  return (
    <div className="flex flex-col gap-2">
      <div
        ref={containerRef}
        onBlur={handleContainerBlur}
        className="relative"
      >
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />

        <Input
          ref={inputRef}
          id={id}
          name="assigned_to"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeOptionId}
          aria-invalid={hasError}
          aria-describedby={describedBy}
          value={value}
          onChange={(event) => {
            if (selectedStaff) {
              onSelectStaff(null);
            }
            onValueChange(event.target.value);
            setActiveIndex(0);
            setIsOpen(true);
          }}
          onClick={() => {
            if (!disabled) {
              setIsOpen(true);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search by staff ID, name, or email"
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          autoFocus={autoFocus}
          className="pl-9 pr-16"
        />

        <div className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-0.5">
          {value && !disabled ? (
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={handleClear}
              aria-label="Clear assigned staff"
              className="flex size-6 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}

          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              if (disabled) {
                return;
              }
              inputRef.current?.focus();
              setIsOpen((current) => !current);
            }}
            disabled={disabled}
            aria-label={isOpen ? "Hide staff list" : "Show staff list"}
            tabIndex={-1}
            className="flex size-6 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
          >
            {isLoadingList ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <ChevronDown
                className={cn(
                  "size-3.5 transition-transform",
                  isOpen && "rotate-180",
                )}
                aria-hidden="true"
              />
            )}
          </button>
        </div>

        {isOpen ? (
          <div
            ref={listboxRef}
            id={listboxId}
            role="listbox"
            aria-label="Staff accounts"
            className="absolute top-full right-0 left-0 z-20 mt-1 max-h-56 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
          >
            {isLoadingList && visibleOptions.length === 0 ? (
              <div className="flex items-center gap-2 px-2.5 py-2 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                <span>Searching staff...</span>
              </div>
            ) : loadError && visibleOptions.length === 0 ? (
              <div className="flex items-center justify-between gap-2 px-2.5 py-2 text-xs text-muted-foreground">
                <span className="min-w-0 break-words">
                  Unable to load staff list ({loadError}). You can still type a
                  staff ID, name, or email directly.
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setRetryKey((current) => current + 1)}
                  className="h-7 shrink-0 px-2 text-xs"
                >
                  Retry
                </Button>
              </div>
            ) : visibleOptions.length === 0 ? (
              <div className="px-2.5 py-2 text-xs text-muted-foreground">
                {effectiveQuery
                  ? `No staff found matching "${effectiveQuery}".`
                  : "No staff accounts available."}
              </div>
            ) : (
              <ul className="flex flex-col gap-0.5">
                {visibleOptions.map((staff, index) => {
                  const isSelected = selectedStaff?.id === staff.id;
                  const isActive = index === clampedActiveIndex;

                  return (
                    <li
                      key={staff.id}
                      id={`${listboxId}-option-${index}`}
                      data-option-index={index}
                      role="option"
                      aria-selected={isSelected}
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => handleSelect(staff)}
                      className={cn(
                        "flex cursor-pointer items-start justify-between gap-2 rounded-sm px-2.5 py-2 text-left text-sm transition-colors",
                        isActive
                          ? "bg-accent text-accent-foreground"
                          : "hover:bg-accent/60",
                      )}
                    >
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate font-medium">
                          {staff.name}
                        </span>
                        {staff.email ? (
                          <span className="truncate text-xs text-muted-foreground">
                            {staff.email}
                          </span>
                        ) : null}
                        <code className="truncate font-mono text-[11px] text-muted-foreground">
                          {staff.id}
                        </code>
                      </div>
                      {isSelected ? (
                        <Check
                          className="mt-0.5 size-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}

            {isRemoteSearching && visibleOptions.length > 0 ? (
              <div className="mt-1 flex items-center gap-1.5 border-t px-2.5 pt-1.5 pb-1 text-[11px] text-muted-foreground">
                <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                <span>Updating matches...</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {selectedStaff ? (
        <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate font-medium text-foreground">
              Assigned to: {selectedStaff.name}
            </span>
            <span className="truncate text-muted-foreground">
              {selectedStaff.email ? `${selectedStaff.email} · ` : null}
              <code className="font-mono">{selectedStaff.id}</code>
            </span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClear}
            disabled={disabled}
            className="h-7 shrink-0 px-2 text-xs"
          >
            Change
          </Button>
        </div>
      ) : null}
    </div>
  );
}

StaffAssigneeCombobox.displayName = "StaffAssigneeCombobox";
