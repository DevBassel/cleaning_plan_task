import type {
  DatabaseHealthResponse,
  HealthStatusResponse,
  NodeEnvironment,
} from '../../types/http.js';
import { AppError } from '../../utils/errors.js';

export interface HealthServiceDependencies {
  environment: NodeEnvironment;
  checkDatabaseConnection: () => Promise<boolean>;
}

export interface HealthService {
  getStatus(): HealthStatusResponse;
  checkDatabase(): Promise<DatabaseHealthResponse>;
}

export function createHealthService(
  dependencies: HealthServiceDependencies,
): HealthService {
  const { environment, checkDatabaseConnection } = dependencies;

  return {
    getStatus(): HealthStatusResponse {
      return {
        status: 'ok',
        timestamp: new Date().toISOString(),
        environment,
      };
    },

    async checkDatabase(): Promise<DatabaseHealthResponse> {
      let isHealthy: boolean;
      try {
        isHealthy = await checkDatabaseConnection();
      } catch {
        isHealthy = false;
      }

      if (!isHealthy) {
        throw new AppError(
          503,
          'Database connectivity check failed',
          'Service Unavailable',
          true,
        );
      }

      return {
        status: 'ok',
        database: 'connected',
        timestamp: new Date().toISOString(),
        environment,
      };
    },
  };
}
