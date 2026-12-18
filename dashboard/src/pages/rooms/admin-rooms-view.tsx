import { useEffect, useState, type FormEvent } from "react";
import {
  DoorOpen,
  Eye,
  Pencil,
  Plus,
  QrCode,
  Search,
  SearchX,
  X,
} from "lucide-react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";

import { toApiError } from "@/api/client";
import {
  roomsApi,
  type AdminRoomItem,
  type CreateRoomPayload,
  type CreateSchedulePayload,
  type ScheduleRoomItem,
  type UpdateRoomPayload,
} from "@/api/rooms.api";
import { DataPagination } from "@/components/shared/data-pagination";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { PageContainer } from "@/components/shared/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { AdminRoomDetailsDialog } from "@/components/rooms/room-details-dialog";
import { RoomStatusBadge } from "@/components/rooms/room-badges";
import { RoomFormDialog } from "@/components/rooms/room-form-dialog";
import { RoomScheduleFormDialog } from "@/components/rooms/room-schedule-form-dialog";
import { RoomsListSkeleton } from "@/components/rooms/rooms-list-skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAdminRooms, useAdminRoomSchedules } from "@/hooks/use-rooms";

const PAGE_SIZE = 10;
const SCHEDULES_PAGE_SIZE = 20;

type RoomStatusFilter = "all" | "active" | "inactive";

type RoomFormState =
  | { mode: "create" }
  | { mode: "edit"; room: AdminRoomItem }
  | null;

