
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import type { AppEnv } from '../../config/env.config.js';
import type { Locale } from '../../shop/shop.constants.js';
import {
  accountDeletedContent,
  alreadyRegisteredContent,
  emailChangeConfirmContent,
  emailChangedContent,
  passwordChangedContent,
  passwordResetContent,
  verifyEmailContent,
  type MailContent,
} from './mail.templates.js';

interface Recipient {
  name: string | null;
}

/**
 * Every public method resolves and never rejects: a mail failure must neither
 * fail the request nor reveal (through an error) whether an address exists.
 *
 * Links carry the token in the URL fragment, which browsers never send to
 * servers, proxies, analytics or in the Referer header.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly from: string;
  private readonly appUrl: string;
  private readonly isProduction: boolean;

  constructor(config: ConfigService<AppEnv, true>) {
    const host = config.get('SMTP_HOST', { infer: true });
    const secure = config.get('SMTP_SECURE', { infer: true });
    const user = config.get('SMTP_USER', { infer: true });
    const password = config.get('SMTP_PASSWORD', { infer: true });

    this.isProduction = config.get('NODE_ENV', { infer: true }) === 'production';
    this.from = config.get('MAIL_FROM', { infer: true });
    this.appUrl = config.get('APP_URL', { infer: true });

    this.transporter = host
      ? createTransport({
        host,
        port: config.get('SMTP_PORT', { infer: true }),
        secure,
        // Never fall back to plaintext in production.
        requireTLS: this.isProduction && !secure,
        auth: user && password ? { user, pass: password } : undefined,
      })
      : null;
  }

  sendVerification(
    to: string,
    locale: Locale,
    { name, token }: Recipient & { token: string },
  ): Promise<void> {
    return this.send(
      to,
      verifyEmailContent(locale, name, this.link(locale, 'auth/verify-email', token)),
    );
  }

  sendPasswordReset(
    to: string,
    locale: Locale,
    { name, token }: Recipient & { token: string },
  ): Promise<void> {
    return this.send(
      to,
      passwordResetContent(locale, name, this.link(locale, 'auth/reset-password', token)),
    );
  }

  sendAlreadyRegistered(to: string, locale: Locale, { name }: Recipient): Promise<void> {
    return this.send(
      to,
      alreadyRegisteredContent(
        locale,
        name,
        this.link(locale, 'auth/login'),
        this.link(locale, 'auth/forgot-password'),
      ),
    );
  }

  sendPasswordChanged(to: string, locale: Locale, { name }: Recipient): Promise<void> {
    return this.send(
      to,
      passwordChangedContent(locale, name, this.link(locale, 'auth/forgot-password')),
    );
  }

  sendEmailChangeConfirmation(
    to: string,
    locale: Locale,
    { name, token }: Recipient & { token: string },
  ): Promise<void> {
    return this.send(
      to,
      emailChangeConfirmContent(
        locale,
        name,
        this.link(locale, 'auth/confirm-email-change', token),
      ),
    );
  }

  /** Sent to the OLD address after the change. */
  sendEmailChanged(to: string, locale: Locale, { name }: Recipient): Promise<void> {
    return this.send(
      to,
      emailChangedContent(locale, name, this.link(locale, 'auth/forgot-password')),
    );
  }

  sendAccountDeleted(to: string, locale: Locale, { name }: Recipient): Promise<void> {
    return this.send(to, accountDeletedContent(locale, name));
  }

  private link(locale: Locale, page: string, token?: string): string {
    return `${this.appUrl}/${locale}/${page}${token ? `#token=${token}` : ''}`;
  }

  private async send(to: string, content: MailContent): Promise<void> {
    try {
      if (this.transporter) {
        await this.transporter.sendMail({
          from: this.from,
          to,
          subject: content.subject,
          text: content.text,
        });
      } else if (!this.isProduction) {
        // Development only: print the email so links can be opened without an SMTP server.
        this.logger.log(
          `\n--- email to ${to} ---\nSubject: ${content.subject}\n\n${content.text}`,
        );
      } else {
        this.logger.error('SMTP is not configured; email was not sent');
      }
    } catch (error) {
      this.logger.error(
        `Email delivery failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}