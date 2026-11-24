import type { z } from "zod";
import { ApiError } from "./errors";

/** A body that does not match its schema becomes a non-retryable `invalidResponse` error. */
export function parseResponse<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new ApiError("Unexpected response from the server", "invalidResponse", null, parsed.error.issues);
  }
  return parsed.data;
}