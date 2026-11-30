import { useSyncExternalStore } from "react";
import type { AiErrorKind } from "./anthropic.ts";

/**
 * What the last call with the current key showed. In memory only: no storage, no copy and no fragment of the key.
 * It is bound to the current key by the code that changes the key (useAiConfig, clear-all, the storage listener),
 * which calls resetKeyHealth().
 */
export interface KeyHealth {
  state: "unknown" | "ok" | "bad";
  kind?: AiErrorKind;
}

const UNKNOWN: KeyHealth = { state: "unknown" };
const OK: KeyHealth = { state: "ok" };
let current: KeyHealth = UNKNOWN;
const listeners = new Set<() => void>();

function set(next: KeyHealth): void {
  if (next.state === current.state && next.kind === current.kind) return;
  current = next;
  for (const l of [...listeners]) l();
}

export const getKeyHealth = (): KeyHealth => current;
export const resetKeyHealth = (): void => set(UNKNOWN);
export const reportKeySuccess = (): void => set(OK);
/** Only auth, permission and billing failures count; every other kind leaves the state as it is. */
export function reportKeyFailure(kind: AiErrorKind): void {
  if (kind === "auth" || kind === "permission" || kind === "billing") set({ state: "bad", kind });
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
export const useKeyHealth = (): KeyHealth => useSyncExternalStore(subscribe, getKeyHealth, getKeyHealth);
