import { describe, expect, it } from 'vitest';
import { lockDurationMs } from './login-lock.js';

describe('lockDurationMs', () => {
  it.each([
    [0, 0],
    [4, 0],
    [5, 30_000],
    [6, 60_000],
    [7, 120_000],
    [9, 480_000],
    [10, 900_000],
    [50, 900_000],
    [10_000, 900_000],
  ])('after %d failures locks for %d ms', (failures, expected) => {
    expect(lockDurationMs(failures)).toBe(expected);
  });

  it('never exceeds 15 minutes, so a lock can never be permanent', () => {
    for (let failures = 0; failures < 200; failures += 1) {
      expect(lockDurationMs(failures)).toBeLessThanOrEqual(900_000);
    }
  });
});