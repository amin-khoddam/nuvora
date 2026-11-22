import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TtlLoader } from './ttl-loader.js';

describe('TtlLoader', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads once and serves the cached value within the ttl', async () => {
    const load = vi.fn().mockResolvedValue('value');
    const loader = new TtlLoader(1000, load);

    expect(await loader.get()).toBe('value');
    expect(await loader.get()).toBe('value');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('reloads after the ttl has passed', async () => {
    const load = vi.fn().mockResolvedValueOnce('first').mockResolvedValueOnce('second');
    const loader = new TtlLoader(1000, load);

    expect(await loader.get()).toBe('first');
    vi.advanceTimersByTime(1001);
    expect(await loader.get()).toBe('second');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('shares one load between concurrent callers', async () => {
    const load = vi.fn().mockResolvedValue('value');
    const loader = new TtlLoader(1000, load);

    await Promise.all([loader.get(), loader.get(), loader.get()]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('reloads after invalidate()', async () => {
    const load = vi.fn().mockResolvedValueOnce('first').mockResolvedValueOnce('second');
    const loader = new TtlLoader(1000, load);

    await loader.get();
    loader.invalidate();
    expect(await loader.get()).toBe('second');
  });

  it('does not cache a failed load', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce('ok');
    const loader = new TtlLoader(1000, load);

    await expect(loader.get()).rejects.toThrow('boom');
    expect(await loader.get()).toBe('ok');
  });
});