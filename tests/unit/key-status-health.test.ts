// resume-sg#101: src/ai/keyHealth.ts, in memory only. Contract the builder must provide:
//   getKeyHealth(): { state: "unknown" | "ok" | "bad"; kind?: AiErrorKind }   (kind only when state is "bad")
//   resetKeyHealth(): void   (back to "unknown"; the app calls it when the key is changed or cleared)
// callAnthropic reports to it when the request key is the current key of keyStore (a Test connection, a
// generation and a match analysis all go through callAnthropic).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiError, callAnthropic } from "../../src/ai/anthropic.ts";
import { getKeyHealth, resetKeyHealth } from "./key-status-helpers.ts";
import { clearKey, setKey } from "../../src/security/keyStore.ts";
import { sseErrorResponse, sseText } from "../fixtures/sse.ts";

const KEY = "sk-ant-fakekey-abcd3f9a";
const call = (fetchImpl: () => Promise<Response> | Response, user = "ping") =>
  callAnthropic({ key: KEY, model: "claude-sonnet-5-5", system: "Reply with one word.", user, maxTokens: 1, fetchImpl: (async () => fetchImpl()) as typeof fetch });
const fail = async (f: () => Promise<Response> | Response, user?: string) => {
  await expect(call(f, user)).rejects.toBeInstanceOf(AiError);
};
const status = (n: number) => () => new Response("{}", { status: n });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  clearKey();
  setKey(KEY, false);
  resetKeyHealth();
});
afterEach(() => {
  clearKey();
  resetKeyHealth();
  vi.restoreAllMocks();
});

describe("keyHealth: states", () => {
  it("starts as unknown", () => {
    expect(getKeyHealth().state).toBe("unknown");
  });

  it("a successful call makes it ok", async () => {
    await call(() => sseText("ok", { stopReason: "max_tokens", outputTokens: 1 }));
    expect(getKeyHealth().state).toBe("ok");
    expect(getKeyHealth().kind).toBeUndefined();
  });

  it.each([
    [401, "auth"],
    [402, "billing"],
    [403, "permission"],
  ])("HTTP %i makes it bad, with kind %s", async (code, kind) => {
    await fail(status(code));
    expect(getKeyHealth()).toMatchObject({ state: "bad", kind });
  });

  const OTHERS: [string, () => Promise<Response> | Response, string?][] = [
    ["rate (429)", status(429)],
    ["server (500)", status(500)],
    ["server (529)", status(529)],
    ["http (404)", status(404)],
    ["network", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["bad-response (stream error event)", () => sseErrorResponse()],
    ["key-in-text", () => sseText("ok"), `my key is ${KEY}`],
  ];
  it.each(OTHERS)("%s does not change unknown", async (_n, f, user) => {
    await fail(f, user);
    expect(getKeyHealth().state).toBe("unknown");
  });
  it.each(OTHERS)("%s does not change ok", async (_n, f, user) => {
    await call(() => sseText("ok", { stopReason: "max_tokens", outputTokens: 1 }));
    await fail(f, user);
    expect(getKeyHealth().state).toBe("ok");
  });
  it.each(OTHERS)("%s does not change bad, and keeps its kind", async (_n, f, user) => {
    await fail(status(401));
    await fail(f, user);
    expect(getKeyHealth()).toMatchObject({ state: "bad", kind: "auth" });
  });

  it("a later success turns bad into ok; a later auth failure turns ok into bad", async () => {
    await fail(status(402));
    expect(getKeyHealth()).toMatchObject({ state: "bad", kind: "billing" });
    await call(() => sseText("ok", { stopReason: "max_tokens", outputTokens: 1 }));
    expect(getKeyHealth().state).toBe("ok");
    await fail(status(403));
    expect(getKeyHealth()).toMatchObject({ state: "bad", kind: "permission" });
  });

  it("resetKeyHealth goes back to unknown from ok and from bad", async () => {
    await call(() => sseText("ok", { stopReason: "max_tokens", outputTokens: 1 }));
    resetKeyHealth();
    expect(getKeyHealth().state).toBe("unknown");
    await fail(status(401));
    resetKeyHealth();
    expect(getKeyHealth()).toMatchObject({ state: "unknown" });
    expect(getKeyHealth().kind).toBeUndefined();
  });
});

describe("keyHealth: memory only, no key copy", () => {
  it("writes to no storage and holds no part of the key", async () => {
    const ls = vi.spyOn(Storage.prototype, "setItem");
    await call(() => sseText("ok", { stopReason: "max_tokens", outputTokens: 1 }));
    await fail(status(401));
    expect(ls).not.toHaveBeenCalled();
    const dump = JSON.stringify(getKeyHealth());
    expect(dump).not.toContain("3f9a");
    expect(dump).not.toContain("fakekey");
    expect(dump).not.toContain("sk-ant");
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain("3f9a");
  });
});
