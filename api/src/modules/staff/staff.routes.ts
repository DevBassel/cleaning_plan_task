import type { FastifyPluginAsync } from 'fastify';
import { listStaffQuerySchema } from './staff.schemas.js';
import type { StaffService } from './staff.service.js';

export interface StaffRoutesOptions {
  staffService: StaffService;
}

export const staffRoutes: FastifyPluginAsync<StaffRoutesOptions> = async (
  app,
  options,
) => {
  const { staffService } = options;

  app.get(
    '/staff',
    {
      preHandler: [app.authenticate, app.requireRole('admin')],
    },
    async (request, reply) => {
      const query = listStaffQuerySchema.parse(request.query ?? {});
      const payload = await staffService.listStaff(query);
      return reply.code(200).send(payload);
    },
  );
};
