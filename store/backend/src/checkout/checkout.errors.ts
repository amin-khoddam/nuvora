import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException } from '@nestjs/common';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter.js';
import { DeliveryError } from '../delivery/delivery.plan.js';
import { InventoryError } from '../inventory/inventory.plan.js';
import { MoneyError } from '../money/money.js';
import { WalletError } from '../wallet/wallet.plan.js';
import { CouponError } from './coupon.js';
import { PricingError } from './order-totals.js';
import { PAYMENT_ERROR_STATUS, PaymentError } from '../payments/payment.errors.js';

export type CheckoutErrorCode =
  | 'CART_EMPTY'
  | 'ITEM_UNAVAILABLE'
  | 'ADDRESS_NOT_FOUND'
  | 'PRICE_CHANGED'
  | 'IDEMPOTENCY_KEY_REUSED'
  | 'ORDER_NOT_FOUND';

const CHECKOUT_STATUS: Record<CheckoutErrorCode, number> = {
  CART_EMPTY: 409,
  ITEM_UNAVAILABLE: 409,
  ADDRESS_NOT_FOUND: 404,
  PRICE_CHANGED: 409,
  IDEMPOTENCY_KEY_REUSED: 409,
  ORDER_NOT_FOUND: 404,
};

export class CheckoutError extends Error {
  constructor(
    readonly code: CheckoutErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'CheckoutError';
  }
}

const DELIVERY_CLIENT_ERRORS = new Set(['DATE_INVALID', 'DATE_OUT_OF_RANGE', 'SLOT_INVALID', 'CAPACITY_INVALID']);

const exception = (status: number, code: string, message: string, details?: unknown) =>
  new HttpException({ code, message, ...(details === undefined ? {} : { details }) }, status);

/**
 * Presents a domain error as an HTTP error with a stable `code`. Returns null for anything that is not a
 * client-facing problem (such as `PricingError`, which means corrupt data), so it stays a logged 500.
 */
export function toHttpException(error: unknown): HttpException | null {
  if (error instanceof CheckoutError) return exception(CHECKOUT_STATUS[error.code], error.code, error.message, error.details);

  if (error instanceof InventoryError) {
    const details = error.variantId === undefined ? undefined : { variantId: error.variantId, ...(error.available === undefined ? {} : { available: error.available }) };
    return exception(error.code === 'INVALID_ITEMS' ? 400 : 409, error.code, error.message, details);
  }
  if (error instanceof DeliveryError) return exception(DELIVERY_CLIENT_ERRORS.has(error.code) ? 400 : 409, error.code, error.message);
  if (error instanceof WalletError) return exception(error.code === 'INVALID_AMOUNT' ? 400 : 409, error.code, error.message);
  if (error instanceof CouponError) return exception(400, error.code, error.message);
  if (error instanceof MoneyError) return exception(error.code === 'RATE_UNAVAILABLE' ? 503 : 400, error.code, error.message);
  if (error instanceof PaymentError) return exception(PAYMENT_ERROR_STATUS[error.code], error.code, error.message);
  return null;
}

/** Turns the domain errors above into the project's unified error body. Everything else passes through unchanged. */
@Catch(CheckoutError, InventoryError, DeliveryError, WalletError, CouponError, MoneyError, PaymentError, PricingError)
export class CheckoutErrorFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost): void {
    new AllExceptionsFilter().catch(toHttpException(error) ?? error, host);
  }
}