// resume-sg#85 criterion 10 and the call-level parts of 6/7: runTailor and runMatch with a mocked fetch, real masking.
// Latin names next to Han, a full-width name and a no-break space never reach a request body, retries included.
import { afterEach, describe, expect, it, vi } from "vitest";
import { MaskInputError } from "../../src/ai/mask.ts";
import { runMatch } from "../../src/ai/match.ts";
import { runTailor } from "../../src/ai/tailor.ts";
import { sseResponse } from "../fixtures/sse.ts";
import { MODEL, R2_FORBIDDEN, R2_JD, R2_RESUME, R2_ROWS } from "../fixtures/name-mask-r2.ts";
import { validMatch } from "../fixtures/match.ts";
import { FAKE_KEY, emptyOutput } from "../fixtures/tailor-flow.ts";
import type { MaskRow } from "../../src/ai/mask.ts";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const reply = (...texts: string[]) => {
  let n = 0;
  const f = vi.fn(async () => sseResponse({ text: texts[Math.min(n++, texts.length - 1)] as string }));
  vi.stubGlobal("fetch", f);
  return f;
};
const bodies = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map((c) => String((c as [string, RequestInit])[1].body));
const tailor = (rows: MaskRow[], original = R2_RESUME, jd = R2_JD) =>
  runTailor({ original, jd, lang: "en", mode: "balanced", key: FAKE_KEY, model: MODEL, rows });
const match = (rows: MaskRow[], original = R2_RESUME, jd = R2_JD) => runMatch({ original, jd, lang: "en", key: FAKE_KEY, model: MODEL, rows });

describe("criterion 10: the requests hold none of the rows' written texts", () => {
  it("tailor: the first request and the automatic retry", async () => {
    const f = reply("not json", JSON.stringify(emptyOutput()));
    await tailor(R2_ROWS);
    expect(f).toHaveBeenCalledTimes(2);
    for (const b of bodies(f)) {
      expect(b).not.toMatch(R2_FORBIDDEN);
      expect(b).toContain("[[COMPANY_1]]");
    }
  });
  it("match: the first request and the automatic retry", async () => {
    const f = reply("not json", JSON.stringify(validMatch()));
    await match(R2_ROWS);
    expect(f).toHaveBeenCalledTimes(2);
    for (const b of bodies(f)) {
      expect(b).not.toMatch(R2_FORBIDDEN);
      expect(b).toContain("[[COMPANY_1]]");
    }
  });
  it("tailor: 任职Acme公司 becomes a token in the user message, nothing else of the text changes", async () => {
    const f = reply(JSON.stringify(emptyOutput()));
    await tailor([{ type: "company", written: "Acme" }], "任职Acme公司，负责支付。", "Hiring now");
    const user = (JSON.parse(bodies(f)[0] as string) as { messages: { content: string }[] }).messages[0]?.content ?? "";
    expect(user).toContain("任职[[COMPANY_1]]公司，负责支付。");
  });
  it("tailor retry with an NFD row: the NFC name is masked in both requests", async () => {
    const f = reply("not json", JSON.stringify(emptyOutput()));
    await tailor([{ type: "person", written: "José Lee" }], "José Lee led the team.", "jd text");
    expect(f).toHaveBeenCalledTimes(2);
    for (const b of bodies(f)) expect(b).not.toMatch(/Jos/);
  });
});

describe("criterion 5: a name that is only part of a longer word is not a leftover", () => {
  it("Ann inside Annual does not stop the request (tailor and match)", async () => {
    const f = reply(JSON.stringify(emptyOutput()));
    await tailor([{ type: "person", written: "Ann" }], "Annual report by Ann", "jd text");
    expect(f).toHaveBeenCalledTimes(1);
    expect(bodies(f)[0]).toContain("Annual report by [[PERSON_1]]");
    const g = reply(JSON.stringify(validMatch()));
    await match([{ type: "person", written: "Ann" }], "Annual report by Ann", "jd text");
    expect(g).toHaveBeenCalledTimes(1);
  });
});

describe("criterion 9 at the call level: [[ followed by a type name is refused before any request", () => {
  it.each(["[[company", "[[ Person_1]]"])("%s", async (bad) => {
    const f = reply(JSON.stringify(emptyOutput()));
    await expect(tailor(R2_ROWS, `${R2_RESUME}\n${bad}`)).rejects.toBeInstanceOf(MaskInputError);
    await expect(match(R2_ROWS, R2_RESUME, `${R2_JD} ${bad}`)).rejects.toBeInstanceOf(MaskInputError);
    expect(f).not.toHaveBeenCalled();
  });
});

describe("criterion 8 at the call level: a lower-case, spaced or full-width token in the answer is a validation problem", () => {
  it.each(["company_1", "［［COMPANY 1］］", "[ COMPANY 1 ]", "COMPANY-1"])("%s twice: no result, two requests", async (bad) => {
    const o = emptyOutput();
    o.resume.summary = `Worked at ${bad}`;
    const f = reply(JSON.stringify(o));
    await expect(tailor([{ type: "company", written: "Acme" }], "Acme resume text", "jd text")).rejects.toThrow();
    expect(f).toHaveBeenCalledTimes(2);
  });
});
