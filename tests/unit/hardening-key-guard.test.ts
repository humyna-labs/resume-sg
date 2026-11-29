// resume-sg#84 criteria 1, 2 and 7 (store part): the key guard before saveSession and before every request,
// the old example marker, and the no-key-in-request cases of the name table. Synthetic keys only (fixtures/key-like.ts).
// The tests do not fix HOW a refusal is signalled (throw or return): they check that nothing is written and fetch is not called.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callAnthropic } from "../../src/ai/anthropic.ts";
import { runMatch } from "../../src/ai/match.ts";
import { runTailor } from "../../src/ai/tailor.ts";
import type { MaskRow } from "../../src/ai/mask.ts";
import { EXAMPLE_MODEL } from "../../src/examples/index.ts";
import { isValidModel } from "../../src/ai/settings.ts";
import { loadSession, saveSession, SESSION_SLOT } from "../../src/privacy/sessionStore.ts";
import { clearKey, setKey } from "../../src/security/keyStore.ts";
import { HEADER_KEY, LIKE, LONG_KEY, P, PATTERN, SHORT_KEY } from "../fixtures/key-like.ts";
import { validMatch } from "../fixtures/match.ts";
import { sseResponse, sseText } from "../fixtures/sse.ts";
import { JD_EN, ORIGINAL_EN, emptyOutput, validOutput } from "../fixtures/tailor-flow.ts";

const MODEL = "claude-sonnet-5-5";

type Raw = Record<string, unknown>;
const entry = (): Raw => ({
  version: 1,
  savedAt: Date.now(),
  original: "Sam Sample, backend engineer",
  jd: "Backend engineer wanted",
  options: { template: "classic", lang: "en", mode: "balanced", model: MODEL },
  step: 2,
});
const save = (s: Raw): void => {
  try {
    saveSession(s as never);
  } catch {
    // a refusal may throw; the test looks at the storage
  }
};
const slot = () => sessionStorage.getItem(SESSION_SLOT);
const bodiesOf = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map((c) => String((c as [string, RequestInit])[1].body));
const settle = async (p: Promise<unknown>) => {
  await p.catch(() => undefined);
};
const stub = () => {
  const f = vi.fn(async () => sseResponse({ text: JSON.stringify(emptyOutput()) }));
  vi.stubGlobal("fetch", f);
  return f;
};

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  clearKey();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  localStorage.clear();
  clearKey();
});

describe("criterion 1: saveSession refuses a key-like text", () => {
  it("sanity: a clean session is saved", () => {
    save(entry());
    expect(slot()).not.toBeNull();
  });
  it.each([
    ["original", (e: Raw) => (e["original"] = `my resume ${LIKE} end`)],
    ["jd", (e: Raw) => (e["jd"] = `${LIKE}`)],
    ["a row's written (as written, 原文)", (e: Raw) => (e["rows"] = [{ type: "person", written: LIKE }])],
    ["a row's showAs (show as, 显示为)", (e: Raw) => (e["rows"] = [{ type: "person", written: "Zed Sample", showAs: `x ${LIKE}` }])],
    [
      "a nested string of the result",
      (e: Raw) => {
        const out = validOutput();
        out.resume.summary = `Summary ${LIKE}`;
        e["result"] = { output: out, decisions: {}, generatedAt: Date.now() };
      },
    ],
    [
      "result.base.original",
      (e: Raw) => {
        e["result"] = { output: validOutput(), decisions: {}, generatedAt: Date.now(), base: { original: LIKE, jd: "j", lang: "en", mode: "balanced", model: MODEL } };
      },
    ],
    [
      "result.base.rows",
      (e: Raw) => {
        e["result"] = {
          output: validOutput(),
          decisions: {},
          generatedAt: Date.now(),
          base: { original: "o", jd: "j", lang: "en", mode: "balanced", model: MODEL, rows: [{ type: "company", written: "Acme", showAs: LIKE }] },
        };
      },
    ],
  ])("%s: nothing is written", (_name, put) => {
    const e = entry();
    put(e);
    save(e);
    expect(slot()).toBeNull();
  });
  it("a key-like text in a changed session removes the entry that was saved before", () => {
    save(entry());
    expect(slot()).not.toBeNull();
    const e = entry();
    e["jd"] = `pasted ${LIKE}`;
    save(e);
    expect(slot()).toBeNull();
  });
  it("the pattern needs 20 characters after the prefix: 19 are saved, 20 are refused", () => {
    expect(PATTERN.test(P + "a".repeat(19))).toBe(false);
    const ok = entry();
    ok["original"] = P + "a".repeat(19);
    save(ok);
    expect(slot()).not.toBeNull();
    const bad = entry();
    bad["original"] = P + "a".repeat(20);
    save(bad);
    expect(slot()).toBeNull();
  });
  it("a current key of 20 or more characters counts as a substring", () => {
    setKey(LONG_KEY, false);
    const e = entry();
    e["original"] = `notes: x${LONG_KEY}y end`;
    save(e);
    expect(slot()).toBeNull();
    const rows = entry();
    rows["rows"] = [{ type: "other", written: "Zed Sample", showAs: `a ${LONG_KEY}` }];
    save(rows);
    expect(slot()).toBeNull();
    save(entry());
    expect(slot()).not.toBeNull();
    expect(slot()).not.toContain(LONG_KEY);
  });
  it("a current key shorter than 20 characters is checked for equality only", () => {
    setKey(SHORT_KEY, false);
    const sub = entry();
    sub["original"] = `see ${SHORT_KEY}-more`;
    save(sub);
    expect(slot()).not.toBeNull();
    const eq = entry();
    eq["original"] = SHORT_KEY;
    save(eq);
    expect(slot()).toBeNull();
  });
  it("an empty key is never checked: an empty string is saved", () => {
    setKey("", false);
    const e = entry();
    e["jd"] = "";
    e["original"] = "text";
    save(e);
    expect(slot()).not.toBeNull();
  });
});

