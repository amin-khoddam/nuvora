import { toApiError } from "@/lib/api/errors";

export type PanelErrorKey =
  | "addressLimit"
  | "addressNotFound"
  | "emailUnchanged"
  | "emailUnavailable"
  | "adminCannotDelete";

/** A Map, not an object: a server-supplied code such as "constructor" must never hit a prototype member. */
const CODE_KEYS = new Map<string, PanelErrorKey>([
  ["ADDRESS_LIMIT", "addressLimit"],
  ["ADDRESS_NOT_FOUND", "addressNotFound"],
  ["EMAIL_UNCHANGED", "emailUnchanged"],
  ["EMAIL_UNAVAILABLE", "emailUnavailable"],
  ["ADMIN_CANNOT_DELETE", "adminCannotDelete"],
]);

/** Message key under `panel.errors`, or null to fall back to the shared auth messages. */
export function getPanelErrorKey(error: unknown): PanelErrorKey | null {
  const { code } = toApiError(error);
  return code === null ? null : (CODE_KEYS.get(code) ?? null);
}

/** Field names the backend reported in a `VALIDATION_ERROR` (`details: [{ field, messages }]`). */
export function getInvalidFields(error: unknown): string[] {
  const body = toApiError(error).details;
  const details: unknown =
    typeof body === "object" && body !== null ? Reflect.get(body, "details") : undefined;

  if (!Array.isArray(details)) return [];

  return (details as unknown[]).flatMap((item) => {
    const field: unknown =
      typeof item === "object" && item !== null ? Reflect.get(item, "field") : undefined;

    return typeof field === "string" ? [field] : [];
  });
}

/** The reported fields that exist in this form, so the error can be shown on the right input. */
export function pickFields<F extends string>(error: unknown, allowed: readonly F[]): F[] {
  const invalid = getInvalidFields(error);
  return allowed.filter((field) => invalid.includes(field));
}