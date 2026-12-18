import type { FastifyPluginAsync } from 'fastify';
import { AppError } from '../../utils/errors.js';
import {
  adminScansQuerySchema,
  batchSyncRequestSchema,
  confirmScanRequestSchema,
  MAX_PHOTO_SIZE_BYTES,
  myScansQuerySchema,
  scanIdParamsSchema,
} from './scans.schemas.js';
import type { ScansService } from './scans.service.js';
import {
  ALLOWED_PHOTO_MIME_TYPES,
  type UploadScanPhotoInput,
} from './scans.types.js';

const MULTIPART_OVERHEAD_BYTES = 256 * 1024;
const PHOTO_BODY_LIMIT = MAX_PHOTO_SIZE_BYTES + MULTIPART_OVERHEAD_BYTES;

async function extractPhotoFromRequest(
  contentType: string | undefined,
  rawBody: unknown,
): Promise<UploadScanPhotoInput> {
  if (!contentType) {
    throw new AppError(
      400,
      'Content-Type header is required for photo upload',
      'Bad Request',
    );
  }

  if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
    throw new AppError(400, 'Photo file is required', 'Bad Request');
  }

  const normalizedType = contentType.split(';')[0]?.trim().toLowerCase() ?? '';

  if (normalizedType === 'multipart/form-data') {
    let formData: FormData;
    try {
      const response = new Response(new Uint8Array(rawBody), {
        headers: { 'content-type': contentType },
      });
      formData = await response.formData();
    } catch {
      throw new AppError(
        400,
        'Invalid multipart/form-data payload',
        'Bad Request',
      );
    }

    const entry = formData.get('photo') ?? formData.get('file');
    if (!entry || typeof entry === 'string') {
      throw new AppError(
        400,
        'Multipart upload must include an image file in the "photo" or "file" field',
        'Bad Request',
      );
    }

    const arrayBuffer = await entry.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuffer),
      mimeType: entry.type || 'application/octet-stream',
      originalFilename: 'name' in entry && typeof entry.name === 'string'
        ? entry.name
        : undefined,
    };
  }

  return {
    buffer: rawBody,
    mimeType: normalizedType,
  };
}

export interface ScansRoutesOptions {
  scansService: ScansService;
}

export const scansRoutes: FastifyPluginAsync<ScansRoutesOptions> = async (
  app,
  options,
) => {
  const { scansService } = options;

  // Scoped parsers for multipart/form-data and direct binary image uploads
  app.addContentTypeParser(
    'multipart/form-data',
    { parseAs: 'buffer', bodyLimit: PHOTO_BODY_LIMIT },
    (_request, payload, done) => {
      done(null, payload);
    },
  );

  for (const imageMime of [
    ...ALLOWED_PHOTO_MIME_TYPES,
    'image/jpg',
    'application/octet-stream',
  ]) {
    app.addContentTypeParser(
      imageMime,
      { parseAs: 'buffer', bodyLimit: PHOTO_BODY_LIMIT },
      (_request, payload, done) => {
        done(null, payload);
      },
    );
  }

  app.post(
    '/scans',
    {
      preHandler: [app.authenticate, app.requireRole('staff')],
    },
    async (request, reply) => {
      if (!request.user) {
        throw new AppError(401, 'Authentication required', 'Unauthorized');
      }

      const input = confirmScanRequestSchema.parse(request.body ?? {});
      const payload = await scansService.confirmScan(request.user.id, input);
      return reply.code(payload.duplicate ? 200 : 201).send(payload);
    },
  );

  app.post(
    '/scans/sync',
    {
      preHandler: [app.authenticate, app.requireRole('staff')],
    },
    async (request, reply) => {
      if (!request.user) {
        throw new AppError(401, 'Authentication required', 'Unauthorized');
      }

      const input = batchSyncRequestSchema.parse(request.body ?? {});
      const payload = await scansService.syncOfflineScans(
        request.user.id,
        input,
      );
      return reply.code(200).send(payload);
    },
  );

  app.post(
    '/scans/:id/photo',
    {
      preHandler: [app.authenticate, app.requireRole('staff')],
      bodyLimit: PHOTO_BODY_LIMIT,
    },
    async (request, reply) => {
      if (!request.user) {
        throw new AppError(401, 'Authentication required', 'Unauthorized');
      }

      const { id } = scanIdParamsSchema.parse(request.params ?? {});
      const photoInput = await extractPhotoFromRequest(
        request.headers['content-type'],
        request.body,
      );
      const payload = await scansService.uploadScanPhoto(
        request.user.id,
        id,
        photoInput,
      );
      return reply.code(200).send(payload);
    },
  );

  app.get(
    '/scans',
    {
      preHandler: [app.authenticate, app.requireRole('admin')],
    },
    async (request, reply) => {
      const query = adminScansQuerySchema.parse(request.query ?? {});
      const payload = await scansService.listAllScans(query);
      return reply.code(200).send(payload);
    },
  );

  app.get(
    '/scans/my',
    {
      preHandler: [app.authenticate, app.requireRole('staff')],
    },
    async (request, reply) => {
      if (!request.user) {
        throw new AppError(401, 'Authentication required', 'Unauthorized');
      }

      const query = myScansQuerySchema.parse(request.query ?? {});
      const payload = await scansService.getMyScans(request.user.id, query);
      return reply.code(200).send(payload);
    },
  );
};
