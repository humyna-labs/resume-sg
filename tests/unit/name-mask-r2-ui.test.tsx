// resume-sg#85 criteria 6 and 7 at page level: invalid rows block Generate and the match analysis; blank rows do not;
// result.base.rows is saved; the match analysis masks with the union of base rows and current rows. en and zh.
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MaskRow } from "../../src/ai/mask.ts";
import { MSG, SLOT, seedSession } from "../fixtures/name-mask-r2.ts";
import { matchResponse, validMatch } from "../fixtures/match.ts";
import { apiOutput, emptyOutput } from "../fixtures/tailor-flow.ts";
import { generateBtn, main, norm, renderApp, resetStores, resultView, scriptedApi, startFlow, typeInto, withKey } from "./flow-helpers.tsx";
import type { L } from "./flow-helpers.tsx";

beforeEach(() => resetStores());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetStores();
});

const RESUME = "陈示例 · 后端工程师\n星河示范科技有限公司 后端负责人 2021 – 至今\n岚帆示范支付 顾问";
const JD = "岚帆示范支付 招聘高级后端工程师。星河示范科技有限公司 校友欢迎。";
const A: MaskRow = { type: "company", written: "星河示范科技有限公司" };
const B: MaskRow = { type: "person", written: "陈示例" };
const C: MaskRow = { type: "company", written: "岚帆示范支付" };

const T = {
  en: { open: "Set up ▾", add: /Add a row/, type: "Type", written: "As written in the original", gen: /^Generate match analysis$/, tab: /Match analysis/ },
  zh: { open: "设置 ▾", add: /添加一行/, type: "类型", written: "原文里的写法", gen: /^生成匹配分析$/, tab: /匹配分析/ },
} as const;

function addRow(lang: L, written: string, type: MaskRow["type"] = "company") {
  const panel = screen.getByTestId("mask-panel");
  const open = within(panel).queryByRole("button", { name: T[lang].open });
  if (open) fireEvent.click(open);
  fireEvent.click(within(panel).getByRole("button", { name: T[lang].add }));
  const rows = within(panel).getAllByTestId("mask-row");
  const row = rows[rows.length - 1] as HTMLElement;
  fireEvent.change(within(row).getByRole("combobox", { name: T[lang].type }), { target: { value: type } });
  if (written !== "") typeInto(within(row).getByLabelText(T[lang].written), written);
}
const body = (api: ReturnType<typeof scriptedApi>, i = 0) => JSON.stringify(api.calls[i]?.body ?? {});
const openMatchTab = (lang: L) =>
  fireEvent.click(within(main()).getAllByRole("tab").find((x) => T[lang].tab.test(x.textContent ?? "")) as HTMLElement);
const genMatch = (lang: L) => fireEvent.click(within(screen.getByRole("tabpanel")).getByRole("button", { name: T[lang].gen }));
const panelText = () => norm(screen.getByRole("tabpanel").textContent ?? "");