describe("criterion 2: callAnthropic and the run functions never send a key-like text", () => {
  it("callAnthropic: a key-like text in system or user is not sent", async () => {
    setKey(LONG_KEY, false);
    for (const [system, user] of [[`s ${LIKE}`, "u"], ["s", `u ${LIKE}`]] as const) {
      const f = stub();
      await settle(callAnthropic({ key: LONG_KEY, model: MODEL, system, user, maxTokens: 10 }));
      expect(f).not.toHaveBeenCalled();
    }
  });
  it("callAnthropic: the key in the x-api-key header is not a hit, even in the sk-ant- format", async () => {
    setKey(HEADER_KEY, false);
    const f = stub();
    await settle(callAnthropic({ key: HEADER_KEY, model: MODEL, system: "s", user: "u", maxTokens: 10 }));
    expect(f).toHaveBeenCalledTimes(1);
    expect((f.mock.calls[0] as unknown as [string, RequestInit])[1].headers).toMatchObject({ "x-api-key": HEADER_KEY });
  });
  it("callAnthropic: the model id is part of the body and is checked too", async () => {
    const f = stub();
    await settle(callAnthropic({ key: LONG_KEY, model: LIKE.toLowerCase(), system: "s", user: "u", maxTokens: 10 }));
    expect(f).not.toHaveBeenCalled();
  });
  it("callAnthropic: the current key as part of a longer string is not sent", async () => {
    setKey(LONG_KEY, false);
    const f = stub();
    await settle(callAnthropic({ key: LONG_KEY, model: MODEL, system: "s", user: `before${LONG_KEY}after`, maxTokens: 10 }));
    expect(f).not.toHaveBeenCalled();
  });
  it("runTailor: a key pasted into the resume or the job description is not sent", async () => {
    setKey(LONG_KEY, false);
    for (const [original, jd] of [[`${ORIGINAL_EN}\n${LIKE}`, JD_EN], [ORIGINAL_EN, `${JD_EN} ${LIKE}`]] as const) {
      const f = stub();
      await settle(runTailor({ original, jd, lang: "en", mode: "balanced", key: LONG_KEY, model: MODEL }));
      expect(f).not.toHaveBeenCalled();
    }
  });
  it("runMatch: a key pasted into the resume or the job description is not sent", async () => {
    setKey(LONG_KEY, false);
    for (const [original, jd] of [[`${ORIGINAL_EN}\n${LIKE}`, JD_EN], [ORIGINAL_EN, `${JD_EN} ${LIKE}`]] as const) {
      const f = vi.fn(async () => sseText(JSON.stringify(validMatch())));
      vi.stubGlobal("fetch", f);
      await settle(runMatch({ original, jd, lang: "en", key: LONG_KEY, model: MODEL }));
      expect(f).not.toHaveBeenCalled();
    }
  });
  it("runTailor and runMatch: the current key inside a longer word of the text is not sent", async () => {
    setKey(LONG_KEY, false);
    const f = stub();
    await settle(runTailor({ original: `${ORIGINAL_EN}\nx${LONG_KEY}x`, jd: JD_EN, lang: "en", mode: "balanced", key: LONG_KEY, model: MODEL }));
    await settle(runMatch({ original: ORIGINAL_EN, jd: `${JD_EN} q${LONG_KEY}`, lang: "en", key: LONG_KEY, model: MODEL }));
    expect(f).not.toHaveBeenCalled();
  });
  it("the retry is checked as well: no request body holds a key-like text", async () => {
    setKey(LONG_KEY, false);
    let n = 0;
    const f = vi.fn(async () => sseResponse({ text: ++n === 1 ? `not json ${LIKE}` : JSON.stringify(emptyOutput()) }));
    vi.stubGlobal("fetch", f);
    await settle(runTailor({ original: ORIGINAL_EN, jd: JD_EN, lang: "en", mode: "balanced", key: LONG_KEY, model: MODEL }));
    for (const b of bodiesOf(f)) expect(b).not.toMatch(PATTERN);
  });
  it("a short current key does not block a request whose text holds it as a substring", async () => {
    setKey(SHORT_KEY, false);
    const f = stub();
    await settle(runTailor({ original: `${ORIGINAL_EN}\nref ${SHORT_KEY}-x`, jd: JD_EN, lang: "en", mode: "balanced", key: SHORT_KEY, model: MODEL }));
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("a clean request is sent once", async () => {
    setKey(LONG_KEY, false);
    const f = stub();
    await settle(runTailor({ original: ORIGINAL_EN, jd: JD_EN, lang: "en", mode: "balanced", key: LONG_KEY, model: MODEL }));
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe("criterion 2 (owner, fifth message): a key-like text pasted into a name-table row", () => {
  const rowCases: [string, MaskRow][] = [
    ["written (as written, 原文)", { type: "person", written: LIKE }],
    ["showAs (show as, 显示为)", { type: "person", written: "Zed Sample", showAs: LIKE }],
  ];
  it.each(rowCases)("%s: saving the session is refused", (_n, row) => {
    const e = entry();
    e["rows"] = [row];
    save(e);
    expect(slot()).toBeNull();
  });
  it.each(rowCases)("%s: no request body of runTailor holds the key", async (_n, row) => {
    setKey(LONG_KEY, false);
    const original = `${ORIGINAL_EN}\nZed Sample and ${LIKE} worked here.`;
    let n = 0;
    const f = vi.fn(async () => sseResponse({ text: ++n === 1 ? "not json" : JSON.stringify(emptyOutput()) }));
    vi.stubGlobal("fetch", f);
    await settle(runTailor({ original, jd: JD_EN, lang: "en", mode: "balanced", key: LONG_KEY, model: MODEL, rows: [row] }));
    for (const b of bodiesOf(f)) {
      expect(b).not.toMatch(PATTERN);
      expect(b).not.toContain(LIKE);
    }
  });
  it.each(rowCases)("%s: no request body of runMatch holds the key", async (_n, row) => {
    setKey(LONG_KEY, false);
    const original = `${ORIGINAL_EN}\nZed Sample and ${LIKE} worked here.`;
    let n = 0;
    const f = vi.fn(async () => sseText(++n === 1 ? "not json" : JSON.stringify(validMatch())));
    vi.stubGlobal("fetch", f);
    await settle(runMatch({ original, jd: JD_EN, lang: "en", key: LONG_KEY, model: MODEL, rows: [row] }));
    for (const b of bodiesOf(f)) {
      expect(b).not.toMatch(PATTERN);
      expect(b).not.toContain(LIKE);
    }
  });
  it("a key-like text in the resume is not sent even when a row masks something else", async () => {
    setKey(LONG_KEY, false);
    const f = stub();
    await settle(runTailor({ original: `${ORIGINAL_EN}\nZed Sample ${LIKE}`, jd: JD_EN, lang: "en", mode: "balanced", key: LONG_KEY, model: MODEL, rows: [{ type: "person", written: "Zed Sample" }] }));
    expect(f).not.toHaveBeenCalled();
  });
});

describe("criterion 7: the example marker", () => {
  it('"example" is not a valid model id and the marker is not "example"', () => {
    expect(isValidModel("example")).toBe(false);
    expect(isValidModel(EXAMPLE_MODEL)).toBe(false);
    expect(EXAMPLE_MODEL).not.toBe("example");
    expect(isValidModel("claude-opus-5-5")).toBe(true);
  });
  const withModel = (model: string): Raw => ({
    ...entry(),
    step: 5,
    result: {
      output: validOutput(),
      decisions: {},
      generatedAt: Date.now(),
      base: { original: "o", jd: "j", lang: "en", mode: "balanced", model },
    },
  });
  it('loadSession reads the old marker base.model "example" as the new marker', () => {
    sessionStorage.setItem(SESSION_SLOT, JSON.stringify(withModel("example")));
    const s = loadSession();
    expect(s).not.toBeNull();
    expect(s?.result?.base?.model).toBe(EXAMPLE_MODEL);
  });
  it("a session that holds the new marker is read unchanged, and a real model id is untouched", () => {
    sessionStorage.setItem(SESSION_SLOT, JSON.stringify(withModel(EXAMPLE_MODEL)));
    expect(loadSession()?.result?.base?.model).toBe(EXAMPLE_MODEL);
    sessionStorage.setItem(SESSION_SLOT, JSON.stringify(withModel("claude-opus-5-5")));
    expect(loadSession()?.result?.base?.model).toBe("claude-opus-5-5");
  });
});
