import { STATUS_CODES } from 'node:http';
import type { ErrorResponse } from '../types/http.js';

export function getHttpStatusText(statusCode: number): string {
  return STATUS_CODES[statusCode] ?? 'Internal Server Error';
}

export function createErrorResponse(
  statusCode: number,
  message: string,
  error?: string,
): ErrorResponse {
  return {
    statusCode,
    error: error ?? getHttpStatusText(statusCode),
    message,
  };
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly error: string;
  public readonly isOperational: boolean;

  constructor(
    statusCode: number,
    message: string,
    error?: string,
    isOperational = true,
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.error = error ?? getHttpStatusText(statusCode);
    this.isOperational = isOperational;
  }
}

export function formatZodIssues(
  issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>,
): string {
  if (issues.length === 0) {
    return 'Invalid request data';
  }

  return issues
    .map((issue) => {
      const path = issue.path.map(String).join('.');
      return path.length > 0 ? `${path}: ${issue.message}` : issue.message;
    })
    .join('; ');
}
