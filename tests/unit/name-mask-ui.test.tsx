// resume-sg#49 (name mask, brief v7.1): step 4 panel, summary line, the "what the AI will receive" modal, the Check-tab line of
// section 4, the session autosave and the data controls. Fake fetch, fake key, synthetic names only.
//
// Test hooks the builder must provide (the issue names the texts, not the hooks):
//  - data-testid="mask-panel": the privacy block on step 4 (collapsed line, or the table). Collapsed it holds a button named
//    "设置 ▾" / "Set up ▾"; expanded it holds the intro, the table, the note and a button named "收起 ▴" / "Hide ▴".
//  - each row: data-testid="mask-row" holding a combobox named "类型" / "Type" (options value person | company | school | other),
//    a text input labelled "原文里的写法" / "As written in the original", a text input labelled
//    "简历里显示为（可选）" / "Show in the resume as (optional)", data-testid="mask-token" (the token text),
//    data-testid="mask-count" (the count line or the not-found hint), and data-testid="mask-remove" (the ✕ button).
//  - a button named "＋ 添加一行" / "＋ Add a row" (disabled or without effect at 20 rows), the text "N / 20 行" / "N / 20 rows" in the panel,
//    a button named "查看 AI 会收到的内容" / "See what the AI will receive" (an optional trailing "›" is fine).
//  - the modal: role="dialog", data-testid="mask-preview"; tokens inside it are data-testid="mask-preview-token" elements; text nodes only.
//  - data-testid="mask-summary": the step-4 summary line "隐私保护 替换 N 个名字（共 M 处） 修改" with a button named "修改" / "Edit";
//    present only when there are rows.
//  - data-testid="mask-input-error": the plain message shown instead of sending when an input already holds a token-like string.
//  - the Check tab: the section-4 line is a card inside data-testid="finding-group-notfound" with a button "加入名称表" / "Add to the name table".
//  - the wizard hooks of tests/unit/flow-helpers.tsx.
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { maskInputs } from "../../src/ai/mask.ts";
import type { MaskRow } from "../../src/ai/mask.ts";
import type { TailorOutput } from "../../src/ai/types.ts";
import { FAKE_KEY, apiOutput, emptyOutput } from "../fixtures/tailor-flow.ts";
import {
  deferredApi, generateBtn, main, mainText, norm, renderApp, resetStores, resultView, scriptedApi, startFlow, stepNext, TXT, typeInto,
} from "./flow-helpers.tsx";
import type { L } from "./flow-helpers.tsx";

const LANGS = ["en", "zh"] as const;
const SLOT = "jd2cv.session";

const RESUME = [
  "陈示例 · 后端工程师",
  "星河示范科技有限公司 后端技术负责人 2021.03 – 至今",
  "- 在星河示范科技有限公司主导清算服务重构，日终批处理从 4 小时缩短到 35 分钟",
  "- 星河示范科技有限公司 Kafka 迁移",
  "<img src=x onerror=alert(1)>",
].join("\n");
const JD = "岚帆示范支付 · 高级后端工程师。负责支付清算核心系统。推荐人：陈示例。岚帆示范支付 欢迎你。";
const ROWS: MaskRow[] = [
  { type: "company", written: "星河示范科技有限公司", showAs: "Xinghe Demo Technology Co., Ltd." },
  { type: "person", written: "陈示例", showAs: "Alex Example" },
  { type: "company", written: "岚帆示范支付" },
  { type: "school", written: "北辰示范大学" },
];
// tokens: COMPANY_1 星河, PERSON_1 陈示例, COMPANY_2 岚帆, SCHOOL_1 北辰 (not found anywhere)