export function AdminRoomsView() {
  const [searchParams, setSearchParams] = useSearchParams();

  const searchQuery = (searchParams.get("search") ?? "").trim();
  const floorQuery = (searchParams.get("floor") ?? "").trim();
  const isActiveParam = searchParams.get("is_active");
  const isActiveFilter =
    isActiveParam === "true"
      ? true
      : isActiveParam === "false"
        ? false
        : undefined;
  const statusFilter: RoomStatusFilter =
    isActiveFilter === true
      ? "active"
      : isActiveFilter === false
        ? "inactive"
        : "all";
  const pageParam = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const page = Number.isFinite(pageParam) && pageParam >= 1 ? pageParam : 1;

  const [searchInput, setSearchInput] = useState(searchQuery);
  const [floorInput, setFloorInput] = useState(floorQuery);
  const [selectedRoom, setSelectedRoom] = useState<AdminRoomItem | null>(null);
  const [schedulesPage, setSchedulesPage] = useState(1);
  const [formState, setFormState] = useState<RoomFormState>(null);
  const [scheduleRoom, setScheduleRoom] = useState<AdminRoomItem | null>(null);

  useEffect(() => {
    setSearchInput(searchQuery);
    setFloorInput(floorQuery);
  }, [searchQuery, floorQuery]);

  const { state, refresh } = useAdminRooms({
    page,
    limit: PAGE_SIZE,
    search: searchQuery || undefined,
    floor: floorQuery || undefined,
    is_active: isActiveFilter,
  });

  const { state: schedulesState, refresh: refreshSchedules } =
    useAdminRoomSchedules(selectedRoom?.id ?? null, {
      page: schedulesPage,
      limit: SCHEDULES_PAGE_SIZE,
    });

  useEffect(() => {
    if (
      state.status === "success" &&
      state.pagination &&
      state.pagination.totalPages > 0 &&
      page > state.pagination.totalPages
    ) {
      const next = new URLSearchParams(searchParams);
      next.set("page", String(state.pagination.totalPages));
      setSearchParams(next, { replace: true });
    }
  }, [state.status, state.pagination, page, searchParams, setSearchParams]);

  useEffect(() => {
    if (
      schedulesState.status === "success" &&
      schedulesState.pagination &&
      schedulesState.pagination.totalPages > 0 &&
      schedulesPage > schedulesState.pagination.totalPages
    ) {
      setSchedulesPage(schedulesState.pagination.totalPages);
    }
  }, [schedulesState.status, schedulesState.pagination, schedulesPage]);

  const visibleRooms = state.data;

  const hasActiveFilters =
    searchInput.trim() !== "" ||
    floorInput.trim() !== "" ||
    searchQuery !== "" ||
    floorQuery !== "" ||
    statusFilter !== "all";

  const clearFilters = () => {
    setSearchInput("");
    setFloorInput("");
    setSearchParams(new URLSearchParams());
  };

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = new URLSearchParams();
    const nextSearch = searchInput.trim();
    const nextFloor = floorInput.trim();
    if (nextSearch) {
      next.set("search", nextSearch);
    }
    if (nextFloor) {
      next.set("floor", nextFloor);
    }
    if (isActiveFilter !== undefined) {
      next.set("is_active", String(isActiveFilter));
    }
    setSearchParams(next);
  };

  const handleStatusFilterChange = (value: RoomStatusFilter) => {
    const next = new URLSearchParams(searchParams);
    if (value === "all") {
      next.delete("is_active");
    } else {
      next.set("is_active", value === "active" ? "true" : "false");
    }
    next.delete("page");
    setSearchParams(next);
  };

  const handlePageChange = (nextPage: number) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage <= 1) {
      next.delete("page");
    } else {
      next.set("page", String(nextPage));
    }
    setSearchParams(next);
  };

  const handleCreateRoom = async (payload: CreateRoomPayload) => {
    try {
      const { room } = await roomsApi.createRoom(payload);
      toast.success(`Room "${room.name}" created.`);
      refresh();
    } catch (error) {
      toast.error(toApiError(error).message);
      throw error;
    }
  };

  const handleUpdateRoom = async (
    roomId: string,
    payload: UpdateRoomPayload,
  ) => {
    try {
      const { room } = await roomsApi.updateRoom(roomId, payload);
      toast.success(`Room "${room.name}" updated.`);
      setSelectedRoom((current) =>
        current && current.id === room.id ? room : current,
      );
      refresh();
    } catch (error) {
      toast.error(toApiError(error).message);
      throw error;
    }
  };

  const handleRegenerateQr = async (roomId: string) => {
    try {
      const { room } = await roomsApi.updateRoom(roomId, {
        regenerateQr: true,
      });
      toast.success(
        `QR code regenerated for "${room.name}". Replace any printed copies.`,
      );
      setSelectedRoom((current) =>
        current && current.id === room.id ? room : current,
      );
      refresh();
    } catch (error) {
      toast.error(toApiError(error).message);
      throw error;
    }
  };

  const handleSelectRoom = (room: AdminRoomItem | null) => {
    setSelectedRoom(room);
    setSchedulesPage(1);
  };

  const handleAddSchedule = async (payload: CreateSchedulePayload) => {
    if (!scheduleRoom) {
      return;
    }

    const targetRoom = scheduleRoom;
    try {
      await roomsApi.createRoomSchedule(targetRoom.id, payload);
      if (selectedRoom?.id === targetRoom.id) {
        refreshSchedules();
      }
      toast.success(`Cleaning schedule added to "${targetRoom.name}".`);
    } catch (error) {
      toast.error(toApiError(error).message);
      throw error;
    }
  };

  const handleToggleSchedule = async (schedule: ScheduleRoomItem) => {
    try {
      const { schedule: updated } = await roomsApi.updateSchedule(schedule.id, {
        is_active: !schedule.is_active,
      });
      if (selectedRoom?.id === updated.room_id) {
        refreshSchedules();
      }
      toast.success(
        updated.is_active
          ? "Cleaning schedule activated."
          : "Cleaning schedule deactivated.",
      );
    } catch (error) {
      toast.error(toApiError(error).message);
      throw error;
    }
  };

  const handleDeleteSchedule = async (schedule: ScheduleRoomItem) => {
    try {
      await roomsApi.deleteSchedule(schedule.id);
      if (selectedRoom?.id === schedule.room_id) {
        refreshSchedules();
      }
      toast.success("Cleaning schedule deleted.");
    } catch (error) {
      toast.error(toApiError(error).message);
      throw error;
    }
  };

  const isInitialLoading =
    state.status === "idle" || state.status === "loading";

  return (
    <PageContainer>
      <PageHeader
        title="Rooms"
        description="Organize rooms, floors, and QR codes used for scan verification."
        actions={
          <Button
            type="button"
            onClick={() => setFormState({ mode: "create" })}
          >
            <Plus aria-hidden="true" />
            Add room
          </Button>
        }
      />

      <Card className="gap-0 py-4">
        <CardContent className="flex flex-col gap-3 px-4 sm:px-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <form
              onSubmit={handleSearchSubmit}
              className="grid flex-1 gap-3 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
            >
              <div className="flex flex-col gap-2">
                <Label htmlFor="room-search-input">Search</Label>
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    id="room-search-input"
                    name="room_search"
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    placeholder="Search name, floor, or ID"
                    autoComplete="off"
                    className="pl-9"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="room-floor-filter">Floor</Label>
                <Input
                  id="room-floor-filter"
                  name="floor_filter"
                  value={floorInput}
                  onChange={(event) => setFloorInput(event.target.value)}
                  placeholder="Exact floor (e.g. Floor 1)"
                  autoComplete="off"
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="room-status-filter">Status</Label>
                <Select
                  name="status_filter"
                  value={statusFilter}
                  onValueChange={(value) =>
                    handleStatusFilterChange(value as RoomStatusFilter)
                  }
                >
                  <SelectTrigger id="room-status-filter" className="w-full">
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" className="self-start sm:self-auto">
                Search
              </Button>
            </form>

            {hasActiveFilters ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="self-start sm:self-auto"
              >
                <X aria-hidden="true" />
                Clear filters
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {isInitialLoading ? (
        <RoomsListSkeleton count={4} />
      ) : state.status === "error" ? (
        <ErrorState
          title="Unable to load rooms"
          error={state.error}
          onRetry={refresh}
        />
      ) : visibleRooms.length === 0 ? (
        hasActiveFilters ? (
          <EmptyState
            icon={SearchX}
            title="No rooms match these filters"
            description="Try a different search query, floor, or status filter."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearFilters}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={DoorOpen}
            title="No rooms yet"
            description="Create the first room to generate a QR code and assign cleaning schedules."
            action={
              <Button
                type="button"
                size="sm"
                onClick={() => setFormState({ mode: "create" })}
              >
                <Plus aria-hidden="true" />
                Add room
              </Button>
            }
          />
        )
      ) : (
        <>
          <ul className="grid gap-3">
            {visibleRooms.map((room) => (
              <li key={room.id}>
                <Card className="gap-0 py-4">
                  <CardContent className="flex flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        aria-hidden="true"
                        className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
                      >
                        <DoorOpen className="size-4" />
                      </span>
                      <div className="flex min-w-0 flex-col gap-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="break-words text-sm font-semibold sm:text-base">
                            {room.name}
                          </h2>
                          <RoomStatusBadge isActive={room.is_active} />
                          <Badge variant="outline" className="gap-1">
                            <QrCode aria-hidden="true" className="size-3" />
                            QR available
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Floor: {room.floor}
                        </p>
                        <p className="break-all text-xs text-muted-foreground">
                          Room ID:{" "}
                          <code className="font-mono">{room.id}</code>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pl-12 sm:justify-end sm:pl-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleSelectRoom(room)}
                      >
                        <Eye aria-hidden="true" />
                        View details
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setFormState({ mode: "edit", room })}
                      >
                        <Pencil aria-hidden="true" />
                        Edit
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>

          {state.pagination ? (
            <DataPagination
              pagination={state.pagination}
              itemLabel="rooms"
              onPageChange={handlePageChange}
            />
          ) : null}
        </>
      )}

      {selectedRoom ? (
        <AdminRoomDetailsDialog
          key={selectedRoom.id}
          open
          room={selectedRoom}
          schedules={schedulesState.data}
          schedulesStatus={schedulesState.status}
          schedulesError={schedulesState.error}
          schedulesPagination={schedulesState.pagination}
          onRetrySchedules={refreshSchedules}
          onSchedulesPageChange={setSchedulesPage}
          onOpenChange={(open) => {
            if (!open) {
              handleSelectRoom(null);
            }
          }}
          onEdit={(room) => setFormState({ mode: "edit", room })}
          onAddSchedule={(room) => setScheduleRoom(room)}
          onRegenerateQr={handleRegenerateQr}
          onToggleSchedule={handleToggleSchedule}
          onDeleteSchedule={handleDeleteSchedule}
        />
      ) : null}

      {formState?.mode === "create" ? (
        <RoomFormDialog
          open
          mode="create"
          onOpenChange={(open) => {
            if (!open) {
              setFormState(null);
            }
          }}
          onSubmit={handleCreateRoom}
        />
      ) : null}

      {formState?.mode === "edit" ? (
        <RoomFormDialog
          open
          mode="edit"
          room={formState.room}
          onOpenChange={(open) => {
            if (!open) {
              setFormState(null);
            }
          }}
          onSubmit={(payload) => handleUpdateRoom(formState.room.id, payload)}
        />
      ) : null}

      {scheduleRoom ? (
        <RoomScheduleFormDialog
          open
          room={scheduleRoom}
          onOpenChange={(open) => {
            if (!open) {
              setScheduleRoom(null);
            }
          }}
          onSubmit={handleAddSchedule}
        />
      ) : null}
    </PageContainer>
  );
}

AdminRoomsView.displayName = "AdminRoomsView";
