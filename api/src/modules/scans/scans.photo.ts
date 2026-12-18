import { AppError } from '../../utils/errors.js';
import type { ScansRuntime } from './scans.runtime.js';
import type {
  UploadScanPhotoInput,
  UploadScanPhotoResponse,
} from './scans.types.js';
import {
  buildScanPhotoStoragePath,
  logScansDbError,
  parseAttachPhotoRpcResult,
  validatePhotoUpload,
} from './scans.utils.js';

export interface ScanPhotoUploader {
  uploadScanPhoto(
    userId: string,
    scanId: string,
    input: UploadScanPhotoInput,
  ): Promise<UploadScanPhotoResponse>;
}

export function createScanPhotoUploader(
  runtime: ScansRuntime,
): ScanPhotoUploader {
  const { supabase, logger, storageBucket } = runtime;

  async function bestEffortRemoveStorageObject(
    storagePath: string,
    context: Record<string, string>,
  ): Promise<void> {
    try {
      const { error } = await supabase.serviceClient.storage
        .from(storageBucket)
        .remove([storagePath]);
      if (error) {
        logger.warn(
          { ...context, storagePath, bucket: storageBucket },
          'Failed to clean up uploaded proof photo after database failure',
        );
      }
    } catch {
      logger.warn(
        { ...context, storagePath, bucket: storageBucket },
        'Exception while cleaning up uploaded proof photo',
      );
    }
  }

  async function uploadScanPhoto(
    userId: string,
    scanId: string,
    input: UploadScanPhotoInput,
  ): Promise<UploadScanPhotoResponse> {
    // 1. Validate scan existence & strict ownership before touching storage
    const { data: existingScan, error: lookupError } =
      await supabase.serviceClient
        .from('scans')
        .select('id, user_id, photo_url')
        .eq('id', scanId)
        .maybeSingle();

    if (lookupError) {
      logScansDbError(logger, 'uploadScanPhoto.lookupScan', lookupError, {
        userId,
        scanId,
      });
      throw new AppError(
        503,
        'Unable to verify scan ownership',
        'Service Unavailable',
      );
    }

    if (!existingScan) {
      throw new AppError(404, 'Scan not found', 'Not Found');
    }

    if (existingScan.user_id !== userId) {
      throw new AppError(
        403,
        'You are not authorized to upload a photo for this scan',
        'Forbidden',
      );
    }

    // 2. Validate MIME type, magic bytes, and size
    const validated = validatePhotoUpload(input);
    const storagePath = buildScanPhotoStoragePath(
      userId,
      scanId,
      validated.extension,
    );

    // 3. Upload to dedicated Supabase Storage bucket
    const { error: uploadError } = await supabase.serviceClient.storage
      .from(storageBucket)
      .upload(storagePath, input.buffer, {
        contentType: validated.mimeType,
        upsert: false,
      });

    if (uploadError) {
      logger.error(
        {
          operation: 'uploadScanPhoto.storageUpload',
          userId,
          scanId,
          bucket: storageBucket,
          storageError: uploadError.message,
          ...('statusCode' in uploadError && uploadError.statusCode !== undefined
            ? { storageStatusCode: uploadError.statusCode }
            : {}),
        },
        'Supabase Storage upload failed for scan proof photo',
      );
      throw new AppError(
        503,
        'Unable to upload proof photo',
        'Service Unavailable',
      );
    }

    // 4. Atomically persist storage path and append audit_log entry
    const { data: rpcData, error: rpcError } = await supabase.serviceClient.rpc(
      'attach_scan_photo',
      {
        p_scan_id: scanId,
        p_user_id: userId,
        p_photo_url: storagePath,
        p_audit_action: 'scan_photo_uploaded',
      },
    );

    if (rpcError) {
      logScansDbError(logger, 'uploadScanPhoto.attachRpc', rpcError, {
        userId,
        scanId,
      });
      await bestEffortRemoveStorageObject(storagePath, { userId, scanId });
      throw new AppError(
        503,
        'Unable to save proof photo metadata',
        'Service Unavailable',
      );
    }

    const rpcResult = parseAttachPhotoRpcResult(rpcData);

    if (rpcResult.status === 'not_found') {
      await bestEffortRemoveStorageObject(storagePath, { userId, scanId });
      throw new AppError(404, 'Scan not found', 'Not Found');
    }

    if (rpcResult.status === 'forbidden') {
      await bestEffortRemoveStorageObject(storagePath, { userId, scanId });
      throw new AppError(
        403,
        'You are not authorized to upload a photo for this scan',
        'Forbidden',
      );
    }

    return {
      scan: rpcResult.scan,
      storage_path: storagePath,
    };
  }

  return { uploadScanPhoto };
}