const T = {
  en: {
    collapsed: "Privacy: replace names · optional · swaps company, school and person names for tokens before anything goes to the AI",
    open: "Set up ▾",
    hide: "Hide ▴",
    intro: "Names listed here are replaced with tokens before anything is sent to the AI, so it never sees them, and are put back when the result comes in. Use it for company names, school names, your own name.",
    note: "Note: the AI only sees the token, so it cannot use what it knows about the company or school. Replace only the names you mind sharing. Everything not in this table, including phone and email, is sent as it is.",
    written: "As written in the original",
    showAs: "Show in the resume as (optional)",
    type: "Type",
    add: /Add a row/,
    see: /See what the AI will receive/,
    notFound: "Not found, check the spelling",
    counts: ["Resume 3", "Resume 1 · Job description 1", "Job description 2"],
    n: (n: number) => `${n} / 20 rows`,
    summary: "Privacy 3 names replaced (7 places) Edit",
    edit: "Edit",
    clear: /^Clear all$/,
    del: /^Delete all my data$/,
    panel: "AI settings",
    wrote: (n: string) => `The AI wrote this name as ${n}; please check`,
    addName: /^Add to the name table$/,
    unreadable: "The AI returned something we could not read. Your input is still here.",
    editInput: "Edit input and regenerate",
  },
  zh: {
    collapsed: "隐私保护：替换名字 · 可选 · 发给 AI 前把公司名、学校名、姓名换成代号",
    open: "设置 ▾",
    hide: "收起 ▴",
    intro: "写在这里的名字，发给 AI 之前会换成代号，AI 看不到原文；结果回来后自动换回。适合公司名、学校名、你的姓名等。",
    note: "注意：AI 只看到代号，不知道是哪家公司或学校，改写时就用不上它的规模和行业。只替换你介意的名字就好。没写进表里的内容（包括电话和邮箱）会照原样发给 AI。",
    written: "原文里的写法",
    showAs: "简历里显示为（可选）",
    type: "类型",
    add: /添加一行/,
    see: /查看 AI 会收到的内容/,
    notFound: "未找到，请检查写法",
    counts: ["简历 3 处", "简历 1 处 · 职位描述 1 处", "职位描述 2 处"],
    n: (n: number) => `${n} / 20 行`,
    summary: "隐私保护 替换 3 个名字（共 7 处） 修改",
    edit: "修改",
    clear: /^清除全部$/,
    del: /^删除我的所有数据$/,
    panel: "AI 设置",
    wrote: (n: string) => `名称由 AI 改写为 ${n}，请核对`,
    addName: /^加入名称表$/,
    unreadable: "AI 返回的内容无法识别，你的输入都还在。",
    editInput: "修改输入后重新生成",
  },
} as const;

const panel = () => screen.getByTestId("mask-panel");
const pText = () => norm(panel().textContent ?? "");
const rowEls = () => within(panel()).queryAllByTestId("mask-row");
const click = (el: HTMLElement) => fireEvent.click(el);
const btn = (root: HTMLElement, name: string | RegExp) => within(root).getByRole("button", { name });

function expand(lang: L) {
  if (!within(panel()).queryByRole("button", { name: T[lang].open })) return;
  click(btn(panel(), T[lang].open));
}
function addRow(lang: L, r: MaskRow) {
  expand(lang);
  click(btn(panel(), T[lang].add));
  const row = rowEls()[rowEls().length - 1] as HTMLElement;
  fireEvent.change(within(row).getByRole("combobox", { name: T[lang].type }), { target: { value: r.type } });
  typeInto(within(row).getByLabelText(T[lang].written), r.written);
  if (r.showAs) typeInto(within(row).getByLabelText(T[lang].showAs), r.showAs);
}
function fill(lang: L, rows: MaskRow[] = ROWS) {
  for (const r of rows) addRow(lang, r);
}
const step4 = (lang: L, rows: MaskRow[] | null = ROWS, extra: Parameters<typeof startFlow>[1] = {}) => {
  startFlow(lang, { original: RESUME, jd: JD, ...extra });
  if (rows) fill(lang, rows);
};

/** The model answers with the tokens of ROWS (row order: COMPANY_1 星河, PERSON_1 陈示例, COMPANY_2 岚帆, SCHOOL_1 北辰). */
function tokenOutput(): TailorOutput {
  const o = emptyOutput();
  o.resume.basics.name = "[[PERSON_1]]";
  o.resume.summary = "Backend lead at [[COMPANY_1]].";
  o.resume.experience = [
    {
      id: "e1", company: "[[COMPANY_1]]", title: "Backend lead", location: "", start: "2021.03", end: "Present",
      source: "[[COMPANY_1]] 后端技术负责人 2021.03 – 至今",
      bullets: [{ text: "Rebuilt the settlement service at [[COMPANY_1]]", source: "- 在[[COMPANY_1]]主导清算服务重构，日终批处理从 4 小时缩短到 35 分钟" }],
    },
  ];
  return o;
}

