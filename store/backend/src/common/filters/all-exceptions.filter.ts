import {
    type ArgumentsHost,
    Catch,
    type ExceptionFilter,
    HttpException,
    HttpStatus,
    Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Prisma } from '../../generated/prisma/client.js';

/** The single error shape every endpoint returns. Compatible with the frontend's `data.message` lookup. */
export interface ErrorResponseBody {
    statusCode: number;
    code: string;
    message: string;
    details?: unknown;
    path: string;
    timestamp: string;
}

interface NormalizedError {
    status: number;
    code?: string;
    message: string;
    details?: unknown;
}

function fromHttpException(exception: HttpException): NormalizedError {
    const status = exception.getStatus();
    const response = exception.getResponse();
    if (typeof response === 'string') return { status, message: response };

    const body: Record<string, unknown> = { ...response };
    const rawMessage = body.message;
    const message = Array.isArray(rawMessage)
        ? rawMessage.join('; ')
        : typeof rawMessage === 'string'
            ? rawMessage
            : exception.message;

    return {
        status,
        message,
        code: typeof body.code === 'string' ? body.code : undefined,
        details: body.details,
    };
}

function fromPrismaError(exception: Prisma.PrismaClientKnownRequestError): NormalizedError {
    switch (exception.code) {
        case 'P2025':
            return { status: HttpStatus.NOT_FOUND, message: 'Resource not found' };
        case 'P2002':
            return { status: HttpStatus.CONFLICT, message: 'Resource already exists' };
        default:
            return { status: HttpStatus.INTERNAL_SERVER_ERROR, message: 'Internal server error' };
    }
}

/**
 * Turns every exception into `ErrorResponseBody`. Internal details (stack traces,
 * SQL, driver messages) are logged on the server and never sent to the client.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
    private readonly logger = new Logger(AllExceptionsFilter.name);

    catch(exception: unknown, host: ArgumentsHost): void {
        const http = host.switchToHttp();
        const request = http.getRequest<Request>();
        const response = http.getResponse<Response>();

        const error = this.normalize(exception);
        if (error.status >= 500) {
            this.logger.error(
                `${request.method} ${request.originalUrl} -> ${error.status}`,
                exception instanceof Error ? exception.stack : String(exception),
            );
        }

        const body: ErrorResponseBody = {
            statusCode: error.status,
            code: error.code ?? HttpStatus[error.status] ?? 'ERROR',
            message: error.message,
            ...(error.details !== undefined ? { details: error.details } : {}),
            path: request.originalUrl,
            timestamp: new Date().toISOString(),
        };

        response.status(error.status).json(body);
    }

    private normalize(exception: unknown): NormalizedError {
        if (exception instanceof HttpException) return fromHttpException(exception);
        if (exception instanceof Prisma.PrismaClientKnownRequestError) return fromPrismaError(exception);
        return { status: HttpStatus.INTERNAL_SERVER_ERROR, message: 'Internal server error' };
    }
}