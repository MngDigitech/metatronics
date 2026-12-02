
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class DatabaseExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(DatabaseExceptionFilter.name);

  private isDatabaseConnectionError(exception: unknown): boolean {
    const visited = new Set<unknown>();
    const pending: unknown[] = [exception];

    const connectionErrorCodes = new Set([
      'ECONNREFUSED',
      'ECONNRESET',
      'ETIMEDOUT',
      'EHOSTUNREACH',
      'ENETUNREACH',
      '57P01',
      '57P02',
      '57P03',
      '08000',
      '08001',
      '08003',
      '08004',
      '08006',
      '53300',
      'P1001',
      'P1002',
      'P1008',
      'P1017',
      'P2024',
    ]);

    while (pending.length > 0) {
      const current = pending.pop();

      if (
        current === null ||
        typeof current !== 'object' ||
        visited.has(current)
      ) {
        continue;
      }

      visited.add(current);

      const error = current as Record<string, unknown>;

      if (
        typeof error.code === 'string' &&
        connectionErrorCodes.has(error.code)
      ) {
        return true;
      }

      for (const key of [
        'cause',
        'meta',
        'originalError',
        'driverAdapterError',
      ]) {
        const nested = error[key];

        if (nested && typeof nested === 'object') {
          pending.push(nested);
        }
      }
    }

    return false;
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();

    if (exception instanceof HttpException) {
      response
        .status(exception.getStatus())
        .json(exception.getResponse());

      return;
    }

    if (this.isDatabaseConnectionError(exception)) {
      response.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'Database is unavailable. Please try again later.',
        timestamp: new Date().toISOString(),
        path: request.url,
      });

      return;
    }

    this.logger.error(
      'An unexpected error occurred.',
      exception instanceof Error ? exception.stack : undefined,
    );

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
