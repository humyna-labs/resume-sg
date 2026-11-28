// resume-sg#49 (name-mask, brief v7.1 sections 2, 3, 4 and 6 tests 1, 2, 3, 6): the two AI calls with a fake fetch.
// Contract (the issue names the module, not the options): runTailor(run) and runMatch(run) take `rows?: MaskRow[]`
// next to their existing options; they mask through src/ai/mask.ts before the fence, restore through unmaskOutput,
// and reject with MaskInputError (before any request) when a text already contains a token-like string.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MaskInputError } from "../../src/ai/mask.ts";
import type { MaskRow } from "../../src/ai/mask.ts";
import { retryText } from "../../src/ai/fence.ts";
import { runMatch, buildMatchRequest } from "../../src/ai/match.ts";
import { TailorInvalidError, buildTailorRequest, runTailor } from "../../src/ai/tailor.ts";
import matchSrc from "../../src/ai/match.ts?raw";
import matchPrompt from "../../src/ai/prompts/match.txt?raw";
import tailorSrc from "../../src/ai/tailor.ts?raw";
import tailorPrompt from "../../src/ai/prompts/tailor.txt?raw";
import { sseText } from "../fixtures/sse.ts";
import { matchResponse, validMatch } from "../fixtures/match.ts";
import { FAKE_KEY } from "../fixtures/tailor-flow.ts";
import {
  COMPANY, COMPANY_SHOW, JD, MASKED_JD, MASKED_ORIGINAL, NEAR_MISSES, ORIGINAL, ROWS, SCHOOL_SHOW, WRITTEN,
  fakeFetch, maskedOutput, okResponse, restoredOutput, withSummary,
} from "../fixtures/name-mask.ts";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const MODEL = "claude-sonnet-5-5";
const tailor = (rows: MaskRow[] | null = ROWS, original = ORIGINAL, jd = JD) =>
  runTailor({ key: FAKE_KEY, model: MODEL, original, jd, lang: "en", mode: "balanced", ...(rows !== null ? { rows } : {}) });
const match = (rows: MaskRow[] | null = ROWS, original = ORIGINAL, jd = JD) =>
  runMatch({ key: FAKE_KEY, model: MODEL, original, jd, lang: "en", ...(rows !== null ? { rows } : {}) });
const install = (answers: (() => Response)[]) => {
  const f = fakeFetch(answers);
  vi.stubGlobal("fetch", vi.fn(f.fn));
  return f.seen;
};
const notJson = () => sseText("this is not json");
const NOT_SENT = [...WRITTEN, COMPANY_SHOW, SCHOOL_SHOW];

describe("test 1: privacy of every request body", () => {
  it("tailor: neither the written names nor the show-as values are in the body; the tokens are", async () => {
    const seen = install([() => okResponse(maskedOutput())]);
    await tailor();
    expect(seen).toHaveLength(1);
    for (const n of NOT_SENT) expect(seen[0]?.raw).not.toContain(n);
    expect(seen[0]?.user).toContain(MASKED_ORIGINAL);
    expect(seen[0]?.user).toContain(MASKED_JD);
    expect(seen[0]?.user).toContain("[[COMPANY_1]]");
  });
  it("tailor retry: the second body is clean too", async () => {
    const seen = install([notJson, () => okResponse(maskedOutput())]);
    await tailor();
    expect(seen).toHaveLength(2);
    for (const s of seen) for (const n of NOT_SENT) expect(s.raw).not.toContain(n);
    expect(seen[1]?.user).toContain(MASKED_ORIGINAL);
  });
  it("match analysis: the body is clean in both inputs", async () => {
    const seen = install([() => matchResponse(validMatch())]);
    await match();
    expect(seen).toHaveLength(1);
    for (const n of NOT_SENT) expect(seen[0]?.raw).not.toContain(n);
    expect(seen[0]?.user).toContain(MASKED_ORIGINAL);
    expect(seen[0]?.user).toContain(MASKED_JD);
  });
  it("match retry: the second body is clean too", async () => {
    const seen = install([notJson, () => matchResponse(validMatch())]);
    await match();
    expect(seen).toHaveLength(2);
    for (const s of seen) for (const n of NOT_SENT) expect(s.raw).not.toContain(n);
  });
  it("buildTailorRequest and buildMatchRequest with rows never put a written name in system or user", () => {
    const t = buildTailorRequest({ original: ORIGINAL, jd: JD, lang: "en", mode: "balanced", rows: ROWS });
    const m = buildMatchRequest({ original: ORIGINAL, jd: JD, lang: "en", rows: ROWS });
    for (const r of [t, m]) for (const n of NOT_SENT) expect(r.system + r.user).not.toContain(n);
  });
  it("without rows nothing changes: the texts go as they are", async () => {
    const seen = install([() => okResponse(restoredOutput())]);
    await tailor(null); // null = no rows (undefined would pick the default ROWS)
    expect(seen[0]?.user).toContain(ORIGINAL);
    expect(seen[0]?.user).toContain(JD);
  });
});

