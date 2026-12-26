import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { isTransientFailure, retryWhile } from "./retry";

const apiError = (status: number, code: string | null = null) => new ApiError("m", status >= 500 ? "server" : "client", status, {}, code);

describe("isTransientFailure", () => {
  it("is true when the server gave no answer or could not cope", () => {
    expect(isTransientFailure(new ApiError("m", "network"))).toBe(true);
    expect(isTransientFailure(new ApiError("m", "timeout"))).toBe(true);
    for (const status of [500, 502, 503, 504]) expect(isTransientFailure(apiError(status))).toBe(true);
  });

  it("is false for answers that mean something and for cancellations", () => {
    expect(isTransientFailure(apiError(409, "PRICE_CHANGED"))).toBe(false);
    expect(isTransientFailure(apiError(400, "VALIDATION_ERROR"))).toBe(false);
    expect(isTransientFailure(apiError(401, "UNAUTHENTICATED"))).toBe(false);
    expect(isTransientFailure(apiError(429, "TOO_MANY_REQUESTS"))).toBe(false);
    expect(isTransientFailure(new ApiError("m", "cancelled"))).toBe(false);
    expect(isTransientFailure(new Error("boom"))).toBe(false);
  });
});

describe("retryWhile", () => {
  const sleep = () => vi.fn<(ms: number) => Promise<void>>().mockResolvedValue(undefined);
  const always = () => true;

  it("returns the first success without waiting", async () => {
    const task = vi.fn().mockResolvedValue("ok");
    const wait = sleep();

    await expect(retryWhile(task, always, [1, 2], wait)).resolves.toBe("ok");
    expect(task).toHaveBeenCalledTimes(1);
    expect(wait).not.toHaveBeenCalled();
  });

  it("tries again after a transient failure, waiting the given delays in order", async () => {
    const task = vi.fn().mockRejectedValueOnce(new Error("a")).mockRejectedValueOnce(new Error("b")).mockResolvedValue("ok");
    const wait = sleep();

    await expect(retryWhile(task, always, [10, 20, 30], wait)).resolves.toBe("ok");
    expect(task).toHaveBeenCalledTimes(3);
    expect(wait.mock.calls.map(([ms]) => ms)).toEqual([10, 20]);
  });

  it("gives up when the delays run out and throws the last error", async () => {
    const task = vi.fn().mockRejectedValueOnce(new Error("first")).mockRejectedValueOnce(new Error("second")).mockRejectedValue(new Error("last"));

    await expect(retryWhile(task, always, [1, 1], sleep())).rejects.toThrow("last");
    expect(task).toHaveBeenCalledTimes(3);
  });

  it("does not retry what shouldRetry refuses, and does not wait", async () => {
    const task = vi.fn().mockRejectedValue(apiError(409, "PRICE_CHANGED"));
    const wait = sleep();

    await expect(retryWhile(task, isTransientFailure, [1, 1], wait)).rejects.toBeInstanceOf(ApiError);
    expect(task).toHaveBeenCalledTimes(1);
    expect(wait).not.toHaveBeenCalled();
  });

  it("does not retry at all with no delays", async () => {
    const task = vi.fn().mockRejectedValue(new Error("x"));

    await expect(retryWhile(task, always, [], sleep())).rejects.toThrow("x");
    expect(task).toHaveBeenCalledTimes(1);
  });
});