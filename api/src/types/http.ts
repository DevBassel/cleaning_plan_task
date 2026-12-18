export type NodeEnvironment = 'development' | 'test' | 'production';

export interface ErrorResponse {
  statusCode: number;
  error: string;
  message: string;
}

export interface HealthStatusResponse {
  status: 'ok';
  timestamp: string;
  environment: NodeEnvironment;
}

export interface DatabaseHealthResponse {
  status: 'ok';
  database: 'connected';
  timestamp: string;
  environment: NodeEnvironment;
}
