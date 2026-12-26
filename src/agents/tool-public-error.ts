/**
 * A tool failure reason that is safe to return to RPC callers. Only attach fixed text built by
 * OpenClaw (a status code or failure class), never remote content, paths, or exception messages.
 */
const PUBLIC_REASON = Symbol.for("openclaw.toolPublicReason");

/** Tags an error without replacing it, so `instanceof` checks on the original class keep working. */
export function withPublicToolReason<T>(error: T, reason: string): T {
  if (error instanceof Error) {
    Object.defineProperty(error, PUBLIC_REASON, { value: reason, configurable: true });
  }
  return error;
}

export function readPublicToolReason(error: unknown): string | undefined {
  const reason = error instanceof Error ? Reflect.get(error, PUBLIC_REASON) : undefined;
  return typeof reason === "string" ? reason : undefined;
}
