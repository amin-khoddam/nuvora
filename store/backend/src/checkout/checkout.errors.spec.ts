import { HttpException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { DeliveryError } from '../delivery/delivery.plan.js';
import { InventoryError } from '../inventory/inventory.plan.js';
import { MoneyError } from '../money/money.js';
import { WalletError } from '../wallet/wallet.plan.js';
import { CheckoutError, toHttpException } from './checkout.errors.js';
import { CouponError } from './coupon.js';
import { PricingError } from './order-totals.js';

const view = (error: unknown) => {
  const mapped = toHttpException(error);
  if (!mapped) throw new Error('Expected the error to be mapped');
  return { status: mapped.getStatus(), body: mapped.getResponse() as Record<string, unknown> };
};

describe('toHttpException', () => {
  it.each([
    [new CheckoutError('CART_EMPTY', 'm'), 409, 'CART_EMPTY'],
    [new CheckoutError('ADDRESS_NOT_FOUND', 'm'), 404, 'ADDRESS_NOT_FOUND'],
    [new CheckoutError('ORDER_NOT_FOUND', 'm'), 404, 'ORDER_NOT_FOUND'],
    [new CheckoutError('PRICE_CHANGED', 'm'), 409, 'PRICE_CHANGED'],
    [new CheckoutError('IDEMPOTENCY_KEY_REUSED', 'm'), 409, 'IDEMPOTENCY_KEY_REUSED'],
    [new InventoryError('INVALID_ITEMS', 'm'), 400, 'INVALID_ITEMS'],
    [new InventoryError('OUT_OF_STOCK', 'm', 'v1', 2), 409, 'OUT_OF_STOCK'],
    [new DeliveryError('DATE_OUT_OF_RANGE', 'm'), 400, 'DATE_OUT_OF_RANGE'],
    [new DeliveryError('SLOT_FULL', 'm'), 409, 'SLOT_FULL'],
    [new WalletError('INSUFFICIENT_FUNDS', 'm'), 409, 'INSUFFICIENT_FUNDS'],
    [new WalletError('INVALID_AMOUNT', 'm'), 400, 'INVALID_AMOUNT'],
    [new CouponError('COUPON_INVALID', 'm'), 400, 'COUPON_INVALID'],
    [new MoneyError('AMOUNT_TOO_LOW', 'm'), 400, 'AMOUNT_TOO_LOW'],
    [new MoneyError('RATE_UNAVAILABLE', 'm'), 503, 'RATE_UNAVAILABLE'],
  ])('maps %o', (error, status, code) => {
    expect(view(error)).toMatchObject({ status, body: { code } });
  });

  it('tells which line ran out and how much is left', () => {
    expect(view(new InventoryError('OUT_OF_STOCK', 'm', 'cvariant', 3)).body.details).toEqual({ variantId: 'cvariant', available: 3 });
  });

  it('is an HttpException', () => {
    expect(toHttpException(new CouponError('COUPON_EXPIRED', 'm'))).toBeInstanceOf(HttpException);
  });

  it('leaves corrupt-data and unknown errors as logged 500s', () => {
    expect(toHttpException(new PricingError('PRICE_INVALID', 'm'))).toBeNull();
    expect(toHttpException(new Error('boom'))).toBeNull();
  });
});