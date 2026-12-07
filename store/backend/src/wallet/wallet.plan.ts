export type WalletErrorCode =
  | 'INVALID_AMOUNT'
  | 'INSUFFICIENT_FUNDS'
  | 'HOLD_NOT_FOUND'
  | 'HOLD_AMOUNT_MISMATCH'
  | 'HOLD_RELEASED'
  | 'ALREADY_CAPTURED';

/** A wallet problem with a stable code. The HTTP layer decides how to present it. */
export class WalletError extends Error {
  constructor(
    readonly code: WalletErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'WalletError';
  }
}

/** USD cents. `balance - held` is what can still be spent. */
export interface WalletState {
  balance: bigint;
  held: bigint;
}

/** What the ledger already says about one order and one wallet. */
export interface OrderLedger {
  /** Amount of the order's hold, or null when there is none. */
  holdCents: bigint | null;
  captured: boolean;
  released: boolean;
  refunded: boolean;
}

export const EMPTY_ORDER_LEDGER: OrderLedger = { holdCents: null, captured: false, released: false, refunded: false };

/** `replay`: the step was already done, nothing to write. `apply`: write `next` and one ledger row of `amount`. */
export type WalletPlan = { kind: 'replay' } | { kind: 'apply'; next: WalletState; amount: bigint };

const REPLAY: WalletPlan = { kind: 'replay' };

function assertPositive(amount: bigint): void {
  if (amount <= 0n) throw new WalletError('INVALID_AMOUNT', 'The amount must be greater than zero');
}

/** Reserves money for an order. Repeating it with the same amount changes nothing. */
export function planHold(state: WalletState, ledger: OrderLedger, amount: bigint): WalletPlan {
  assertPositive(amount);

  if (ledger.holdCents !== null) {
    if (ledger.holdCents !== amount) throw new WalletError('HOLD_AMOUNT_MISMATCH', 'This order already holds a different amount');
    return REPLAY;
  }
  if (state.balance - state.held < amount) throw new WalletError('INSUFFICIENT_FUNDS', 'The wallet balance is not enough');
  return { kind: 'apply', next: { balance: state.balance, held: state.held + amount }, amount };
}

/** Turns the hold into a charge. A released hold can never be captured. */
export function planCapture(state: WalletState, ledger: OrderLedger): WalletPlan {
  if (ledger.holdCents === null) throw new WalletError('HOLD_NOT_FOUND', 'This order has no hold to capture');
  if (ledger.captured) return REPLAY;
  if (ledger.released) throw new WalletError('HOLD_RELEASED', 'The hold was already released');

  const amount = ledger.holdCents;
  return { kind: 'apply', next: { balance: state.balance - amount, held: state.held - amount }, amount };
}

/** Frees the hold. Nothing to release counts as done; a captured hold can never be released. */
export function planRelease(state: WalletState, ledger: OrderLedger): WalletPlan {
  if (ledger.holdCents === null || ledger.released) return REPLAY;
  if (ledger.captured) throw new WalletError('ALREADY_CAPTURED', 'The hold was already captured');

  const amount = ledger.holdCents;
  return { kind: 'apply', next: { balance: state.balance, held: state.held - amount }, amount };
}

/** Gives money back to the wallet, once per order. */
export function planRefund(state: WalletState, ledger: OrderLedger, amount: bigint): WalletPlan {
  assertPositive(amount);
  if (ledger.refunded) return REPLAY;
  return { kind: 'apply', next: { balance: state.balance + amount, held: state.held }, amount };
}

/** Adds a verified top-up, once per payment. */
export function planCredit(state: WalletState, alreadyCredited: boolean, amount: bigint): WalletPlan {
  assertPositive(amount);
  if (alreadyCredited) return REPLAY;
  return { kind: 'apply', next: { balance: state.balance + amount, held: state.held }, amount };
}