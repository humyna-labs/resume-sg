// resume-sg#101: reach src/ai/keyHealth.ts through a glob, so that before the module exists each test fails on its own
// assertion (the runner still starts) instead of the whole file failing to import.
export interface KeyHealthView {
  state: string;
  kind?: string;
}
const mods = import.meta.glob("../../src/ai/keyHealth.ts", { eager: true }) as Record<
  string,
  { getKeyHealth?: () => KeyHealthView; resetKeyHealth?: () => void }
>;
const mod = Object.values(mods)[0];
export const getKeyHealth = (): KeyHealthView => (mod?.getKeyHealth ? mod.getKeyHealth() : { state: "module-missing" });
export const resetKeyHealth = (): void => mod?.resetKeyHealth?.();
