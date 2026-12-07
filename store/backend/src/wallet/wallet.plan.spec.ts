import { describe, expect, it } from 'vitest';
import {
  EMPTY_ORDER_LEDGER,
  planCapture,
  planCredit,
  planHold,
  planRefund,
  planRelease,
  WalletError,
  type OrderLedger,
  type WalletErrorCode,
} from './wallet.plan.js';

const state = (balance: bigint, held = 0n) => ({ balance, held });
const ledger = (overrides: Partial<OrderLedger> = {}): OrderLedger => ({ ...EMPTY_ORDER_LEDGER, ...overrides });

function codeOf(action: () => unknown): WalletErrorCode {
  try {
    action();
  } catch (error) {
    if (error instanceof WalletError) return error.code;
    throw error;
  }
  throw new Error('Expected a WalletError');
}

describe('planHold', () => {
  it('reserves part of the available balance', () => {
    expect(planHold(state(1000n), ledger(), 300n)).toEqual({ kind: 'apply', next: state(1000n, 300n), amount: 300n });
  });

  it('can reserve exactly what is available, counting other holds', () => {
    expect(planHold(state(1000n, 700n), ledger(), 300n)).toMatchObject({ kind: 'apply', next: state(1000n, 1000n) });
    expect(codeOf(() => planHold(state(1000n, 700n), ledger(), 301n))).toBe('INSUFFICIENT_FUNDS');
  });

  it('is a replay for the same amount and a mismatch for another', () => {
    expect(planHold(state(1000n, 300n), ledger({ holdCents: 300n }), 300n)).toEqual({ kind: 'replay' });
    expect(codeOf(() => planHold(state(1000n, 300n), ledger({ holdCents: 300n }), 400n))).toBe('HOLD_AMOUNT_MISMATCH');
  });

  it('rejects zero and negative amounts', () => {
    expect(codeOf(() => planHold(state(1000n), ledger(), 0n))).toBe('INVALID_AMOUNT');
    expect(codeOf(() => planHold(state(1000n), ledger(), -5n))).toBe('INVALID_AMOUNT');
  });
});

describe('planCapture', () => {
  it('moves the held amount out of the balance', () => {
    expect(planCapture(state(1000n, 300n), ledger({ holdCents: 300n }))).toEqual({
      kind: 'apply',
      next: state(700n, 0n),
      amount: 300n,
    });
  });

  it('needs a hold, is a replay once captured and refuses a released hold', () => {
    expect(codeOf(() => planCapture(state(1000n), ledger()))).toBe('HOLD_NOT_FOUND');
    expect(planCapture(state(700n), ledger({ holdCents: 300n, captured: true }))).toEqual({ kind: 'replay' });
    expect(codeOf(() => planCapture(state(1000n), ledger({ holdCents: 300n, released: true })))).toBe('HOLD_RELEASED');
  });
});

describe('planRelease', () => {
  it('frees only the held amount', () => {
    expect(planRelease(state(1000n, 500n), ledger({ holdCents: 300n }))).toEqual({
      kind: 'apply',
      next: state(1000n, 200n),
      amount: 300n,
    });
  });

  it('is a replay when there is nothing to release or it was released already', () => {
    expect(planRelease(state(1000n), ledger())).toEqual({ kind: 'replay' });
    expect(planRelease(state(1000n), ledger({ holdCents: 300n, released: true }))).toEqual({ kind: 'replay' });
  });

  it('refuses to release a captured hold', () => {
    expect(codeOf(() => planRelease(state(700n), ledger({ holdCents: 300n, captured: true })))).toBe('ALREADY_CAPTURED');
  });
});

describe('planRefund / planCredit', () => {
  it('adds to the balance once', () => {
    expect(planRefund(state(100n, 20n), ledger(), 50n)).toEqual({ kind: 'apply', next: state(150n, 20n), amount: 50n });
    expect(planRefund(state(150n), ledger({ refunded: true }), 50n)).toEqual({ kind: 'replay' });
    expect(planCredit(state(100n), false, 2500n)).toEqual({ kind: 'apply', next: state(2600n, 0n), amount: 2500n });
    expect(planCredit(state(2600n), true, 2500n)).toEqual({ kind: 'replay' });
  });

  it('rejects non-positive amounts', () => {
    expect(codeOf(() => planRefund(state(0n), ledger(), 0n))).toBe('INVALID_AMOUNT');
    expect(codeOf(() => planCredit(state(0n), false, -1n))).toBe('INVALID_AMOUNT');
  });
});

describe('a full order lifecycle never breaks the invariants', () => {
  it('hold → capture leaves balance reduced and nothing held', () => {
    let current = state(1000n);
    const held = planHold(current, ledger(), 400n);
    if (held.kind !== 'apply') throw new Error('expected apply');
    current = held.next;

    const captured = planCapture(current, ledger({ holdCents: 400n }));
    if (captured.kind !== 'apply') throw new Error('expected apply');

    expect(captured.next).toEqual(state(600n, 0n));
    expect(captured.next.balance >= captured.next.held && captured.next.held >= 0n).toBe(true);
  });
});