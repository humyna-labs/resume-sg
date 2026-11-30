// resume-sg#20 (example page) criteria 3 to 5, rewritten by resume-sg#89 (ui-example-page, brief v10.1 part E): the
// sticky example bar, the tailor page's stepper, step 5 in the result layout with live check counts. Both languages.
// Synthetic data only. The hooks are listed in tests/unit/example-page-helpers.tsx.
// The "Home" and "navigation" blocks of the old file are unchanged (the Home cases belong to ui-home, #99).
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { checkCounts } from "../../src/examples/checkCounts.ts";
import { SAMPLE_CASES } from "../../src/examples/index.ts";
import { KINDS, T, bar, before, choose, countOf, countText, goStep, main, nodes, norm, panel, setup, cleanPageHooks, viewport } from "./example-page-helpers.tsx";

const CASE = [
  {
    sample: "backend-en",
    marks: ["Java", "Kotlin", "payment", "settlement", "Kafka", "idempotent", "reliability", "mentoring", "AWS", "Kubernetes"],
    chips: { en: [/balanced/i, /english/i], zh: [/均衡/, /英文|English/] },
    name: "Jamie Lin",
    changed: "Headline",
    notIncluded: ["Organised the company hackathon for 60 participants.", "Wrote internal tools for log search."],
    orig: "Maintained the team's wiki and onboarding pages.",
  },
  {
    sample: "growth-zh",
    marks: ["用户增长", "首单转化", "拉新", "召回", "A/B 测试", "SQL", "跨境", "英语"],
    chips: { en: [/results-first/i, /chinese|中文/i], zh: [/突出成果/, /中文/] },
    name: "王小雨",
    changed: "求职意向",
    notIncluded: ["组织部门年会。", "整理用户反馈，每月输出反馈报告。"],
    orig: "负责公司公众号日常更新。",
  },
] as const;

const NAV = { en: { nav: "Example", how: "How it works" }, zh: { nav: "示例", how: "工作原理" } } as const;
const HOME = {
  en: { ex: "See an example ›", how: "How it works ›", badge: "Dates and numbers checked by code", jdT: "Senior Backend Engineer · Payments", cvT: "Jamie Lin · Senior Backend Engineer" },
  zh: { ex: "看个例子 ›", how: "了解工作原理 ›", badge: "日期和数字由代码核对", jdT: "高级后端工程师 · 支付平台", cvT: "林嘉明 · 高级后端工程师" },
} as const;
const textEl = (text: string): HTMLElement => {
  const hits = Array.from(document.body.querySelectorAll<HTMLElement>("*")).filter((e) => norm(e.textContent) === norm(text));
  const hit = hits.at(-1);
  if (!hit) throw new Error(`no element with text: ${text}`);
  return hit;
};

cleanPageHooks();

