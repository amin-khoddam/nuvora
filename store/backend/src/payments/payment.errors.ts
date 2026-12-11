export type PaymentErrorCode =
  | 'PAYMENT_NOT_FOUND'
  | 'CALLBACK_SIGNATURE_INVALID'
  | 'ORDER_NOT_PAYABLE'
  | 'ORDER_EXPIRED'
  | 'ORDER_NOT_CANCELLABLE'
  | 'NOTHING_TO_PAY'
  | 'PAYMENT_IN_PROGRESS'
  | 'GATEWAY_UNAVAILABLE'
  | 'PAYMENT_STATE_CONFLICT'
  | 'TOO_MANY_PENDING_PAYMENTS'
  | 'DECISION_ALREADY_MADE'
  | 'MOCK_DISABLED';

export const PAYMENT_ERROR_STATUS: Record<PaymentErrorCode, number> = {
  PAYMENT_NOT_FOUND: 404,
  CALLBACK_SIGNATURE_INVALID: 400,
  ORDER_NOT_PAYABLE: 409,
  ORDER_EXPIRED: 409,
  ORDER_NOT_CANCELLABLE: 409,
  NOTHING_TO_PAY: 409,
  PAYMENT_IN_PROGRESS: 409,
  GATEWAY_UNAVAILABLE: 502,
  PAYMENT_STATE_CONFLICT: 409,
  TOO_MANY_PENDING_PAYMENTS: 429,
  DECISION_ALREADY_MADE: 409,
  MOCK_DISABLED: 404,
};

/** A payment problem with a stable code. The HTTP layer decides how to present it. */
export class PaymentError extends Error {
  constructor(
    readonly code: PaymentErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'PaymentError';
  }
}