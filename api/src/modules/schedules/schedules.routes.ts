import type { FastifyPluginAsync } from 'fastify';
import {
  createScheduleRequestSchema,
  listRoomSchedulesQuerySchema,
  roomScheduleParamsSchema,
  scheduleIdParamsSchema,
  updateScheduleRequestSchema,
} from './schedules.schemas.js';
import type { SchedulesService } from './schedules.service.js';

export interface SchedulesRoutesOptions {
  schedulesService: SchedulesService;
}

export const schedulesRoutes: FastifyPluginAsync<SchedulesRoutesOptions> = async (
  app,
  options,
) => {
  const { schedulesService } = options;

  app.get(
    '/rooms/:id/schedules',
    {
      preHandler: [app.authenticate, app.requireRole('admin')],
    },
    async (request, reply) => {
      const { id } = roomScheduleParamsSchema.parse(request.params ?? {});
      const query = listRoomSchedulesQuerySchema.parse(request.query ?? {});
      const payload = await schedulesService.listRoomSchedules(id, query);
      return reply.code(200).send(payload);
    },
  );

  app.post(
    '/rooms/:id/schedules',
    {
      preHandler: [app.authenticate, app.requireRole('admin')],
    },
    async (request, reply) => {
      const { id } = roomScheduleParamsSchema.parse(request.params ?? {});
      const input = createScheduleRequestSchema.parse(request.body ?? {});
      const payload = await schedulesService.createSchedule(id, input);
      return reply.code(201).send(payload);
    },
  );

  app.patch(
    '/schedules/:id',
    {
      preHandler: [app.authenticate, app.requireRole('admin')],
    },
    async (request, reply) => {
      const { id } = scheduleIdParamsSchema.parse(request.params ?? {});
      const input = updateScheduleRequestSchema.parse(request.body ?? {});
      const payload = await schedulesService.updateSchedule(id, input);
      return reply.code(200).send(payload);
    },
  );

  app.delete(
    '/schedules/:id',
    {
      preHandler: [app.authenticate, app.requireRole('admin')],
    },
    async (request, reply) => {
      const { id } = scheduleIdParamsSchema.parse(request.params ?? {});
      await schedulesService.deleteSchedule(id);
      return reply.code(204).send();
    },
  );
};