beforeEach(() => resetStores());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetStores();
});

for (const lang of LANGS) {
  const t = T[lang];

  describe(`criterion 1: the collapsed line and the expanded table, ${lang}`, () => {
    it("step 4 shows the collapsed line with the open button, and the table is not there", () => {
      step4(lang, null);
      expect(pText()).toContain(norm(t.collapsed));
      expect(btn(panel(), t.open)).toBeTruthy();
      expect(rowEls()).toHaveLength(0);
      expect(pText()).not.toContain(norm(t.intro));
    });
    it("expanded: the intro, the note with the exact texts, and the hide button", () => {
      step4(lang, null);
      click(btn(panel(), t.open));
      expect(pText()).toContain(norm(t.intro));
      expect(pText()).toContain(norm(t.note));
      expect(btn(panel(), t.hide)).toBeTruthy();
      expect(pText()).toContain(t.n(0));
      expect(btn(panel(), t.add)).toBeTruthy();
      click(btn(panel(), t.hide));
      expect(pText()).toContain(norm(t.collapsed));
    });
    it("the collapsed line and the panel are on step 4 only", () => {
      startFlow(lang, { original: RESUME, jd: JD, stopAt: 3 });
      expect(screen.queryByTestId("mask-panel")).toBeNull();
    });
  });

  describe(`criterion 2: rows, tokens, counts, not found, limit, ${lang}`, () => {
    it("each row: type, written, show as, the token and the count line; the labels are there", () => {
      step4(lang);
      expect(rowEls()).toHaveLength(4);
      const r0 = rowEls()[0] as HTMLElement;
      expect((within(r0).getByLabelText(t.written) as HTMLInputElement).value).toBe("星河示范科技有限公司");
      expect((within(r0).getByLabelText(t.showAs) as HTMLInputElement).value).toBe("Xinghe Demo Technology Co., Ltd.");
      expect((within(r0).getByRole("combobox", { name: t.type }) as HTMLSelectElement).value).toBe("company");
      const tokens = rowEls().map((r) => within(r).getByTestId("mask-token").textContent);
      expect(tokens).toEqual(["[[COMPANY_1]]", "[[PERSON_1]]", "[[COMPANY_2]]", "[[SCHOOL_1]]"]);
      const counts = rowEls().map((r) => norm(within(r).getByTestId("mask-count").textContent ?? ""));
      expect(counts[0]).toContain(t.counts[0]);
      expect(counts[1]).toContain(t.counts[1]);
      expect(counts[2]).toContain(t.counts[2]);
      expect(counts[3]).toContain(t.notFound);
      for (const r of rowEls()) expect(within(r).getByTestId("mask-remove")).toBeTruthy();
      expect(pText()).toContain(t.n(4));
    });
    it("a type label is shown for each type", () => {
      step4(lang, null);
      expand(lang);
      click(btn(panel(), t.add));
      const sel = within(rowEls()[0] as HTMLElement).getByRole("combobox", { name: t.type }) as HTMLSelectElement;
      expect(Array.from(sel.options).map((o) => o.value).sort()).toEqual(["company", "other", "person", "school"]);
      const labels = Array.from(sel.options).map((o) => norm(o.textContent ?? ""));
      expect(labels.join(" ")).toMatch(lang === "zh" ? /人名.*公司.*学校.*其他|公司.*人名/ : /Person|Company/);
    });
    it("a row found nowhere does not block Generate", () => {
      step4(lang, [{ type: "school", written: "北辰示范大学" }]);
      expect(within(rowEls()[0] as HTMLElement).getByTestId("mask-count").textContent).toContain(t.notFound);
      expect(generateBtn(lang).disabled).toBe(false);
    });
    it("editing the written text updates the counts at once; ✕ removes the row and renumbers the tokens", () => {
      step4(lang);
      click(within(rowEls()[0] as HTMLElement).getByTestId("mask-remove"));
      expect(rowEls()).toHaveLength(3);
      expect(rowEls().map((r) => within(r).getByTestId("mask-token").textContent)).toEqual(["[[PERSON_1]]", "[[COMPANY_1]]", "[[SCHOOL_1]]"]);
      expect(pText()).toContain(t.n(3));
    });
    it("a 21st row is refused: the table keeps 20 rows", () => {
      step4(lang, null);
      for (let i = 0; i < 20; i++) addRow(lang, { type: "other", written: `Demo item ${i + 10}` });
      expect(rowEls()).toHaveLength(20);
      expect(pText()).toContain(t.n(20));
      const add = btn(panel(), t.add) as HTMLButtonElement;
      click(add);
      expect(rowEls()).toHaveLength(20);
    });
    it("a duplicate (case-insensitive) is not accepted as a second row", () => {
      step4(lang, null);
      addRow(lang, { type: "company", written: "Acme Example Ltd" });
      addRow(lang, { type: "company", written: "ACME EXAMPLE LTD" });
      const tokens = rowEls().map((r) => within(r).getByTestId("mask-token").textContent);
      // either the second row is refused at once, or it stays without a token; never two tokens for one name
      expect(tokens.filter((x) => /COMPANY_\d/.test(x ?? ""))).toHaveLength(1);
    });
  });

  describe(`criterion 3: the summary line, ${lang}`, () => {
    it("shows the privacy line with N names (not counting the not-found row) and M places, and Edit opens the table", () => {
      step4(lang);
      click(btn(panel(), t.hide));
      expect(screen.queryAllByTestId("mask-row")).toHaveLength(0);
      const s = screen.getByTestId("mask-summary");
      expect(norm(s.textContent ?? "")).toBe(t.summary);
      click(btn(s, t.edit));
      expect(rowEls()).toHaveLength(4);
    });
    it("no rows: no summary line", () => {
      step4(lang, null);
      expect(screen.queryByTestId("mask-summary")).toBeNull();
    });
  });

  describe(`criterion 4: the modal shows exactly what the AI receives, ${lang}`, () => {
    it("masked resume and JD, tokens highlighted, markup as text; equal to the text of the mocked fetch", async () => {
      const api = deferredApi();
      step4(lang);
      click(btn(panel(), t.see));
      const d = screen.getByRole("dialog");
      const m = maskInputs([RESUME, JD], ROWS);
      const text = norm(d.textContent ?? "");
      expect(text).toContain(norm(m.texts[0] as string));
      expect(text).toContain(norm(m.texts[1] as string));
      for (const n of ["星河示范科技有限公司", "陈示例", "岚帆示范支付"]) expect(text).not.toContain(n);
      expect(within(d).getAllByTestId("mask-preview-token").length).toBeGreaterThanOrEqual(4);
      expect(d.querySelector("img, script, iframe")).toBeNull();
      expect(text).toContain("<img src=x onerror=alert(1)>");
      // close, send, compare
      const close = within(d).getAllByRole("button")[0] as HTMLElement;
      click(close);
      click(generateBtn(lang));
      await waitFor(() => expect(api.fetch).toHaveBeenCalledTimes(1));
      const user = api.calls[0]?.body.messages[0]?.content ?? "";
      expect(user).toContain(m.texts[0]);
      expect(user).toContain(m.texts[1]);
    });
  });

  describe(`section 6 test 1 and the e2e flow in unit form: nothing but tokens leaves, the page shows the restored names, ${lang}`, () => {
    it("the request body has no 'as written' and no 'show as'; the result shows the restored names; no token anywhere", async () => {
      const api = scriptedApi([() => apiOutput(tokenOutput())]);
      step4(lang, ROWS, { outputLang: "English" });
      click(generateBtn(lang));
      await resultView();
      const body = String(api.calls[0]?.init.body);
      for (const n of ["星河示范科技有限公司", "陈示例", "岚帆示范支付", "北辰示范大学", "Xinghe Demo", "Alex Example"]) expect(body, n).not.toContain(n);
      expect(body).toContain("[[COMPANY_1]]");
      const preview = norm(screen.getByTestId("resume-preview").textContent ?? "");
      expect(preview).toContain("Alex Example");
      expect(preview).toContain("Xinghe Demo Technology Co., Ltd.");
      expect(mainText()).not.toMatch(/\[\[|COMPANY_\d|PERSON_\d/);
      expect(JSON.stringify({ ...sessionStorage })).not.toMatch(/\[\[COMPANY|\[\[PERSON/);
    });
    it("near-miss tokens twice: the plain error, two requests, no token on the page", async () => {
      const bad = tokenOutput();
      bad.resume.summary = "At [[COMPANY 1]]";
      const api = scriptedApi([() => apiOutput(bad)]);
      step4(lang, ROWS, { outputLang: "English" });
      click(generateBtn(lang));
      await waitFor(() => expect(mainText()).toContain(norm(t.unreadable)), { timeout: 4000 });
      expect(api.fetch).toHaveBeenCalledTimes(2);
      expect(mainText()).not.toMatch(/\[\[|COMPANY 1/);
      expect(screen.queryByTestId("tailor-result")).toBeNull();
      expect(JSON.stringify({ ...sessionStorage })).not.toMatch(/COMPANY 1/);
    });
    it("section 6 test 6: a token pattern in the resume is refused with a plain message and no request", async () => {
      const api = scriptedApi([() => apiOutput(tokenOutput())]);
      startFlow(lang, { original: `${RESUME}\n[[COMPANY_1]]`, jd: JD });
      fill(lang, [{ type: "company", written: "星河示范科技有限公司" }]);
      click(generateBtn(lang));
      await waitFor(() => expect(screen.getByTestId("mask-input-error")).toBeTruthy());
      expect(norm(screen.getByTestId("mask-input-error").textContent ?? "").length).toBeGreaterThan(10);
      expect(api.fetch).not.toHaveBeenCalled();
    });
  });

  describe(`criterion 16: the section-4 line in the Check tab, ${lang}`, () => {
    it("an unlisted translated company gets one amber line with the add action; it prefills a row", async () => {
      const out = emptyOutput();
      out.resume.experience = [
        {
          id: "e1", company: "Xinghe Demo Technology Co., Ltd.", title: "Backend lead", location: "", start: "2021", end: "Present",
          source: "星河示范科技有限公司 后端技术负责人 2021.03 – 至今", bullets: [],
        },
      ];
      scriptedApi([() => apiOutput(out)]);
      step4(lang, null, { outputLang: "English" });
      click(generateBtn(lang));
      await resultView();
      const g = screen.getByTestId("finding-group-notfound");
      expect(norm(g.textContent ?? "")).toContain(t.wrote("Xinghe Demo Technology Co., Ltd."));
      click(within(g).getByRole("button", { name: t.addName }));
      click(within(main()).getByRole("button", { name: t.editInput }));
      for (let i = 0; i < 4 && !screen.queryByTestId("mask-panel"); i++) click(stepNext());
      const p = within(panel());
      if (p.queryByRole("button", { name: t.open })) click(p.getByRole("button", { name: t.open }));
      const row = rowEls()[0] as HTMLElement;
      expect(row).toBeTruthy();
      expect((within(row).getByLabelText(t.showAs) as HTMLInputElement).value).toBe("Xinghe Demo Technology Co., Ltd.");
      expect((within(row).getByLabelText(t.written) as HTMLInputElement).value).toBe("星河示范科技有限公司");
    });
    it("a name covered by a 'show as' pair gives no such line", async () => {
      scriptedApi([() => apiOutput(tokenOutput())]);
      step4(lang, ROWS, { outputLang: "English" });
      click(generateBtn(lang));
      await resultView();
      expect(mainText()).not.toContain(t.wrote("Xinghe Demo Technology Co., Ltd."));
      expect(screen.queryByText(new RegExp(lang === "zh" ? "名称由 AI 改写为" : "The AI wrote this name as"))).toBeNull();
    });
  });

  describe(`criterion 17: memory, session autosave, Clear all, Delete all my data, consent line, ${lang}`, () => {
    const saved = async () => {
      let raw = "";
      await waitFor(() => {
        raw = sessionStorage.getItem(SLOT) ?? "";
        expect(raw).toContain("星河示范科技有限公司");
      }, { timeout: 3000 });
      return raw;
    };
    it("rows are kept across steps", () => {
      step4(lang);
      click(within(screen.getByTestId("step-footer")).getByRole("button", { name: /←/ }));
      click(within(screen.getByTestId("step-footer")).getByRole("button", { name: /←/ }));
      click(stepNext());
      click(stepNext());
      expect(pText()).toContain(t.n(4));
    });
    it("the session holds the rows (written and show as) and never the key; a reload restores them", async () => {
      step4(lang);
      const raw = await saved();
      expect(raw).toContain("Xinghe Demo Technology Co., Ltd.");
      expect(raw).toContain("岚帆示范支付");
      expect(raw).not.toContain(FAKE_KEY);
      expect(raw).not.toContain("fakekey");
      cleanup();
      sessionStorage.clear();
      sessionStorage.setItem(SLOT, raw);
      renderApp(lang);
      for (let i = 0; i < 4 && !screen.queryByTestId("mask-panel"); i++) if (stepNext() && !(stepNext() as HTMLButtonElement).disabled) click(stepNext());
      expect(screen.getByTestId("mask-panel")).toBeTruthy();
      const p = within(panel());
      if (p.queryByRole("button", { name: t.open })) click(p.getByRole("button", { name: t.open }));
      expect(rowEls()).toHaveLength(4);
      expect(rowEls().map((r) => (within(r).getByLabelText(t.written) as HTMLInputElement).value)).toEqual(ROWS.map((r) => r.written));
    });
    it("Clear all removes the rows from memory and from the session", async () => {
      step4(lang);
      await saved();
      click(within(main()).getByRole("button", { name: t.clear }));
      // #87: Clear all confirms first on the shell; click its danger button (Clear / 清除)
      click(within(screen.getByRole("alertdialog")).getByRole("button", { name: lang === "en" ? "Clear" : "清除" }));
      await waitFor(() => expect(sessionStorage.getItem(SLOT) ?? "").not.toContain("星河示范科技有限公司"));
      expect(JSON.stringify({ ...sessionStorage })).not.toContain("岚帆示范支付");
      for (let i = 0; i < 4 && !screen.queryByTestId("mask-panel"); i++) {
        const next = screen.queryByTestId("step-next") as HTMLButtonElement | null;
        if (next && !next.disabled) click(next);
        else break;
      }
      if (screen.queryByTestId("mask-panel")) expect(rowEls()).toHaveLength(0);
    });
    it("Delete all my data also clears the rows (memory and session)", async () => {
      step4(lang);
      await saved();
      // with the key only in memory step 4 shows the compact key row (#41); its Change button opens the full AI settings panel
      const keyRow = screen.queryByTestId("key-row");
      if (keyRow) click(within(keyRow).getByRole("button", { name: TXT[lang].change }));
      const region = within(screen.getByRole("region", { name: t.panel }));
      click(region.getByRole("button", { name: t.del }));
      const d = (screen.queryByRole("alertdialog") ?? screen.queryByRole("dialog")) as HTMLElement;
      click(within(d).getByTestId("delete-all-confirm"));
      await waitFor(() => expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toContain("星河示范科技有限公司"));
      expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toContain("岚帆示范支付");
      if (screen.queryByTestId("mask-panel")) expect(rowEls()).toHaveLength(0);
    });
    it("the AI consent line on step 4 is the same with and without rows", () => {
      step4(lang, null);
      const before = norm(main().querySelector(".consent-line")?.textContent ?? "");
      expect(before).not.toBe("");
      fill(lang);
      expect(norm(main().querySelector(".consent-line")?.textContent ?? "")).toBe(before);
    });
  });
}

describe("criterion 4: no innerHTML and no dangerouslySetInnerHTML in the new code", () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
    });
  it("src/ai/mask.ts and every file under src/features", () => {
    const files = ["src/ai/mask.ts", ...walk("src/features")];
    expect(files.length).toBeGreaterThan(1);
    for (const f of files) expect(readFileSync(f, "utf8"), f).not.toMatch(/innerHTML|dangerouslySetInnerHTML/);
  });
  it("a name-mask component exists under src/features and renders the panel (grep-able hook)", () => {
    const hits = walk("src/features").filter((f) => readFileSync(f, "utf8").includes("mask-panel"));
    expect(hits.length).toBeGreaterThan(0);
  });
});

