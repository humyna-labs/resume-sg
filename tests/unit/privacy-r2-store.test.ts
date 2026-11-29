// resume-sg#83 criterion 2: loadSession drops a session older than 2 hours or stamped more than 5 minutes in the future.
// Synthetic data only; stamps are relative to Date.now() (fake timers keep it exact).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadSession, saveSession } from "../../src/privacy/sessionStore.ts";
import { clearKey } from "../../src/security/keyStore.ts";
import { ORIGINAL_EN, JD_EN, validOutput } from "../fixtures/tailor-flow.ts";

const SLOT = "jd2cv.session";
const MIN = 60_000;
const HOUR = 60 * MIN;
const NOW = 1_800_000_000_000;

const entry = (savedAt: number) => ({
  version: 1,
  savedAt,
  original: ORIGINAL_EN,
  jd: JD_EN,
  options: { template: "modern", lang: "en", mode: "results-first", model: "claude-opus-5-5" },
  step: 5,
  result: { output: validOutput(), decisions: {}, generatedAt: savedAt },
});
const put = (savedAt: number) => sessionStorage.setItem(SLOT, JSON.stringify(entry(savedAt)));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  sessionStorage.clear();
  localStorage.clear();
  clearKey();
});
afterEach(() => {
  vi.useRealTimers();
  sessionStorage.clear();
  clearKey();
});

describe("criterion 2: session expiry in loadSession", () => {
  it("a session saved 2 hours and 1 minute ago is removed and null is returned", () => {
    put(NOW - 2 * HOUR - MIN);
    expect(loadSession()).toBeNull();
    expect(sessionStorage.getItem(SLOT)).toBeNull();
  });
  it("a session saved 1 hour 59 minutes ago is restored as before and stays stored", () => {
    put(NOW - 2 * HOUR + MIN);
    const s = loadSession();
    expect(s).not.toBeNull();
    expect(s?.original).toBe(ORIGINAL_EN);
    expect(sessionStorage.getItem(SLOT)).not.toBeNull();
  });
  it("one millisecond past 2 hours is expired; exactly 2 hours is not (more than 7,200,000 ms)", () => {
    put(NOW - 2 * HOUR - 1);
    expect(loadSession()).toBeNull();
    expect(sessionStorage.getItem(SLOT)).toBeNull();
    put(NOW - 2 * HOUR);
    expect(loadSession()).not.toBeNull();
  });
  it("a session stamped 6 minutes in the future is invalid: removed, null", () => {
    put(NOW + 6 * MIN);
    expect(loadSession()).toBeNull();
    expect(sessionStorage.getItem(SLOT)).toBeNull();
  });
  it("a session stamped 4 minutes in the future is restored", () => {
    put(NOW + 4 * MIN);
    expect(loadSession()).not.toBeNull();
    expect(sessionStorage.getItem(SLOT)).not.toBeNull();
  });
  it("a session stamped 5 minutes and 1 ms in the future is removed; exactly 5 minutes is kept", () => {
    put(NOW + 5 * MIN + 1);
    expect(loadSession()).toBeNull();
    put(NOW + 5 * MIN);
    expect(loadSession()).not.toBeNull();
  });
  it("a session saved now with saveSession is restored, then expires as the clock moves past 2 hours", () => {
    saveSession(entry(Date.now()) as never);
    expect(loadSession()).not.toBeNull();
    vi.setSystemTime(NOW + 2 * HOUR + MIN);
    expect(loadSession()).toBeNull();
    expect(sessionStorage.getItem(SLOT)).toBeNull();
  });
  it("an expired session does not touch other jd2cv. entries or localStorage", () => {
    put(NOW - 3 * HOUR);
    sessionStorage.setItem("jd2cv.other", "x");
    localStorage.setItem("jd2cv.apiKey", "test-key-not-real");
    expect(loadSession()).toBeNull();
    expect(sessionStorage.getItem("jd2cv.other")).toBe("x");
    expect(localStorage.getItem("jd2cv.apiKey")).toBe("test-key-not-real");
  });
});
