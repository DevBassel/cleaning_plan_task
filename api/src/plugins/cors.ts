import cors from '@fastify/cors';
import fp from 'fastify-plugin';
import type { FastifyPluginAsync } from 'fastify';
import { parseCorsOrigins } from '../config/env.js';

export interface CorsPluginOptions {
  corsOrigin: string;
}

const corsPluginImpl: FastifyPluginAsync<CorsPluginOptions> = async (
  app,
  options,
) => {
  const allowedOrigins = parseCorsOrigins(options.corsOrigin);
  const isWildcard = allowedOrigins.includes('*');

  await app.register(cors, {
    origin: isWildcard ? '*' : allowedOrigins,
    credentials: !isWildcard,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86_400,
  });
};

export const corsPlugin = fp(corsPluginImpl, {
  fastify: '5.x',
  name: 'cors-plugin',
});
