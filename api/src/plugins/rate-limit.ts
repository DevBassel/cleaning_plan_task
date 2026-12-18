import rateLimit from '@fastify/rate-limit';
import fp from 'fastify-plugin';
import type { FastifyPluginAsync } from 'fastify';
import { createErrorResponse } from '../utils/errors.js';

export interface RateLimitPluginConfig {
  max?: number;
  timeWindow?: string | number;
}

const DEFAULT_RATE_LIMIT_MAX = 100;
const DEFAULT_RATE_LIMIT_WINDOW = '1 minute';

const rateLimitPluginImpl: FastifyPluginAsync<RateLimitPluginConfig> = async (
  app,
  options,
) => {
  await app.register(rateLimit, {
    global: true,
    max: options.max ?? DEFAULT_RATE_LIMIT_MAX,
    timeWindow: options.timeWindow ?? DEFAULT_RATE_LIMIT_WINDOW,
    errorResponseBuilder: (_request, context) =>
      createErrorResponse(
        context.statusCode,
        `Rate limit exceeded. Retry after ${context.after}.`,
        'Too Many Requests',
      ),
  });
};

export const rateLimitPlugin = fp(rateLimitPluginImpl, {
  fastify: '5.x',
  name: 'rate-limit-plugin',
});
