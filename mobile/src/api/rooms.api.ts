import type { ListMyRoomsResponse, StaffRoomItem } from "@/types/rooms";
import { apiClient } from "./client";

export type GetMyRoomsParams = {
  page?: number;
  limit?: number;
};

const MAX_PAGE_LIMIT = 100;
const MAX_PAGES_TO_FETCH = 20;

function buildMyRoomsPath(params: GetMyRoomsParams = {}): string {
  const queryParts: string[] = [];

  if (params.page !== undefined) {
    queryParts.push(`page=${encodeURIComponent(String(params.page))}`);
  }
  if (params.limit !== undefined) {
    queryParts.push(`limit=${encodeURIComponent(String(params.limit))}`);
  }

  return queryParts.length > 0 ? `rooms/my?${queryParts.join("&")}` : "rooms/my";
}

export const roomsApi = {
  getMyRooms: (params: GetMyRoomsParams = {}): Promise<ListMyRoomsResponse> =>
    apiClient.get<ListMyRoomsResponse>(buildMyRoomsPath(params)),

  /**
   * Fetches all assigned rooms for the authenticated staff member so client-side
   * search, floor tabs, and status tabs cover the complete assignment list.
   */
  getAllMyRooms: async (): Promise<StaffRoomItem[]> => {
    const firstPage = await roomsApi.getMyRooms({
      page: 1,
      limit: MAX_PAGE_LIMIT,
    });

    const totalPages = Math.min(
      firstPage.pagination.totalPages,
      MAX_PAGES_TO_FETCH,
    );

    if (totalPages <= 1) {
      return firstPage.data;
    }

    const byId = new Map<string, StaffRoomItem>();
    for (const room of firstPage.data) {
      byId.set(room.id, room);
    }

    for (let page = 2; page <= totalPages; page += 1) {
      const nextPage = await roomsApi.getMyRooms({
        page,
        limit: MAX_PAGE_LIMIT,
      });
      for (const room of nextPage.data) {
        byId.set(room.id, room);
      }
    }

    return Array.from(byId.values());
  },
};
