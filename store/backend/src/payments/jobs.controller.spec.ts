import { UnauthorizedException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CheckoutJobsService } from './checkout-jobs.service.js';
import { JobsController } from './jobs.controller.js';

const RESULT = { skipped: false, orders: { expired: 1, skipped: 0, failed: 0 }, payments: { checked: 0 } };
const make = () => {
  const run = vi.fn().mockResolvedValue(RESULT);
  return { controller: new JobsController({ run } as unknown as CheckoutJobsService), run };
};

afterEach(() => vi.unstubAllEnvs());

describe('JobsController', () => {
  it('runs the jobs for the right secret and returns only counts', async () => {
    vi.stubEnv('CRON_SECRET', 'a-secret-that-is-long-enough-1234567890');
    const { controller, run } = make();

    expect(await controller.run('Bearer a-secret-that-is-long-enough-1234567890')).toEqual({ data: RESULT });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it.each([undefined, '', 'Bearer wrong', 'a-secret-that-is-long-enough-1234567890', 'Bearer a-secret-that-is-long-enough-123456789', 'Basic abc'])(
    'refuses %j without running anything',
    async (header) => {
      vi.stubEnv('CRON_SECRET', 'a-secret-that-is-long-enough-1234567890');
      const { controller, run } = make();

      await expect(controller.run(header)).rejects.toBeInstanceOf(UnauthorizedException);
      expect(run).not.toHaveBeenCalled();
    },
  );

  it('refuses everyone when no secret is configured, even with an empty bearer', async () => {
    vi.stubEnv('CRON_SECRET', '');
    const { controller, run } = make();

    await expect(controller.run('Bearer ')).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(controller.run(undefined)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(run).not.toHaveBeenCalled();
  });
});