describe("test 2: round trip", () => {
  it("runTailor returns the restored output: source = written, other fields = showAs else written", async () => {
    install([() => okResponse(maskedOutput())]);
    expect(await tailor()).toEqual(restoredOutput());
  });
  it("runMatch returns quotes as written and notes as showAs", async () => {
    const m = validMatch();
    m.requirements = [
      { jdQuote: "[[COMPANY_1]] is hiring a Backend Engineer.", status: "evidence", evidenceQuote: "Backend Engineer, [[COMPANY_1]], 2020 - 2023", note: "Seen at [[COMPANY_1]]." },
    ];
    install([() => matchResponse(m)]);
    const out = await match();
    expect(out.requirements[0]?.jdQuote).toBe(`${COMPANY} is hiring a Backend Engineer.`);
    expect(out.requirements[0]?.evidenceQuote).toBe(`Backend Engineer, ${COMPANY}, 2020 - 2023`);
    expect(out.requirements[0]?.note).toBe(`Seen at ${COMPANY_SHOW}.`);
    expect(ORIGINAL).toContain(out.requirements[0]?.evidenceQuote ?? "?");
    expect(JD).toContain(out.requirements[0]?.jdQuote ?? "?");
  });
});

describe("test 3 / criterion 11: a near miss in the output", () => {
  it.each(NEAR_MISSES)("tailor: %s makes one retry that lists the path only, then the restored result", async (bad) => {
    const seen = install([() => okResponse(withSummary(bad)), () => okResponse(maskedOutput())]);
    const out = await tailor();
    expect(seen).toHaveLength(2);
    expect(seen[1]?.user).toContain(retryText(["resume.summary"]));
    expect(seen[1]?.user).not.toContain(withSummary(bad).resume.summary); // the retry names paths only, never the model's text
    expect(out).toEqual(restoredOutput());
  });
  it("tailor: a second failure gives the existing invalid-output error, and no token reaches the caller", async () => {
    const seen = install([() => okResponse(withSummary("[[COMPANY 1]]"))]);
    const err = await tailor().then(() => null, (e: unknown) => e);
    expect(err).toBeInstanceOf(TailorInvalidError);
    expect(seen).toHaveLength(2);
  });
  it("match: a near miss retries once, twice gives the invalid-output error", async () => {
    const bad = validMatch();
    bad.gaps = [{ jdQuote: "Kafka", howToAddress: "Mention [COMPANY_1] more." }];
    const seen = install([() => matchResponse(bad)]);
    const err = await match().then(() => null, (e: unknown) => e);
    expect(err).toBeInstanceOf(TailorInvalidError);
    expect(seen).toHaveLength(2);
  });
});

