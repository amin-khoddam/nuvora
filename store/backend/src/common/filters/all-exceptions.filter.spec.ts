import { BadRequestException, HttpException, Logger, NotFoundException, type ArgumentsHost } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../generated/prisma/client.js';
import { AllExceptionsFilter, type ErrorResponseBody } from './all-exceptions.filter.js';

function run(exception: unknown): { status: number; body: ErrorResponseBody } {
  const json = vi.fn<(body: ErrorResponseBody) => void>();
  const status = vi.fn((_code: number) => ({ json }));
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ method: 'GET', originalUrl: '/api/shop/x?y=1' }),
      getResponse: () => ({ status }),
    }),
  } as unknown as ArgumentsHost;

  new AllExceptionsFilter().catch(exception, host);

  const body = json.mock.calls[0]?.[0];
  const code = status.mock.calls[0]?.[0];
  if (!body || code === undefined) throw new Error('The filter did not respond');
  return { status: code, body };
}

describe('AllExceptionsFilter', () => {
  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps the code of an HttpException payload', () => {
    const { status, body } = run(new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found' }));

    expect(status).toBe(404);
    expect(body).toMatchObject({
      statusCode: 404,
      code: 'PRODUCT_NOT_FOUND',
      message: 'Product not found',
      path: '/api/shop/x?y=1',
    });
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
  });

  it('derives a code from the status when none is given', () => {
    expect(run(new HttpException('Teapot', 418)).body.code).not.toBe('');
    expect(run(new NotFoundException()).body.code).toBe('NOT_FOUND');
  });

  it('joins array messages and forwards details', () => {
    const joined = run(new BadRequestException(['a is wrong', 'b is wrong']));
    expect(joined.body).toMatchObject({ statusCode: 400, code: 'BAD_REQUEST', message: 'a is wrong; b is wrong' });

    const detailed = run(
      new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Validation failed', details: [{ field: 'q' }] }),
    );
    expect(detailed.body.details).toEqual([{ field: 'q' }]);
  });

  it('maps Prisma errors without leaking driver details', () => {
    const known = (code: string) => new Prisma.PrismaClientKnownRequestError('SELECT secret FROM users', { code, clientVersion: 'test' });

    expect(run(known('P2025')).status).toBe(404);
    expect(run(known('P2002')).status).toBe(409);

    const other = run(known('P2024'));
    expect(other.status).toBe(500);
    expect(JSON.stringify(other.body)).not.toContain('secret');
  });

  it('hides unexpected errors and logs them server-side', () => {
    const { status, body } = run(new Error('connection string postgres://secret'));

    expect(status).toBe(500);
    expect(body.message).toBe('Internal server error');
    expect(JSON.stringify(body)).not.toContain('secret');
    expect(Logger.prototype.error).toHaveBeenCalled();
  });

  it('does not log client errors as server errors', () => {
    run(new NotFoundException());
    expect(Logger.prototype.error).not.toHaveBeenCalled();
  });
});