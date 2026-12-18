import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadDotenv } from 'dotenv';
import type { FastifyInstance } from 'fastify';
import { buildApp, type BuildAppOptions } from './app.js';
import { loadEnv, type Env } from './config/env.js';

export { buildApp } from './app.js';

export interface StartServerOptions extends BuildAppOptions {
  registerSignalHandlers?: boolean;
}

let activeServer: FastifyInstance | null = null;
let pendingStart: Promise<FastifyInstance> | null = null;

function resolveCanonicalPath(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  try {
    return fs.realpathSync(resolved);
  } catch {
    return resolved;
  }
}

function isDirectExecution(): boolean {
  const entryArg = process.argv[1];
  if (!entryArg) {
    return false;
  }

  const entryPath = resolveCanonicalPath(entryArg);
  const currentPath = resolveCanonicalPath(fileURLToPath(import.meta.url));

  if (process.platform === 'win32') {
    return entryPath.toLowerCase() === currentPath.toLowerCase();
  }

  return entryPath === currentPath;
}

function attachGracefulShutdown(app: FastifyInstance): void {
  let isShuttingDown = false;

  const shutdown = (signal: NodeJS.Signals): void => {
    if (isShuttingDown) {
      return;
    }
    isShuttingDown = true;

    app.log.info({ signal }, 'Received shutdown signal; closing server gracefully');

    void app
      .close()
      .then(() => {
        app.log.info('Server closed cleanly');
        process.exitCode = 0;
      })
      .catch((error: unknown) => {
        app.log.error({ err: error }, 'Error during graceful shutdown');
        process.exitCode = 1;
      });
  };

  const handleSigint = (): void => shutdown('SIGINT');
  const handleSigterm = (): void => shutdown('SIGTERM');

  process.once('SIGINT', handleSigint);
  process.once('SIGTERM', handleSigterm);

  app.addHook('onClose', async () => {
    process.off('SIGINT', handleSigint);
    process.off('SIGTERM', handleSigterm);
    if (activeServer === app) {
      activeServer = null;
    }
  });
}

export async function startServer(
  options: StartServerOptions = {},
): Promise<FastifyInstance> {
  if (activeServer) {
    return activeServer;
  }

  if (pendingStart) {
    return pendingStart;
  }

  const startPromise = (async (): Promise<FastifyInstance> => {
    const env: Env = options.env ?? loadEnv();
    const app = await buildApp({
      ...options,
      env,
    });

    if (options.registerSignalHandlers !== false) {
      attachGracefulShutdown(app);
    } else {
      app.addHook('onClose', async () => {
        if (activeServer === app) {
          activeServer = null;
        }
      });
    }

    try {
      await app.listen({
        host: env.HOST,
        port: env.PORT,
      });
      activeServer = app;
      return app;
    } catch (error) {
      await app.close().catch(() => undefined);
      throw error;
    }
  })();

  pendingStart = startPromise;

  try {
    return await startPromise;
  } finally {
    pendingStart = null;
  }
}

if (isDirectExecution()) {
  loadDotenv({ quiet: true });

  void startServer().catch((error: unknown) => {
    const message =
      error instanceof Error ? error.message : 'Unknown server startup error';
    process.stderr.write(`Failed to start server: ${message}\n`);
    process.exit(1);
  });
}
