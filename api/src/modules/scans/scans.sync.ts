import { AppError, formatZodIssues } from "../../utils/errors.js";
import { SCAN_ROOM_SELECT_COLUMNS } from "./scans.constants.js";
import type { ScanRecorder } from "./scans.recording.js";
import type { BatchSyncInput } from "./scans.schemas.js";
import { syncScanItemSchema } from "./scans.schemas.js";
import type { PreparedScan, ScansRuntime } from "./scans.runtime.js";
import type {
  BatchSyncResponse,
  BatchSyncResultItem,
  ScanRecord,
  ScanRoomSummary,
  ScanWithRoom,
} from "./scans.types.js";
import {
  extractRawScanId,
  logScansDbError,
  parseBatchRecordScansRpcResult,
  parseScanRoomSummary,
} from "./scans.utils.js";

export interface BatchScanSyncer {
  syncOfflineScans(
    userId: string,
    input: BatchSyncInput,
  ): Promise<BatchSyncResponse>;
}

type BatchSyncRecorder = Pick<
  ScanRecorder,
  "prefetchBatchSyncContext" | "prepareScanForRecording"
>;

export function createBatchScanSyncer(
  runtime: ScansRuntime,
  recorder: BatchSyncRecorder,
): BatchScanSyncer {
  const { supabase, logger } = runtime;
  const { prefetchBatchSyncContext, prepareScanForRecording } = recorder;

  async function syncOfflineScans(
    userId: string,
    input: BatchSyncInput,
  ): Promise<BatchSyncResponse> {
    const entries = input.scans.map((rawItem, index) => ({
      index,
      rawItem,
      parsedItem: syncScanItemSchema.safeParse(rawItem),
    }));

    const resultsByIndex: (BatchSyncResultItem | undefined)[] = new Array(
      entries.length,
    );
    let synced = 0;
    let duplicate = 0;
    let failed = 0;

    const validItems = entries.flatMap((entry) =>
      entry.parsedItem.success ? [entry.parsedItem.data] : [],
    );

    // Bulk-load rooms and active schedules once per batch instead of per scan.
    const prefetched = await prefetchBatchSyncContext(userId, validItems);

    const pushFailed = (
      index: number,
      scanId: string | null,
      error: { statusCode: number; error: string; message: string },
    ): void => {
      failed += 1;
      resultsByIndex[index] = {
        index,
        scan_id: scanId,
        status: "failed",
        error,
      };
    };

    // Phase 1: validate every parsed item in memory against the prefetched context.
    const ready: { index: number; prepared: PreparedScan }[] = [];

    for (const { index, rawItem, parsedItem } of entries) {
      if (!parsedItem.success) {
        pushFailed(index, extractRawScanId(rawItem), {
          statusCode: 400,
          error: "Bad Request",
          message: formatZodIssues(parsedItem.error.issues),
        });
        continue;
      }

      try {
        const prepared = await prepareScanForRecording(
          userId,
          parsedItem.data,
          prefetched,
        );
        ready.push({ index, prepared });
      } catch (error) {
        if (error instanceof AppError) {
          pushFailed(index, parsedItem.data.scan_id, {
            statusCode: error.statusCode,
            error: error.error,
            message: error.message,
          });
        } else {
          logger.error(
            {
              operation: "syncOfflineScans.item",
              userId,
              scanId: parsedItem.data.scan_id,
              index,
            },
            "Unexpected error while syncing offline scan item",
          );
          pushFailed(index, parsedItem.data.scan_id, {
            statusCode: 500,
            error: "Internal Server Error",
            message: "Unable to process scan item",
          });
        }
      }
    }

    if (ready.length > 0) {
      // Phase 2: record all validated scans in a single batched RPC (Remote Procedure Call) round-trip.
      const { data: rpcData, error: rpcError } =
        await supabase.serviceClient.rpc("record_cleaning_scans", {
          p_user_id: userId,
          p_scans: ready.map(({ prepared }) => ({
            scan_id: prepared.item.scan_id,
            room_id: prepared.room.id,
            scanned_at: prepared.scannedAt,
            checklist: prepared.item.checklist,
          })),
          p_audit_action: "scan_synced",
        });

      if (rpcError) {
        logScansDbError(logger, "syncOfflineScans.recordScansRpc", rpcError, {
          userId,
          scanCount: ready.length,
        });
        for (const { index, prepared } of ready) {
          pushFailed(index, prepared.item.scan_id, {
            statusCode: 503,
            error: "Service Unavailable",
            message: "Unable to record cleaning scan",
          });
        }
      } else {
        let rpcResults: ReturnType<typeof parseBatchRecordScansRpcResult>;
        let parseFailed = false;
        try {
          rpcResults = parseBatchRecordScansRpcResult(rpcData);
        } catch (error) {
          parseFailed = true;
          rpcResults = [];
          logScansDbError(
            logger,
            "syncOfflineScans.parseRecordScansRpc",
            error instanceof AppError
              ? { code: String(error.statusCode) }
              : { code: "parse" },
            { userId, scanCount: ready.length },
          );
        }

        if (parseFailed || rpcResults.length !== ready.length) {
          for (const { index, prepared } of ready) {
            pushFailed(index, prepared.item.scan_id, {
              statusCode: 500,
              error: "Internal Server Error",
              message: "Unable to process scan item",
            });
          }
        } else {
          const recorded: {
            index: number;
            prepared: PreparedScan;
            scan: ScanRecord;
            duplicate: boolean;
          }[] = [];
          const mismatchRoomIds = new Set<string>();

          for (let i = 0; i < ready.length; i += 1) {
            const entry = ready[i]!;
            const { index, prepared } = entry;
            const rpcItem = rpcResults[i];

            if (!rpcItem || rpcItem.scan_id !== prepared.item.scan_id) {
              pushFailed(index, prepared.item.scan_id, {
                statusCode: 500,
                error: "Internal Server Error",
                message: "Unable to process scan item",
              });
              continue;
            }

            if (rpcItem.status === "conflict") {
              pushFailed(index, prepared.item.scan_id, {
                statusCode: 409,
                error: "Conflict",
                message: "A scan with this scan_id already exists",
              });
              continue;
            }

            if (rpcItem.status === "error") {
              pushFailed(index, prepared.item.scan_id, {
                statusCode: 503,
                error: "Service Unavailable",
                message: "Unable to record cleaning scan",
              });
              continue;
            }

            if (rpcItem.scan.room_id !== prepared.room.id) {
              mismatchRoomIds.add(rpcItem.scan.room_id);
            }
            recorded.push({
              index,
              prepared,
              scan: rpcItem.scan,
              duplicate: rpcItem.status === "duplicate",
            });
          }

          // Bulk-load any rooms referenced by pre-existing scans with another room_id.
          const mismatchRooms = new Map<string, ScanRoomSummary>();
          let mismatchLookupFailed = false;
          if (mismatchRoomIds.size > 0) {
            const { data: rawRooms, error: roomsError } =
              await supabase.serviceClient
                .from("rooms")
                .select(SCAN_ROOM_SELECT_COLUMNS)
                .in("id", Array.from(mismatchRoomIds));

            if (roomsError) {
              logScansDbError(
                logger,
                "syncOfflineScans.loadMismatchedRooms",
                roomsError,
                { userId, roomCount: mismatchRoomIds.size },
              );
              mismatchLookupFailed = true;
            } else {
              for (const rawRoom of rawRooms ?? []) {
                const room = parseScanRoomSummary(rawRoom);
                mismatchRooms.set(room.id, room);
              }
            }
          }

          for (const {
            index,
            prepared,
            scan,
            duplicate: isDuplicate,
          } of recorded) {
            let room: ScanRoomSummary | undefined;
            if (scan.room_id === prepared.room.id) {
              room = prepared.room;
            } else if (mismatchLookupFailed) {
              pushFailed(index, prepared.item.scan_id, {
                statusCode: 503,
                error: "Service Unavailable",
                message: "Unable to load room information",
              });
              continue;
            } else {
              room = mismatchRooms.get(scan.room_id);
              if (!room) {
                pushFailed(index, prepared.item.scan_id, {
                  statusCode: 404,
                  error: "Not Found",
                  message: "Associated room not found",
                });
                continue;
              }
            }

            const scanWithRoom: ScanWithRoom = { ...scan, room };
            if (isDuplicate) {
              duplicate += 1;
              resultsByIndex[index] = {
                index,
                scan_id: scan.id,
                status: "duplicate",
                scan: scanWithRoom,
              };
            } else {
              synced += 1;
              resultsByIndex[index] = {
                index,
                scan_id: scan.id,
                status: "synced",
                scan: scanWithRoom,
              };
            }
          }
        }
      }
    }

    return {
      summary: {
        total: input.scans.length,
        synced,
        duplicate,
        failed,
      },
      results: resultsByIndex as BatchSyncResultItem[],
    };
  }

  return { syncOfflineScans };
}
