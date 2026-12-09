import type { Request, Response, NextFunction } from 'express';
import { LlmUnavailableError } from '../modules/llm/errors.js';
import { SERVICE_UNAVAILABLE_MESSAGE } from './constants.js';

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = res.locals.requestId as string | undefined;
  const rid = requestId ?? 'unknown';

  if (err instanceof HttpError) {
    res.status(err.status).json({
      error: { code: err.code, message: err.message },
      request_id: rid,
    });
    return;
  }

  if (err instanceof LlmUnavailableError) {
    res.status(503).json({
      error: { code: 'service_unavailable', message: SERVICE_UNAVAILABLE_MESSAGE },
      request_id: rid,
    });
    return;
  }

  req.log?.error({ err }, 'unhandled error');
  res.status(500).json({
    error: { code: 'internal_error', message: 'An unexpected error occurred.' },
    request_id: rid,
  });
}