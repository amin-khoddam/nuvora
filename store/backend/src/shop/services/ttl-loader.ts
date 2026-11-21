/** Loads a value on demand and keeps it for `ttlMs`. Concurrent callers share one load. */
export class TtlLoader<T> {
  private value: T | undefined;
  private expiresAt = 0;
  private pending: Promise<T> | null = null;

  constructor(
    private readonly ttlMs: number,
    private readonly load: () => Promise<T>,
  ) {}

  get(): Promise<T> {
    if (this.value !== undefined && this.expiresAt > Date.now()) return Promise.resolve(this.value);

    this.pending ??= this.load()
      .then((loaded) => {
        this.value = loaded;
        this.expiresAt = Date.now() + this.ttlMs;
        return loaded;
      })
      .finally(() => {
        this.pending = null;
      });
    return this.pending;
  }

  invalidate(): void {
    this.expiresAt = 0;
  }
}