for (const lang of ["en", "zh"] as const satisfies readonly L[]) {
  describe(`criterion 6: invalid rows block step 4, ${lang}`, () => {
    it("a one-character row: nothing is sent, the reason is next to the button", async () => {
      const api = scriptedApi([() => apiOutput(emptyOutput())]);
      startFlow(lang, { original: RESUME, jd: JD });
      addRow(lang, A.written);
      addRow(lang, "陈");
      fireEvent.click(generateBtn(lang));
      await waitFor(() => expect(norm(main().textContent ?? "")).toContain(MSG[lang].invalid(2, MSG[lang].single)));
      expect(api.fetch).not.toHaveBeenCalled();
    });
    it("a duplicate row blocks too", async () => {
      const api = scriptedApi([() => apiOutput(emptyOutput())]);
      startFlow(lang, { original: RESUME, jd: JD });
      addRow(lang, "Acme Example");
      addRow(lang, "ACME EXAMPLE");
      fireEvent.click(generateBtn(lang));
      await waitFor(() => expect(norm(main().textContent ?? "")).toMatch(lang === "zh" ? /名称表第 2 行无效：.+改好或删掉这一行才能继续。/ : /Row 2 of the name table is not valid: .+Fix or delete it to continue\./));
      expect(api.fetch).not.toHaveBeenCalled();
    });
    it("deleting the bad row lets Generate send", async () => {
      const api = scriptedApi([() => apiOutput(emptyOutput())]);
      startFlow(lang, { original: RESUME, jd: JD });
      addRow(lang, A.written);
      addRow(lang, "陈");
      const rows = within(screen.getByTestId("mask-panel")).getAllByTestId("mask-row");
      fireEvent.click(within(rows[1] as HTMLElement).getByTestId("mask-remove"));
      fireEvent.click(generateBtn(lang));
      await resultView();
      expect(api.fetch).toHaveBeenCalledTimes(1);
      expect(norm(main().textContent ?? "")).not.toContain(MSG[lang].invalid(2, MSG[lang].single));
    });
    it("a blank row does not block", async () => {
      const api = scriptedApi([() => apiOutput(emptyOutput())]);
      startFlow(lang, { original: RESUME, jd: JD });
      addRow(lang, A.written);
      addRow(lang, "   ");
      fireEvent.click(generateBtn(lang));
      await resultView();
      expect(api.fetch).toHaveBeenCalledTimes(1);
      expect(body(api)).not.toContain(A.written);
    });
  });

  describe(`criterion 6: invalid rows block the match analysis, ${lang}`, () => {
    it("a one-character row in the table: nothing is sent, the reason is next to the button", async () => {
      withKey();
      seedSession({ rows: [A, { type: "person", written: "陈" }], baseRows: [A], original: RESUME, jd: JD });
      const api = scriptedApi([() => matchResponse(validMatch())]);
      renderApp(lang);
      await resultView();
      openMatchTab(lang);
      genMatch(lang);
      await waitFor(() => expect(panelText()).toContain(MSG[lang].invalid(2, MSG[lang].single)));
      expect(api.fetch).not.toHaveBeenCalled();
    });
    it("a blank row does not block the match analysis", async () => {
      withKey();
      seedSession({ rows: [A, { type: "person", written: "  " }], baseRows: [A], original: RESUME, jd: JD });
      const api = scriptedApi([() => matchResponse(validMatch())]);
      renderApp(lang);
      await resultView();
      openMatchTab(lang);
      genMatch(lang);
      await waitFor(() => expect(api.fetch).toHaveBeenCalledTimes(1));
      expect(body(api)).not.toContain(A.written);
    });
  });

  describe(`criterion 7: result.base.rows and the union, ${lang}`, () => {
    it("the rows used to generate a result are saved as result.base.rows", async () => {
      scriptedApi([() => apiOutput(emptyOutput())]);
      startFlow(lang, { original: RESUME, jd: JD });
      addRow(lang, A.written);
      addRow(lang, B.written, "person");
      fireEvent.click(generateBtn(lang));
      await resultView();
      await waitFor(() => {
        const s = JSON.parse(sessionStorage.getItem(SLOT) ?? "{}") as { result?: { base?: { rows?: MaskRow[] } } };
        expect(s.result?.base?.rows).toEqual([A, B]);
      });
    });
    it("a name removed from the table after the run is still masked in the match analysis, the current rows too", async () => {
      withKey();
      // generated with A and B; since then the user deleted A and B and listed C
      seedSession({ rows: [C], baseRows: [A, B], original: RESUME, jd: JD });
      const api = scriptedApi([() => matchResponse(validMatch())]);
      renderApp(lang);
      await resultView();
      openMatchTab(lang);
      genMatch(lang);
      await waitFor(() => expect(api.fetch).toHaveBeenCalledTimes(1));
      const b = body(api);
      for (const n of [A.written, B.written, C.written]) expect(b, n).not.toContain(n);
      // base rows first: COMPANY_1 星河, PERSON_1 陈示例, then the current row COMPANY_2 岚帆
      expect(b).toContain("[[COMPANY_1]]");
      expect(b).toContain("[[COMPANY_2]]");
      expect(b).toContain("[[PERSON_1]]");
    });
    it("a name in both tables is not added twice (case-insensitive)", async () => {
      withKey();
      seedSession({ rows: [{ type: "company", written: "ACME PAY" }, C], baseRows: [{ type: "company", written: "Acme Pay" }], original: `Acme Pay 工作\n${RESUME}`, jd: JD });
      const api = scriptedApi([() => matchResponse(validMatch())]);
      renderApp(lang);
      await resultView();
      openMatchTab(lang);
      genMatch(lang);
      await waitFor(() => expect(api.fetch).toHaveBeenCalledTimes(1));
      const b = body(api);
      expect(b).not.toMatch(/acme pay/i);
      expect(b).toContain("[[COMPANY_2]]"); // 岚帆: Acme Pay is COMPANY_1, once
      expect(b).not.toContain("[[COMPANY_3]]");
    });
    it("the 20-row limit applies to the table, not to the union", async () => {
      withKey();
      const base = Array.from({ length: 20 }, (_, i) => ({ type: "other" as const, written: `Demo item ${i + 10}` }));
      seedSession({ rows: [A], baseRows: base, original: `${RESUME}\nDemo item 29 and Demo item 10`, jd: JD });
      const api = scriptedApi([() => matchResponse(validMatch())]);
      renderApp(lang);
      await resultView();
      openMatchTab(lang);
      genMatch(lang);
      await waitFor(() => expect(api.fetch).toHaveBeenCalledTimes(1));
      const b = body(api);
      expect(b).not.toContain(A.written);
      expect(b).not.toContain("Demo item 29");
      expect(b).toContain("[[OTHER_20]]");
      expect(panelText()).not.toContain(MSG[lang].twenty);
    });
  });
}
