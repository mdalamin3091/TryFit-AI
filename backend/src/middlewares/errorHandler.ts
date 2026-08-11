import { Request, Response, NextFunction } from 'express';
import { MulterError } from 'multer';
import { ZodError } from 'zod';
import { Prisma } from '../generated/client';
import handleZodError from '../errors/handleZodError';
import parsePrismaValidationError from '../errors/parsePrismaValidationError';

export interface AppError extends Error {
  statusCode?: number;
}

const isDev = process.env['NODE_ENV'] === 'development';

/**
 * Prisma 7's driver adapter reports a database it cannot reach as a
 * KnownRequestError carrying the raw driver code, NOT as a
 * PrismaClientInitializationError. Without this, a stopped Postgres answers
 * every request with a misleading 500.
 */
const DRIVER_CONNECTION_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EHOSTUNREACH',
  'EPIPE',
]);

const handlePrismaKnownError = (
  err: Prisma.PrismaClientKnownRequestError,
): { status: number; message: string } => {
  if (DRIVER_CONNECTION_CODES.has(err.code)) {
    return { status: 503, message: 'Database unavailable. Try again shortly.' };
  }

  switch (err.code) {
    case 'P2002': {
      const fields = (err.meta?.['target'] as string[])?.join(', ') ?? 'field';
      return { status: 409, message: `A record with this ${fields} already exists.` };
    }
    case 'P2025':
      return { status: 404, message: (err.meta?.['cause'] as string) ?? 'Record not found.' };
    case 'P2003':
      return { status: 400, message: 'Related record not found.' };
    default:
      return { status: 500, message: 'A database error occurred.' };
  }
};

export const errorHandler = (
  err: AppError,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  if (err instanceof MulterError) {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const message =
      err.code === 'LIMIT_FILE_SIZE' ? 'Keep it under 8MB' : `Upload rejected: ${err.code}`;
    res.status(status).json({ success: false, message });
    return;
  }

  if (err.message === 'UNSUPPORTED_MEDIA_TYPE') {
    res.status(415).json({ success: false, message: 'Use a JPG, PNG, or WebP image' });
    return;
  }

  // Zod validation errors
  if (err instanceof ZodError) {
    const { statusCode, message, errorSources } = handleZodError(err);
    res.status(statusCode).json({ success: false, message, errorSources });
    return;
  }

  // Prisma known request errors (constraint violations, not found, etc.)
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const { status, message } = handlePrismaKnownError(err);
    res.status(status).json({
      success: false,
      message,
      ...(isDev && { code: err.code, meta: err.meta }),
    });
    return;
  }

  // Prisma validation errors (invalid query shape, missing required fields)
  if (err instanceof Prisma.PrismaClientValidationError) {
    const detail = parsePrismaValidationError(err.message);
    res.status(400).json({
      success: false,
      message: 'Invalid data provided.',
      ...(isDev && { detail: detail || err.message }),
    });
    return;
  }

  // Prisma initialization errors (bad connection string, unreachable DB)
  if (err instanceof Prisma.PrismaClientInitializationError) {
    res.status(503).json({
      success: false,
      message: 'Database connection failed.',
      ...(isDev && { detail: err.message }),
    });
    return;
  }

  // Generic application errors
  const statusCode = err.statusCode ?? 500;
  const message = err.message || 'Internal Server Error';

  res.status(statusCode).json({
    success: false,
    message,
    ...(isDev && { stack: err.stack }),
  });
};