for (const lang of ["en", "zh"] as const) {
  const t = T[lang];
  const nv = NAV[lang];
  const hm = HOME[lang];

  describe(`navigation, ${lang}`, () => {
    it("desktop: the Example text link is in the header before How it works and goes to #/example", () => {
      setup("#/", lang);
      const banner = screen.getAllByRole("banner")[0] as HTMLElement;
      const links = within(banner).getAllByRole("link");
      const i = links.findIndex((a) => norm(a.textContent) === nv.nav);
      const j = links.findIndex((a) => norm(a.textContent) === nv.how);
      expect(i, "no Example link in the header").toBeGreaterThan(-1);
      expect(links[i]?.getAttribute("href")).toBe("#/example");
      expect(i).toBeLessThan(j);
    });
    it("phone: the menu sheet holds the Example link", () => {
      setup("#/", lang);
      const banner = screen.getAllByRole("banner")[0] as HTMLElement;
      fireEvent.click(banner.querySelector('button[aria-controls="nav-sheet"]') as HTMLElement);
      const sheet = banner.querySelector("#nav-sheet") as HTMLElement;
      const a = within(sheet).getAllByRole("link").find((x) => norm(x.textContent) === nv.nav);
      expect(a?.getAttribute("href")).toBe("#/example");
    });
    it("#/app?sample=1 still shows the app page (the query is not part of the route)", () => {
      setup("#/app?sample=1", lang);
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(lang === "en" ? "Tailor your resume" : "定制你的简历");
    });
  });

  describe(`page #/example, ${lang}`, () => {
    it("one h1, the centred title, then the lead (the step 5 header is not an h1)", () => {
      setup("#/example", lang);
      const h1s = screen.getAllByRole("heading", { level: 1 });
      expect(h1s).toHaveLength(1);
      expect(norm(h1s[0]?.textContent)).toBe(t.title);
      expect(norm(screen.getByRole("heading", { level: 2, name: t.header }).textContent)).toBe(t.header);
      const lead = textEl(t.lead);
      expect(before(h1s[0] as Node, lead)).toBe(true);
      expect(main().textContent).not.toContain(lang === "en" ? "See it work on an example" : "示例人物和公司都是虚构的");
    });

    it("the example bar: the pill, the honesty line, a radiogroup with the two per-language labels (first checked)", () => {
      setup("#/example", lang);
      const b = within(bar());
      expect(norm(b.getByTestId("example-pill").textContent)).toBe(t.pill);
      expect(norm(bar().textContent)).toContain(t.honesty);
      const group = b.getByRole("radiogroup");
      const radios = within(group).getAllByRole("radio");
      expect(radios.map((r) => norm(r.textContent))).toEqual([...t.labels]);
      expect(radios.map((r) => r.getAttribute("aria-checked"))).toEqual(["true", "false"]);
      expect(main().textContent).toContain(CASE[0].name);
      choose(t.labels[1]);
      expect(main().textContent).toContain(CASE[1].name);
      expect(within(bar()).getAllByRole("radio").map((r) => r.getAttribute("aria-checked"))).toEqual(["false", "true"]);
    });

    it("the bar comes before the title; there are no bottom CTAs after the panes", () => {
      setup("#/example", lang);
      expect(before(bar(), screen.getByRole("heading", { level: 1 }))).toBe(true);
      const last = screen.getByTestId("inspector");
      // The site header (outside main) has its own CTA with the same text; only links in main are checked.
      for (const a of within(main()).getAllByRole("link")) {
        const n = norm(a.textContent);
        if (n === t.tryIt || n === t.start) expect(bar().contains(a), `"${n}" must be in the example bar`).toBe(true);
      }
      expect(last).toBeTruthy();
    });

    it("the honesty line is shown once, with the exact text, in the bar", () => {
      setup("#/example", lang);
      const hits = Array.from(document.body.querySelectorAll<HTMLElement>("*")).filter((e) => norm(e.textContent) === norm(t.honesty) && e.children.length === 0);
      expect(hits).toHaveLength(1);
      expect(bar().contains(hits[0] as HTMLElement)).toBe(true);
    });

    it("the stepper: the example pill in front, five steps in order, all done, step 5 current, one aria-current", () => {
      setup("#/example", lang);
      const prog = screen.getByTestId("wizard-progress");
      const pill = within(prog).getByTestId("example-stepper-pill");
      expect(norm(pill.textContent)).toBe(t.stepPill);
      expect(before(pill, nodes()[0] as Node)).toBe(true);
      expect(nodes()).toHaveLength(5);
      nodes().forEach((li, i) => expect(norm(li.textContent)).toContain(t.steps[i] as string));
      expect(nodes().map((x) => x.dataset.state)).toEqual(["done", "done", "done", "done", "current"]);
      expect(prog.querySelectorAll("[aria-current=step]")).toHaveLength(1);
      for (const li of nodes().slice(0, 4)) {
        expect(norm(li.textContent)).toContain("✓");
        expect(li.querySelector("button")).not.toBeNull();
      }
      expect(panel().getAttribute("data-step")).toBe("5");
    });

    it("step 5 by default: the header with the tag and no buttons, the document pane, the inspector with four tabs", () => {
      setup("#/example", lang);
      const head = screen.getByTestId("result-header");
      expect(norm(within(head).getByRole("heading", { level: 2 }).textContent)).toBe(t.header);
      expect(norm(within(head).getByTestId("example-meta-tag").textContent)).toBe(t.tag);
      expect(within(head).queryAllByRole("button")).toHaveLength(0);
      expect(head.closest("[data-testid=example-bar]")).toBeNull();
      expect(screen.getAllByTestId("resume-preview")).toHaveLength(1);
      const tpl = within(screen.getByTestId("tailor-toolbar")).getByRole("radiogroup");
      expect(within(tpl).getAllByRole("radio").map((r) => norm(r.textContent))).toEqual([...t.tpl]);
      const tabs = within(screen.getByTestId("inspector")).getAllByRole("tab");
      expect(tabs.map((x) => norm(x.textContent).replace(/[\d✓\s]+$/, "").trim())).toEqual([...t.tabs]);
      expect(tabs.map((x) => x.getAttribute("aria-selected"))).toEqual(["true", "false", "false", "false"]);
    });

    it("the template switch works (Modern, then Classic)", () => {
      setup("#/example", lang);
      const preview = () => screen.getByTestId("resume-preview");
      fireEvent.click(within(screen.getByTestId("tailor-toolbar")).getByRole("radio", { name: t.tpl[1] }));
      expect(preview().getAttribute("data-template")).toBe("modern");
      fireEvent.click(within(screen.getByTestId("tailor-toolbar")).getByRole("radio", { name: t.tpl[0] }));
      expect(preview().getAttribute("data-template")).toBe("classic");
    });

    it("the purple paper label is on the screen, outside the printed root and outside the paper", () => {
      setup("#/example", lang);
      const label = screen.getByTestId("example-paper-label");
      expect(norm(label.textContent)).toBe(t.paperLabel);
      const root = main().querySelector("[data-print-root]") as HTMLElement;
      expect(root, "no [data-print-root] on the example page").not.toBeNull();
      expect(root.contains(label)).toBe(false);
      expect(label.contains(root)).toBe(false);
      const art = main().querySelector('article[data-template="classic"]') as HTMLElement;
      expect(root.contains(art) || art.contains(root)).toBe(true);
      expect(art.contains(label)).toBe(false);
    });

    SAMPLE_CASES.forEach((c, k) => {
      const cs = CASE[k] as (typeof CASE)[number];
      describe(`case ${k + 1}`, () => {
        const open = () => {
          setup("#/example", lang);
          if (k === 1) choose(t.labels[1]);
        };
        it("step 2: the JD shows each listed key phrase in a mark, read only", () => {
          open();
          goStep(2);
          const marks = Array.from(panel().querySelectorAll("mark")).map((m) => norm(m.textContent).toLowerCase());
          for (const p of cs.marks) expect(marks, p).toContain(p.toLowerCase());
          expect(panel().textContent).toContain(c.jd.split("\n")[0]);
          expect(panel().querySelectorAll("textarea, input, select, [contenteditable]")).toHaveLength(0);
          expect(screen.queryByTestId("inspector")).toBeNull();
        });
        it("steps 1, 3, 4: the original resume, the static chips, the example label, all read only", () => {
          open();
          goStep(1);
          const orig = within(panel()).getByTestId("example-original");
          expect(norm(orig.textContent)).toContain(norm(cs.orig));
          expect(norm(orig.textContent)).toContain(cs.name);
          expect(panel().querySelectorAll("textarea, input, select, [contenteditable]")).toHaveLength(0);
          goStep(3);
          const chips = norm(within(panel()).getByTestId("example-chips").textContent);
          for (const re of cs.chips[lang]) expect(chips).toMatch(re);
          expect(chips).toContain(t.tpl[0]);
          expect(panel().querySelectorAll("textarea, input, select, [role=radio], [contenteditable]")).toHaveLength(0);
          goStep(4);
          expect(norm(panel().textContent)).toContain(t.tag);
          goStep(5);
          expect(screen.getByTestId("result-header")).toBeTruthy();
        });
        it("step 5: Classic with the name, one page, the page count reads 1", () => {
          open();
          goStep(5);
          const tpl = main().querySelectorAll('article[data-template="classic"]');
          expect(tpl).toHaveLength(1);
          expect(tpl[0]?.textContent).toContain(cs.name);
          expect(screen.getByTestId("example-pagecount").textContent).toMatch(/1/);
        });
        it("改动 lists the case's lines; 未放入 lists notIncluded; the capsules equal the lengths", () => {
          open();
          const insp = within(screen.getByTestId("inspector"));
          const changesTab = insp.getByRole("tab", { name: t.changesTab });
          const notInTab = insp.getByRole("tab", { name: t.notInTab });
          expect(changesTab.textContent).toContain(String(c.output.changes.length));
          expect(notInTab.textContent).toContain(String(c.output.notIncluded.length));
          fireEvent.click(changesTab);
          const ch = norm(screen.getByTestId("inspector").querySelector("[role=tabpanel]:not([hidden])")?.textContent);
          for (const x of c.output.changes) expect(ch).toContain(norm(x.what));
          expect(ch).toContain(cs.changed);
          fireEvent.click(notInTab);
          const ni = norm(screen.getByTestId("inspector").querySelector("[role=tabpanel]:not([hidden])")?.textContent);
          for (const s of cs.notIncluded) expect(ni).toContain(norm(s));
        });
        it("匹配 shows the prepared match analysis", () => {
          open();
          fireEvent.click(within(screen.getByTestId("inspector")).getByRole("tab", { name: t.matchTab }));
          const p = norm(screen.getByTestId("inspector").querySelector("[role=tabpanel]:not([hidden])")?.textContent);
          const req = c.match.requirements[0];
          expect(p).toContain(norm(req?.jdQuote));
        });
        it("核对 is selected by default: the green line, per-kind counts equal the count function, the note", () => {
          open();
          const insp = within(screen.getByTestId("inspector"));
          expect(insp.getByRole("tab", { name: t.checkTab }).getAttribute("aria-selected")).toBe("true");
          const line = screen.getByTestId("example-factcheck");
          expect(line.getAttribute("data-tone")).toBe("green");
          if (lang === "zh") expect(norm(line.textContent)).toContain(T.zh.ok);
          const want = checkCounts(c.original, c.output, { outputLang: c.lang });
          for (const [i, kind] of KINDS.entries()) {
            expect(countOf(kind), kind).toEqual(want[kind]);
            if (lang === "zh") expect(norm(screen.getByTestId(`example-count-${kind}`).parentElement?.textContent)).toContain(T.zh.kinds[i] as string);
            expect(countText(kind)).toMatch(/^\d+ ?\/ ?\d+$/);
          }
          const note = norm(screen.getByTestId("example-count-note").textContent);
          expect(note.length).toBeGreaterThan(10);
          if (lang === "zh") expect(note).toBe(T.zh.countNote);
          expect(insp.queryAllByRole("button", { name: /Keep|Remove|Put back|保留|删掉|放回/ })).toHaveLength(0);
        });
        it("the bar's links: Try this example goes to this case's id (and follows the switch), Start tailoring to #/app", () => {
          open();
          const b = within(bar());
          expect(b.getByRole("link", { name: t.tryIt }).getAttribute("href")).toBe(`#/app?sample=${cs.sample}`);
          expect(b.getByRole("link", { name: t.start }).getAttribute("href")).toBe("#/app");
        });
        it("in order: bar (pill, honesty, switch, start, try), title, lead, stepper, result header, document pane, inspector", () => {
          open();
          goStep(5);
          const b = within(bar());
          const seq: Node[] = [
            b.getByTestId("example-pill"),
            textEl(t.honesty),
            b.getByRole("radiogroup"),
            b.getByRole("link", { name: t.start }),
            b.getByRole("link", { name: t.tryIt }),
            screen.getByRole("heading", { level: 1 }),
            textEl(t.lead),
            screen.getByTestId("wizard-progress"),
            screen.getByTestId("result-header"),
            screen.getByTestId("tailor-toolbar"),
            main().querySelector('article[data-template="classic"]') as HTMLElement,
            screen.getByTestId("inspector"),
          ];
          for (let i = 1; i < seq.length; i++) expect(before(seq[i - 1] as Node, seq[i] as Node), `element ${i} follows element ${i - 1}`).toBe(true);
        });
      });
    });

    it("phone (390): the bottom bar with the two links, the top note, and the 4 phone tabs; not at 1440", () => {
      viewport(390);
      setup("#/example", lang);
      const bottom = screen.getByTestId("example-bottom-bar");
      expect(within(bottom).getByRole("link", { name: t.tryIt }).getAttribute("href")).toBe("#/app?sample=backend-en");
      const plain = within(bottom).getAllByRole("link").find((a) => a.getAttribute("href") === "#/app");
      expect(plain, "no plain link to #/app in the bottom bar").toBeTruthy();
      if (lang === "zh") {
        expect(norm(plain?.textContent)).toBe(T.zh.bottomStart);
        expect(norm(document.body.textContent)).toContain(T.zh.phoneNote);
      }
      const names = screen.getAllByRole("tab").map((x) => norm(x.textContent).replace(/[\d✓\s]+$/, "").trim());
      for (const n of t.phoneTabs) expect(names, n).toContain(n);
      expect(screen.getAllByRole("radio").filter((r) => norm(r.textContent).length > 0).length).toBeGreaterThanOrEqual(2);
    });
    it("desktop (1440): no bottom bar and no phone tabs", () => {
      viewport(1440);
      setup("#/example", lang);
      expect(screen.queryByTestId("example-bottom-bar")).toBeNull();
      const names = screen.getAllByRole("tab").map((x) => norm(x.textContent).replace(/[\d✓\s]+$/, "").trim());
      expect(names).not.toContain(t.phoneTabs[0]);
    });
  });

  describe(`Home, ${lang}`, () => {
    it("the hero ghost button is See an example › and links to #/example; How it works › is a text link under the visual", () => {
      setup("#/", lang);
      const m = within(main());
      const ex = m.getByRole("link", { name: hm.ex });
      expect(ex.getAttribute("href")).toBe("#/example");
      expect(ex.className).toMatch(/btn/);
      const how = m.getByRole("link", { name: hm.how });
      expect(how.getAttribute("href")).toBe("#/how-it-works");
      expect(how.className).not.toMatch(/btn-(ghost|primary|secondary)/);
      expect(ex.parentElement?.contains(how)).toBe(false);
      expect(before(textEl(hm.badge), how), "How it works › comes after the hero visual").toBe(true);
    });
    it("the two hero visual cards link to #/example", () => {
      setup("#/", lang);
      for (const s of [hm.jdT, hm.cvT]) {
        const a = textEl(s).closest("a");
        expect(a, `no link around the card of ${s}`).not.toBeNull();
        expect(a?.getAttribute("href")).toBe("#/example");
      }
    });
  });
}
