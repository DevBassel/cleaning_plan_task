import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { AuditService } from './audit.service.js';

const emptyQuerySchema = z.object({}).strict();

export interface AuditRoutesOptions {
  auditService: AuditService;
}

export const auditRoutes: FastifyPluginAsync<AuditRoutesOptions> = async (
  app,
  options,
) => {
  const { auditService } = options;

  app.get(
    '/audit/verify',
    {
      preHandler: [app.authenticate, app.requireRole('admin')],
    },
    async (request, reply) => {
      emptyQuerySchema.parse(request.query ?? {});
      const payload = await auditService.verifyAuditLog();
      return reply.code(200).send(payload);
    },
  );
};