describe("criterion 14: the final guard", () => {
  it("a show-as value that looks like a token never comes out as a result", async () => {
    install([() => okResponse(maskedOutput())]);
    const rows: MaskRow[] = [{ type: "company", written: COMPANY, showAs: "Hub [[PERSON_5]]" }];
    const err = await tailor(rows).then((o) => o, (e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect(JSON.stringify(err)).not.toContain("[[PERSON_5]]\"");
  });
});

describe("test 6 / criterion 9: a token already in the input is refused before sending", () => {
  const cases: [string, string, string][] = [
    ["the resume", `${ORIGINAL}\nSee [[COMPANY_1]] for more.`, JD],
    ["the JD", ORIGINAL, `${JD}\n[[PERSON_2]]`],
    ["a near-pattern in the resume", `${ORIGINAL}\n[[OTHER 3]]`, JD],
  ];
  it.each(cases)("tailor: %s", async (_n, o, j) => {
    const seen = install([() => okResponse(maskedOutput())]);
    await expect(tailor(ROWS, o, j)).rejects.toBeInstanceOf(MaskInputError);
    expect(seen).toHaveLength(0);
  });
  it.each(cases)("match: %s", async (_n, o, j) => {
    const seen = install([() => matchResponse(validMatch())]);
    await expect(match(ROWS, o, j)).rejects.toBeInstanceOf(MaskInputError);
    expect(seen).toHaveLength(0);
  });
  it("with no rows at all the same text is refused too (the model could not tell it from a token)", async () => {
    const seen = install([() => okResponse(maskedOutput())]);
    await expect(tailor(null, `${ORIGINAL}\n[[COMPANY_1]]`, JD)).rejects.toBeInstanceOf(MaskInputError);
    expect(seen).toHaveLength(0);
  });
});

describe("criterion 10: the prompts carry the token rule", () => {
  for (const [name, text] of [["tailor.txt", tailorPrompt], ["match.txt", matchPrompt]] as const) {
    it(`${name}: tokens are real names hidden by the user; copy exactly with the brackets; never translate, expand, guess, merge or drop`, () => {
      expect(text).toContain("[[COMPANY_1]]");
      expect(text).toMatch(/exactly/i);
      expect(text).toMatch(/brackets/i);
      for (const w of ["translate", "expand", "guess", "merge", "drop"]) expect(text.toLowerCase()).toContain(w);
      expect(text).toMatch(/hidden/i);
      expect(text).toMatch(/wherever/i);
    });
  }
  it("tailor.txt: in source, tokens are copied as they appear in the original", () => {
    expect(tailorPrompt).toMatch(/source[^\n]*token|token[^\n]*source/i);
  });
  it("the built system prompts keep the rule", () => {
    expect(buildTailorRequest({ original: "a", jd: "b", lang: "en", mode: "balanced" }).system).toContain("[[COMPANY_1]]");
    expect(buildMatchRequest({ original: "a", jd: "b", lang: "en" }).system).toContain("[[COMPANY_1]]");
  });
});

describe("criterion 15: tailor.txt, company and school names (section 4)", () => {
  it("the old blanket rule for companies is gone", () => {
    expect(tailorPrompt).not.toMatch(/names of people, companies, products and technologies stay as they are/i);
  });
  it("people, products and technologies keep the old rule", () => {
    expect(tailorPrompt).toMatch(/names of people, products and technologies stay as they are written in the original/i);
  });
  it("company and school names: the official name only when known, otherwise readable without invented meaning (Hanyu Pinyin, legal suffix translated)", () => {
    expect(tailorPrompt).toMatch(/official/i);
    expect(tailorPrompt).toMatch(/Hanyu Pinyin/i);
    expect(tailorPrompt).toMatch(/Co\.?, Ltd/);
    expect(tailorPrompt).toMatch(/only if you know|only when you know|if you know/i);
    expect(tailorPrompt).toMatch(/invent/i);
  });
});

describe("the one module", () => {
  it("tailor.ts and match.ts mask through ./mask.ts and build no masked text themselves", () => {
    for (const src of [tailorSrc, matchSrc]) {
      expect(src).toMatch(/from "\.\/mask\.ts"/);
      expect(src).toMatch(/maskInputs/);
      expect(src).toMatch(/unmaskOutput/);
    }
  });
});

// criterion 4 (grep part): no innerHTML in the new code.
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
describe("criterion 4: no innerHTML and no dangerouslySetInnerHTML in the new files", () => {
  it("src/ai/mask.ts and every mask file under src/features and src/ai", () => {
    const files = [...walk("src/ai"), ...walk("src/features")].filter((p) => /mask/i.test(p) && /\.(ts|tsx)$/.test(p));
    expect(files.some((p) => p.endsWith("ai/mask.ts"))).toBe(true);
    expect(files.length).toBeGreaterThanOrEqual(2); // the module and at least one UI file with "mask" in its name
    for (const p of files) {
      const s = readFileSync(p, "utf8");
      expect(s, p).not.toMatch(/innerHTML/);
      expect(s, p).not.toMatch(/dangerouslySetInnerHTML/);
    }
  });
});
