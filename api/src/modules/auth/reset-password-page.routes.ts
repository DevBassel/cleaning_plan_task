import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyHelmetRouteOptions } from '@fastify/helmet';
import fastifyStatic from '@fastify/static';
import type { FastifyPluginAsync } from 'fastify';

export interface ResetPasswordPageRoutesOptions {
  assetsDir?: string;
  isDevelopment?: boolean;
}

const DEFAULT_ASSETS_DIR = fileURLToPath(
  new URL('../../../public/reset-password', import.meta.url),
);

const RESET_PASSWORD_PAGE_HELMET: Exclude<
  FastifyHelmetRouteOptions['helmet'],
  false | undefined
> = {
  referrerPolicy: { policy: 'no-referrer' },
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'none'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      formAction: ["'self'"],
      baseUri: ["'none'"],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
    },
  },
};

export const resetPasswordPageRoutes: FastifyPluginAsync<
  ResetPasswordPageRoutesOptions
> = async (app, options) => {
  const assetsDir = options.assetsDir ?? DEFAULT_ASSETS_DIR;
  const isDevelopment = options.isDevelopment ?? false;

  // Apply the reset-password page Helmet/CSP policy only to routes registered
  // inside this encapsulated plugin (including @fastify/static routes).
  app.addHook('onRoute', (routeOptions) => {
    const config = (routeOptions.config ?? Object.create(null)) as Record<
      string,
      unknown
    >;
    if (!('helmet' in config)) {
      config.helmet = RESET_PASSWORD_PAGE_HELMET;
      routeOptions.config = config;
    }
  });

  await app.register(fastifyStatic, {
    root: assetsDir,
    prefix: '/reset-password/',
    index: ['index.html'],
    list: false,
    dotfiles: 'ignore',
    redirect: false,
    cacheControl: false,
    setHeaders(reply, filePath) {
      if (path.extname(filePath).toLowerCase() === '.html') {
        reply.header('Cache-Control', 'no-store');
        reply.header('Pragma', 'no-cache');
        reply.header('X-Robots-Tag', 'noindex, nofollow');
        return;
      }

      reply.header(
        'Cache-Control',
        isDevelopment ? 'no-cache' : 'public, max-age=300',
      );
    },
  });

  // Serve /reset-password directly (no redirect) so email links preserve URL
  // hash tokens across all browsers and mobile in-app webviews.
  app.get('/reset-password', async (_request, reply) => {
    return reply.sendFile('index.html');
  });
};
