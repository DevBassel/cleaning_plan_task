import type { FastifyPluginAsync } from 'fastify';
import type { HealthService } from './health.service.js';

export interface HealthRoutesOptions {
  healthService: HealthService;
}

export const healthRoutes: FastifyPluginAsync<HealthRoutesOptions> = async (
  app,
  options,
) => {
  const { healthService } = options;

  app.get('/health', async (_request, reply) => {
    const payload = healthService.getStatus();
    return reply.code(200).send(payload);
  });

  app.get('/health/database', async (_request, reply) => {
    const payload = await healthService.checkDatabase();
    return reply.code(200).send(payload);
  });
};
