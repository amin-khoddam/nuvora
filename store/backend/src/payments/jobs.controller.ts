import { timingSafeEqual } from 'node:crypto';
import { Controller, Get, Headers, HttpCode, UnauthorizedException } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../auth/decorators.js';
import { CheckoutJobsService } from './checkout-jobs.service.js';

const sameSecret = (given: string, expected: string): boolean => {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

/**
 * An HTTP way to run the checkout jobs, for hosts where no process stays alive between requests (serverless).
 * Something outside (cron-job.org, a cron on a server) calls it on a schedule. It works on any host: where the jobs
 * run by themselves (`CHECKOUT_JOBS_ENABLED=true`, as on a VPS) it is simply never called. The jobs are conditional
 * and idempotent, so extra or overlapping calls are harmless. Without `CRON_SECRET` it answers 401 to everyone.
 */
@ApiExcludeController()
@Controller('internal/jobs')
export class JobsController {
  constructor(private readonly jobs: CheckoutJobsService) {}

  @Public()
  @Get('checkout')
  @HttpCode(200)
  async run(@Headers('authorization') authorization?: string) {
    const secret = process.env.CRON_SECRET;
    if (!secret || !authorization || !sameSecret(authorization, `Bearer ${secret}`)) throw new UnauthorizedException();
    return { data: await this.jobs.run() };
  }
}