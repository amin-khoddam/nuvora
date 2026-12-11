import { describe, expect, it } from 'vitest';
import { toHttpException } from '../checkout/checkout.errors.js';
import { PAYMENT_ERROR_STATUS, PaymentError, type PaymentErrorCode } from './payment.errors.js';

describe('payment errors', () => {
  it.each(Object.entries(PAYMENT_ERROR_STATUS) as [PaymentErrorCode, number][])('maps %s to %d with its own code', (code, status) => {
    const mapped = toHttpException(new PaymentError(code, 'message'));

    expect(mapped?.getStatus()).toBe(status);
    expect(mapped?.getResponse()).toMatchObject({ code });
  });

  it('answers a bad signature with 400, an unreachable gateway with 502 and a closed-but-paid payment with 409', () => {
    expect(PAYMENT_ERROR_STATUS.CALLBACK_SIGNATURE_INVALID).toBe(400);
    expect(PAYMENT_ERROR_STATUS.GATEWAY_UNAVAILABLE).toBe(502);
    expect(PAYMENT_ERROR_STATUS.PAYMENT_STATE_CONFLICT).toBe(409);
  });
});