import type { FastifyPluginAsync } from 'fastify';
import { AppError } from '../../utils/errors.js';
import {
  createRoomRequestSchema,
  listRoomsQuerySchema,
  myRoomsQuerySchema,
  roomIdParamsSchema,
  updateRoomRequestSchema,
} from './rooms.schemas.js';
import type { RoomsService } from './rooms.service.js';

export interface RoomsRoutesOptions {
  roomsService: RoomsService;
}

export const roomsRoutes: FastifyPluginAsync<RoomsRoutesOptions> = async (
  app,
  options,
) => {
  const { roomsService } = options;

  app.get(
    '/rooms/my',
    {
      preHandler: [app.authenticate, app.requireRole('staff')],
    },
    async (request, reply) => {
      if (!request.user) {
        throw new AppError(401, 'Authentication required', 'Unauthorized');
      }

      const query = myRoomsQuerySchema.parse(request.query ?? {});
      const payload = await roomsService.getMyRooms(request.user.id, query);
      return reply.code(200).send(payload);
    },
  );

  app.get(
    '/rooms',
    {
      preHandler: [app.authenticate, app.requireRole('admin')],
    },
    async (request, reply) => {
      const query = listRoomsQuerySchema.parse(request.query ?? {});
      const payload = await roomsService.listRooms(query);
      return reply.code(200).send(payload);
    },
  );

  app.post(
    '/rooms',
    {
      preHandler: [app.authenticate, app.requireRole('admin')],
    },
    async (request, reply) => {
      const input = createRoomRequestSchema.parse(request.body ?? {});
      const payload = await roomsService.createRoom(input);
      return reply.code(201).send(payload);
    },
  );

  app.patch(
    '/rooms/:id',
    {
      preHandler: [app.authenticate, app.requireRole('admin')],
    },
    async (request, reply) => {
      const { id } = roomIdParamsSchema.parse(request.params ?? {});
      const input = updateRoomRequestSchema.parse(request.body ?? {});
      const payload = await roomsService.updateRoom(id, input);
      return reply.code(200).send(payload);
    },
  );
};
