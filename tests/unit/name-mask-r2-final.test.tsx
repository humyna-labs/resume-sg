// resume-sg#85 criterion 5: the final check before every send, fail closed. The masking of one row is stubbed so that the
// name is left in the text; the check must then stop the request. en and zh page messages included. Synthetic data only.
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MaskRow } from "../../src/ai/mask.ts";
import { runMatch } from "../../src/ai/match.ts";
import { runTailor } from "../../src/ai/tailor.ts";
import { sseResponse } from "../fixtures/sse.ts";
import { MODEL, MSG, seedSession } from "../fixtures/name-mask-r2.ts";
import { validMatch, matchResponse } from "../fixtures/match.ts";
import { FAKE_KEY, apiOutput, emptyOutput } from "../fixtures/tailor-flow.ts";
import { generateBtn, main, norm, renderApp, resetStores, resultView, scriptedApi, startFlow, typeInto, withKey } from "./flow-helpers.tsx";
import type { L } from "./flow-helpers.tsx";

// `skip` is the index of the row whose masking is switched off (null: the real masking).
const state = vi.hoisted(() => ({ skip: null as number | null }));
vi.mock("../../src/ai/mask.ts", async (orig) => {
  const actual = await orig<typeof import("../../src/ai/mask.ts")>();
  return {
    ...actual,
    maskInputs: (texts: string[], rows: MaskRow[]) => {
      if (state.skip === null) return actual.maskInputs(texts, rows);
      const dummy = rows.map((r, i) => (i === state.skip ? { ...r, written: "\u0001never\u0001" } : r));
      const res = actual.maskInputs(texts, dummy);
      const map = { ...res.map };
      res.tokens.forEach((tok, i) => void (map[tok] = rows[i] as MaskRow));
      return { ...res, map, rows };
    },
  };
});

beforeEach(() => {
  state.skip = null;
  resetStores();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  state.skip = null;
  resetStores();
});

const reply = (text: string) => {
  const f = vi.fn(async () => sseResponse({ text }));
  vi.stubGlobal("fetch", f);
  return f;
};
const OTHER: MaskRow = { type: "company", written: "Zeta Demo" };
// [text holding the name, the row as written]
const LEFT: [string, string][] = [
  ["任职Acme公司", "Acme"],
  ["Ａｃｍｅ hires", "Acme"],
  ["ACME hires", "Acme"],
  ["Acme Pte\nLtd", "Acme Pte Ltd"],
  ["José Lee", "José"],
  ["Acme公司", "Ａｃｍｅ"],
  ["（Acme）", "Acme"],
];

describe("criterion 5: a leftover stops the request (module level)", () => {
  it.each(LEFT)("tailor: %j left in the resume, row %j: nothing is sent", async (text, written) => {
    const f = reply(JSON.stringify(emptyOutput()));
    state.skip = 1;
    await expect(
      runTailor({ original: `a ${text} b`, jd: "jd text", lang: "en", mode: "balanced", key: FAKE_KEY, model: MODEL, rows: [OTHER, { type: "company", written }] }),
    ).rejects.toThrow();
    expect(f).not.toHaveBeenCalled();
  });
  it.each(LEFT)("match: %j left in the JD, row %j: nothing is sent", async (text, written) => {
    const f = reply(JSON.stringify(validMatch()));
    state.skip = 1;
    await expect(
      runMatch({ original: "resume text", jd: `a ${text} b`, lang: "en", key: FAKE_KEY, model: MODEL, rows: [OTHER, { type: "company", written }] }),
    ).rejects.toThrow();
    expect(f).not.toHaveBeenCalled();
  });
  it("a name inside a longer Latin word is not a leftover, even with the masking off", async () => {
    const f = reply(JSON.stringify(emptyOutput()));
    state.skip = 0;
    await runTailor({ original: "Annual report", jd: "jd text", lang: "en", mode: "balanced", key: FAKE_KEY, model: MODEL, rows: [{ type: "person", written: "Ann" }] });
    expect(f).toHaveBeenCalledTimes(1);
  });
});

const RESUME = "陈示例 · 后端工程师\n岚帆示范支付 后端负责人 2021 – 至今";
const JD = "岚帆示范支付 招聘高级后端工程师。";
const ROWS: MaskRow[] = [
  { type: "company", written: "岚帆示范支付" },
  { type: "person", written: "陈示例" },
];

for (const lang of ["en", "zh"] as const satisfies readonly L[]) {
  describe(`criterion 5: the page shows why nothing was sent, ${lang}`, () => {
    const addRow = (r: MaskRow) => {
      const panel = screen.getByTestId("mask-panel");
      const open = within(panel).queryByRole("button", { name: lang === "zh" ? "设置 ▾" : "Set up ▾" });
      if (open) fireEvent.click(open);
      fireEvent.click(within(panel).getByRole("button", { name: lang === "zh" ? /添加一行/ : /Add a row/ }));
      const rows = within(panel).getAllByTestId("mask-row");
      const row = rows[rows.length - 1] as HTMLElement;
      fireEvent.change(within(row).getByRole("combobox", { name: lang === "zh" ? "类型" : "Type" }), { target: { value: r.type } });
      typeInto(within(row).getByLabelText(lang === "zh" ? "原文里的写法" : "As written in the original"), r.written);
    };
    it("step 4: Generate with a leftover sends nothing and names the row", async () => {
      const api = scriptedApi([() => apiOutput(emptyOutput())]);
      startFlow(lang, { original: RESUME, jd: JD });
      for (const r of ROWS) addRow(r);
      state.skip = 1; // row 2: 陈示例, which the resume holds
      fireEvent.click(generateBtn(lang));
      await waitFor(() => expect(norm(main().textContent ?? "")).toContain(MSG[lang].notSent(2)));
      expect(api.fetch).not.toHaveBeenCalled();
    });
    it("match analysis: a leftover sends nothing and names the row", async () => {
      withKey();
      seedSession({ rows: ROWS, baseRows: ROWS, original: RESUME, jd: JD });
      const api = scriptedApi([() => matchResponse(validMatch())]);
      renderApp(lang);
      await resultView();
      fireEvent.click(within(main()).getAllByRole("tab").find((x) => /Match analysis|匹配分析/.test(x.textContent ?? "")) as HTMLElement);
      state.skip = 0; // row 1: 岚帆示范支付
      fireEvent.click(within(screen.getByRole("tabpanel")).getByRole("button", { name: lang === "zh" ? /^生成匹配分析$/ : /^Generate match analysis$/ }));
      await waitFor(() => expect(norm(screen.getByRole("tabpanel").textContent ?? "")).toContain(MSG[lang].notSent(1)));
      expect(api.fetch).not.toHaveBeenCalled();
    });
  });
}
