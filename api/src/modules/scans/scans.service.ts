import { createScanHistoryReader } from './scans.history.js';
import { createScanPhotoUploader } from './scans.photo.js';
import { createScanRecorder } from './scans.recording.js';
import {
  createScansRuntime,
  type ScansServiceDependencies,
} from './scans.runtime.js';
import type {
  AdminScansQuery,
  BatchSyncInput,
  ConfirmScanInput,
  MyScansQuery,
} from './scans.schemas.js';
import { createBatchScanSyncer } from './scans.sync.js';
import type {
  BatchSyncResponse,
  ConfirmScanResponse,
  ListAdminScansResponse,
  ListMyScansResponse,
  UploadScanPhotoInput,
  UploadScanPhotoResponse,
} from './scans.types.js';

export {
  DEFAULT_SCAN_STORAGE_BUCKET,
  SCAN_ROOM_SELECT_COLUMNS,
  SCAN_SELECT_COLUMNS,
  SCAN_STAFF_SELECT_COLUMNS,
} from './scans.constants.js';
export type { ScansServiceDependencies } from './scans.runtime.js';

export interface ScansService {
  confirmScan(
    userId: string,
    input: ConfirmScanInput,
  ): Promise<ConfirmScanResponse>;
  syncOfflineScans(
    userId: string,
    input: BatchSyncInput,
  ): Promise<BatchSyncResponse>;
  uploadScanPhoto(
    userId: string,
    scanId: string,
    input: UploadScanPhotoInput,
  ): Promise<UploadScanPhotoResponse>;
  getMyScans(userId: string, query: MyScansQuery): Promise<ListMyScansResponse>;
  listAllScans(query: AdminScansQuery): Promise<ListAdminScansResponse>;
}

export function createScansService(
  deps: ScansServiceDependencies,
): ScansService {
  const runtime = createScansRuntime(deps);
  const recorder = createScanRecorder(runtime);
  const syncer = createBatchScanSyncer(runtime, recorder);
  const photoUploader = createScanPhotoUploader(runtime);
  const historyReader = createScanHistoryReader(runtime);

  return {
    confirmScan: recorder.confirmScan,
    syncOfflineScans: syncer.syncOfflineScans,
    uploadScanPhoto: photoUploader.uploadScanPhoto,
    getMyScans: historyReader.getMyScans,
    listAllScans: historyReader.listAllScans,
  };
}
