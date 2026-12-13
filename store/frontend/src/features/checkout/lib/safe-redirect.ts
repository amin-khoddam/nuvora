const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/** A payment link the browser may be sent to: https, or http only on this machine. Anything else (javascript:, data:, ...) is refused. */
export function isSafeGatewayUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || (url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname));
  } catch {
    return false;
  }
}