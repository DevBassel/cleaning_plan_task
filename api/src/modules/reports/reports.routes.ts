import type { FastifyPluginAsync } from 'fastify';
import {
  overdueReportQuerySchema,
  proofExportQuerySchema,
} from './reports.schemas.js';
import type { ReportsService } from './reports.service.js';

export interface ReportsRoutesOptions {
  reportsService: ReportsService;
}

export const reportsRoutes: FastifyPluginAsync<ReportsRoutesOptions> = async (
  app,
  options,
) => {
  const { reportsService } = options;

  app.get(
    '/reports/overdue',
    {
      preHandler: [app.authenticate, app.requireRole('admin')],
    },
    async (request, reply) => {
      const query = overdueReportQuerySchema.parse(request.query ?? {});
      const payload = await reportsService.getOverdueReport(query);
      return reply.code(200).send(payload);
    },
  );

  app.get(
    '/reports/proof',
    {
      preHandler: [app.authenticate, app.requireRole('admin')],
    },
    async (request, reply) => {
      const query = proofExportQuerySchema.parse(request.query ?? {});
      const exported = await reportsService.exportProofReport(query);
      return reply
        .code(200)
        .header('Content-Type', exported.contentType)
        .header(
          'Content-Disposition',
          `attachment; filename="${exported.filename}"`,
        )
        .header('Cache-Control', 'no-store')
        .send(exported.buffer);
    },
  );
};
