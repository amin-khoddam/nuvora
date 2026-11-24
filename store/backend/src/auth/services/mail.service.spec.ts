import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeConfig } from '../../../test/helpers.js';
import { MailService } from './mail.service.js';

function captureLogs() {
  const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

  const text = (spy: typeof log) =>
    spy.mock.calls.map((call) => String(call[0])).join('\n');

  return {
    log,
    error,
    printed: () => text(log),
    printedErrors: () => text(error),
  };
}

describe('MailService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('puts the token in the URL fragment, which browsers never send to servers or in Referer', async () => {
    const logs = captureLogs();
    const mail = new MailService(
      fakeConfig({ APP_URL: 'https://nuvora.example.com' }),
    );

    await mail.sendVerification('a@example.com', 'fa', {
      name: null,
      token: 'TOKEN123',
    });

    await mail.sendPasswordReset('a@example.com', 'en', {
      name: null,
      token: 'RESET456',
    });

    expect(logs.printed()).toContain(
      'https://nuvora.example.com/fa/auth/verify-email#token=TOKEN123',
    );

    expect(logs.printed()).toContain(
      'https://nuvora.example.com/en/auth/reset-password#token=RESET456',
    );

    expect(logs.printed()).not.toMatch(/\?token=|[?&]t=/);
  });

  it('cannot inject extra headers or lines through the display name', async () => {
    const logs = captureLogs();
    const mail = new MailService(fakeConfig());

    await mail.sendAlreadyRegistered('a@example.com', 'en', {
      name: 'Evil\r\nBcc: attacker@example.com',
    });

    const greeting = logs
      .printed()
      .split('\n')
      .find((line) => line.startsWith('Hi'));

    expect(greeting).toBe('Hi Evil Bcc: attacker@example.com,');
  });

  it('never prints email content (tokens) in production, even without SMTP', async () => {
    const logs = captureLogs();
    const mail = new MailService(
      fakeConfig({ NODE_ENV: 'production', SMTP_HOST: null }),
    );

    await expect(
      mail.sendVerification('a@example.com', 'en', {
        name: null,
        token: 'TOKEN123',
      }),
    ).resolves.toBeUndefined();

    expect(logs.printed()).not.toContain('TOKEN123');
    expect(logs.printedErrors()).toContain('SMTP is not configured');
  });
});
