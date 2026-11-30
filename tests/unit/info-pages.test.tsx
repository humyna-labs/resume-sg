import { cleanup, render, screen, within } from "@testing-library/react";
import { existsSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/App.tsx";
import * as enMod from "../../src/i18n/en.ts";
import * as zhMod from "../../src/i18n/zh.ts";
import { leafValues, shape } from "./dict-helpers.ts";
import { FAQ, HOW, SESSION_EN, SESSION_ZH } from "./info-pages-fixtures.ts";

type Dict = Record<string, string>;
const pick = (m: Record<string, unknown>, name: string): Dict => (m.default ?? m[name]) as Dict;
const en = pick(enMod, "en");
const zh = pick(zhMod, "zh");

const TAG = { en: "en-US", zh: "zh-CN" } as const;
type L = "en" | "zh";
const norm = (s: string) => s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();

function setup(hash: string, lang: L) {
  vi.spyOn(window.navigator, "language", "get").mockReturnValue(TAG[lang]);
  window.location.hash = hash;
  return render(<App />);
}
const main = () => screen.getByRole("main");
const mainText = () => norm(main().textContent ?? "");

beforeEach(() => {
  window.location.hash = "";
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("criterion 1: FAQ exact text and order", () => {
  for (const lang of ["en", "zh"] as const) {
    it(`every question and answer in order, ${lang}`, () => {
      setup("#/faq", lang);
      const text = mainText();
      let pos = -1;
      for (const qa of FAQ) {
        const q = norm(lang === "en" ? qa.enQ : qa.zhQ);
        const a = norm(lang === "en" ? qa.enA : qa.zhA);
        const qi = text.indexOf(q, pos + 1);
        expect(qi, `question missing or out of order: ${q}`).toBeGreaterThan(pos);
        const ai = text.indexOf(a, qi + q.length);
        expect(ai, `answer missing or out of order: ${a}`).toBeGreaterThanOrEqual(qi + q.length);
        pos = ai;
      }
    });
    it(`each question is a heading, summary or button, ${lang}`, () => {
      setup("#/faq", lang);
      const els = Array.from(main().querySelectorAll("h2, h3, summary, button, [role=button]"));
      const texts = els.map((e) => norm(e.textContent ?? ""));
      for (const qa of FAQ) {
        const q = norm(lang === "en" ? qa.enQ : qa.zhQ);
        expect(
          texts.some((t) => t.includes(q)),
          `no heading/summary/button for: ${q}`,
        ).toBe(true);
      }
    });
    it(`FAQ controls are keyboard reachable, ${lang}`, () => {
      setup("#/faq", lang);
      expect(main().querySelectorAll("[tabindex='-1']").length).toBe(0);
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    });
  }
});

describe("resume-sg#102 criterion 2: How it works (brief v12 section 1)", () => {
  for (const lang of ["en", "zh"] as const) {
    const H = HOW[lang];
    const heading2 = (text: string) => {
      const h = Array.from(main().querySelectorAll("h2")).find((e) => norm(e.textContent ?? "") === norm(text));
      expect(h, `h2 "${text}"`).toBeTruthy();
      return h as HTMLElement;
    };
    it(`h1, subtitle and five ordered steps, ${lang}`, () => {
      setup("#/how-it-works", lang);
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      expect(screen.getByRole("heading", { level: 1 }).textContent?.trim()).toBe(H.h1);
      expect(mainText()).toContain(norm(H.sub));
      const ol = main().querySelector("ol");
      expect(ol).not.toBeNull();
      const items = Array.from(ol?.querySelectorAll(":scope > li") ?? []).map((li) => norm(li.textContent ?? ""));
      expect(items).toHaveLength(5);
      H.steps.forEach(([title, line], i) => {
        const item = items[i] ?? "";
        expect(item).toContain(norm(title));
        expect(item).toContain(norm(line));
        expect(item.indexOf(norm(title))).toBeLessThan(item.indexOf(norm(line)));
      });
    });
    it(`only step 4 carries the key tag, ${lang}`, () => {
      setup("#/how-it-works", lang);
      const items = Array.from(main().querySelector("ol")?.querySelectorAll(":scope > li") ?? []);
      expect(items).toHaveLength(5);
      expect(norm(items[3]?.textContent ?? "")).toContain(H.tag);
      items.forEach((li, i) => {
        if (i !== 3) expect(norm(li.textContent ?? "")).not.toContain(H.tag);
      });
    });
    it(`the no-key hint links to the example, ${lang}`, () => {
      setup("#/how-it-works", lang);
      const hint = H.noKey.slice(0, H.noKey.indexOf(lang === "en" ? " Walk" : "先看") + 1);
      expect(mainText()).toContain(norm(hint));
      const links = within(main()).getAllByRole("link", { name: H.noKeyLink });
      expect(links.length).toBeGreaterThanOrEqual(1);
      for (const a of links) expect(a.getAttribute("href")).toBe("#/example");
    });
    it(`data flow: two nodes, the arrow, the backend line, three facts, ${lang}`, () => {
      setup("#/how-it-works", lang);
      heading2(H.flow.h2);
      const t = mainText();
      for (const s of [H.flow.you, H.flow.youSub, H.flow.ai, H.flow.aiSub, H.flow.none]) expect(t).toContain(norm(s));
      expect(t).toContain("⇄");
      let pos = -1;
      for (const [title, body] of H.facts) {
        const i = t.indexOf(norm(title), pos + 1);
        expect(i, `fact title ${title}`).toBeGreaterThan(pos);
        expect(t.indexOf(norm(body), i)).toBeGreaterThanOrEqual(i);
        pos = i;
      }
      // the old diagram texts are gone
      expect(t).not.toContain(lang === "en" ? "JD2CV server: none" : "JD2CV 服务器：没有");
    });
    it(`AI, code, you: three cards with a small title, a heading and a text, ${lang}`, () => {
      setup("#/how-it-works", lang);
      heading2(H.rolesH2);
      const t = mainText();
      let pos = -1;
      for (const [tag, title, text] of H.roles) {
        const a = t.indexOf(norm(title), pos + 1);
        expect(a, `role heading ${title}`).toBeGreaterThan(pos);
        expect(t.indexOf(norm(text), a)).toBeGreaterThanOrEqual(a);
        expect(t.slice(Math.max(0, a - 40), a)).toContain(norm(tag));
        pos = a;
      }
      // the old "AI does / AI never" cards are gone
      // (not "The AI never": how.fact.3.l legitimately says "The AI never sees the names...")
      for (const h of lang === "en" ? ["The AI does", "What the AI never"] : ["AI 会做", "AI 不会做"])
        expect(t).not.toContain(h);
      expect(main().querySelector(".how-never, [data-how-never]")).toBeNull();
    });
    it(`comparison table: three columns, six rows, ticks in the JD2CV column, footnote, ${lang}`, () => {
      setup("#/how-it-works", lang);
      heading2(H.cmp.h2);
      expect(mainText()).toContain(norm(H.cmp.lead));
      const table = main().querySelector("table");
      expect(table, "a table").not.toBeNull();
      const heads = Array.from(table?.querySelectorAll("thead th") ?? []).map((e) => norm(e.textContent ?? ""));
      expect(heads).toHaveLength(3);
      expect(heads[1]).toBe(norm(H.cmp.colThem));
      expect(heads[2]).toBe(norm(H.cmp.colUs));
      const rows = Array.from(table?.querySelectorAll("tbody tr") ?? []);
      expect(rows).toHaveLength(6);
      H.cmp.rows.forEach(([label, them, us], i) => {
        const cells = Array.from(rows[i]?.children ?? []).map((c) => norm(c.textContent ?? ""));
        expect(cells).toHaveLength(3);
        expect(cells[0]).toBe(norm(label));
        expect(cells[1]).toBe(norm(them));
        expect(cells[2]).toContain(norm(us));
        expect(cells[2]).toContain("✓");
        expect(cells[1]).not.toContain("✓");
      });
      expect(mainText()).toContain(norm(H.cmp.foot));
    });
    it(`closing block: heading, start button to #/app and the example link, ${lang}`, () => {
      setup("#/how-it-works", lang);
      const h = heading2(H.close);
      const block = h.parentElement as HTMLElement;
      expect(block.querySelector('a[href="#/app"]'), "start button").not.toBeNull();
      const ex = block.querySelector('a[href="#/example"]');
      expect(ex, "example link").not.toBeNull();
      expect(norm(ex?.textContent ?? "")).toBe(H.example);
      if (lang === "zh") expect(within(block).getByRole("link", { name: H.start })).toBeTruthy();
    });
    it(`no image of any kind and no illustration file, ${lang}`, () => {
      setup("#/how-it-works", lang);
      expect(main().querySelectorAll("img, svg[role=img]").length).toBe(0);
      expect(main().innerHTML).not.toMatch(/\.svg|how-it-works-(zh|en)/);
    });
    it(`the dictionary holds the single texts as their own entries, ${lang}`, () => {
      const vals = new Set(leafValues(lang === "en" ? en : zh).map(norm));
      const all = [
        H.h1, H.sub, H.tag, H.noKey, H.noKeyLink, H.flow.h2, H.flow.you, H.flow.youSub, H.flow.ai, H.flow.aiSub,
        H.flow.none, H.rolesH2, H.cmp.h2, H.cmp.lead, H.cmp.colThem, H.cmp.colUs, H.cmp.foot, H.close, ...H.steps.flat(),
      ];
      for (const s of all) expect(vals.has(norm(s)), `dictionary entry: ${s}`).toBe(true);
    });
  }
  it("the page source no longer imports the illustrations or the old keys", () => {
    const page = ["src", "pages", "HowItWorks.tsx"].join("/");
    const code = readFileSync(page, "utf8");
    expect(code).not.toMatch(/how-it-works-(zh|en)|\.svg|how\.illustrationAlt|how-illustration/);
    for (const l of ["zh", "en"])
      expect(existsSync(["src", "assets", "illustrations", `how-it-works-${l}.svg`].join("/"))).toBe(false);
  });
});

describe("resume-sg#102 criterion 4: copy fixes on Home, How it works and Privacy", () => {
  const ENTRIES = (d: Dict) => Object.entries(d).filter(([k]) => /^(home|how|privacy)\./.test(k));
  const BAD = {
    zh: [/逐项填写/, /没有(?!后台)服务器/],
    en: [/fill in the form/i, /fill it in/i, /\bno server\b/i],
  };
  for (const [lang, d] of [["zh", zh], ["en", en]] as const) {
    it(`home.*, how.* and privacy.* texts hold no form-filling and no bare "no server", ${lang}`, () => {
      const entries = ENTRIES(d);
      expect(entries.length).toBeGreaterThan(20);
      for (const [k, v] of entries) for (const re of BAD[lang]) expect(v, `${k} matches ${re}`).not.toMatch(re);
    });
    it(`the rendered Home, How it works and Privacy pages hold none of them, ${lang}`, () => {
      for (const h of ["#/", "#/how-it-works", "#/privacy"]) {
        setup(h, lang);
        const t = document.body.textContent ?? "";
        for (const re of BAD[lang]) expect(t, `${h} matches ${re}`).not.toMatch(re);
        cleanup();
      }
    });
  }
  it("home.step.1.body and home.reason.2.body are the new texts", () => {
    expect(zh["home.step.1.body"]).toBe("粘贴原简历全文，中文或英文都可以。");
    expect(en["home.step.1.body"]).toBe("Paste your full resume, in Chinese or English.");
    expect(zh["home.reason.2.body"]).toBe("我们没有后台服务器。简历只在你点 AI 生成时发给 Anthropic；名称表里的名字会先换成代号。");
    expect(en["home.reason.2.body"]).toBe(
      "We have no backend. Your resume goes to Anthropic only when you click an AI action, and names in your name table are replaced first.",
    );
  });
});

describe("criterion 3: Contact", () => {
  const T = {
    en: {
      h1: "Contact us",
      line: "Questions, ideas or a bug? Email us and we will reply as soon as we can.",
      btn: "Send an email",
      include: ["what you did", "what happened", "your browser and device", "a screenshot with personal details hidden"],
      note: "Please do not email your API key or your full resume.",
      faq: "FAQ",
      how: "How it works",
    },
    zh: {
      h1: "联系我们",
      line: "有问题、建议或发现了 bug，都欢迎发邮件告诉我们，我们会尽快回复。",
      btn: "发送邮件",
      include: ["你做了什么", "发生了什么", "浏览器和设备", "截图（请遮住个人信息）"],
      note: "请不要在邮件里发送你的 API key 或完整简历。",
      faq: "常见问题",
      how: "工作原理",
    },
  };
  for (const lang of ["en", "zh"] as const) {
    it(`content, ${lang}`, () => {
      const c = T[lang];
      setup("#/contact", lang);
      expect(screen.getByRole("heading", { level: 1 }).textContent?.trim()).toBe(c.h1);
      const m = within(main());
      expect(m.getByText(c.line)).toBeTruthy();
      expect(m.getByRole("link", { name: c.btn }).getAttribute("href")).toBe(
        "mailto:jd2cv.admin@gmail.com?subject=JD2CV%20feedback",
      );
      expect(mainText()).toContain("jd2cv.admin@gmail.com");
      const t = mainText().toLowerCase();
      for (const i of c.include) expect(t).toContain(i.toLowerCase());
      expect(m.getByText(c.note)).toBeTruthy();
      expect(m.getByRole("link", { name: c.faq }).getAttribute("href")).toBe("#/faq");
      expect(m.getByRole("link", { name: c.how }).getAttribute("href")).toBe("#/how-it-works");
      expect(main().querySelectorAll("form, input, textarea").length).toBe(0);
    });
    it(`the four helpful items are list items, ${lang}`, () => {
      setup("#/contact", lang);
      const lis = Array.from(main().querySelectorAll("li")).map((l) => norm(l.textContent ?? "").toLowerCase());
      for (const i of T[lang].include) expect(lis.some((l) => l.includes(i.toLowerCase()))).toBe(true);
    });
  }
});

describe("criterion 4: Contact page reads CONTACT_EMAIL only", () => {
  it("source references the constant, not a literal address", () => {
    const src = readFileSync("src/pages/Contact.tsx", "utf8");
    expect(src).toMatch(/CONTACT_EMAIL/);
    expect(src).not.toMatch(/jd2cv\.admin@gmail\.com/);
    expect(src).not.toMatch(/example\.com/);
  });
});

describe("criterion 6: Privacy", () => {
  const P = {
    en: [
      "We have no backend, no database, no account system, no analytics and no ads, and we set no cookies.",
      "When you use an AI action, your resume and the job description are sent from your browser to Anthropic with your API key,",
      "Anthropic's privacy policy and terms apply. Names in the name table are replaced with codes first.",
      "Hosting: Cloudflare Pages serves the site files and processes basic request data such as your IP address.",
      "Contact:",
      SESSION_EN,
    ],
    zh: [
      "我们没有后台服务器、没有数据库、没有账号系统、没有统计工具、没有广告，也不设置任何 Cookie。",
      "当你使用 AI 功能时，你的简历和职位描述会连同你的 API key 一起从你的浏览器发送给 Anthropic，适用 Anthropic 的",
      "隐私政策和条款。名称表里的名字会先换成代号。",
      "托管：网站文件由 Cloudflare Pages 提供，它在传输网页时会处理你的 IP 地址等基本信息。",
      "联系方式：",
      SESSION_ZH,
    ],
  };
  for (const lang of ["en", "zh"] as const) {
    it(`text and links, ${lang}`, () => {
      setup("#/privacy", lang);
      const t = mainText();
      for (const s of P[lang]) expect(t).toContain(norm(s));
      const a = main().querySelector('a[href="https://www.anthropic.com/legal/privacy"]');
      expect(a).not.toBeNull();
      const rel = (a?.getAttribute("rel") ?? "").split(/\s+/);
      expect(rel).toContain("noopener");
      expect(rel).toContain("noreferrer");
      expect(main().querySelector('a[href="#/contact"]')).not.toBeNull();
    });
  }
});

describe("resume-sg#31 criterion 7: the session sentence", () => {
  it("the FAQ answer ends with it and a Privacy text ends with it, in both dictionaries", () => {
    for (const [d, s, a] of [[en, SESSION_EN, en["faq.6.a"]], [zh, SESSION_ZH, zh["faq.6.a"]]] as const) {
      expect(norm(a ?? "").endsWith(norm(s))).toBe(true);
      const vals = leafValues(d).map(norm);
      expect(vals.some((v) => v.endsWith(norm(s)) && v.length > norm(s).length), "a Privacy text ends with it").toBe(true);
      expect(vals.filter((v) => v.includes(norm(s))).length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("criterion 7: dictionaries", () => {
  it("never claim data never leaves the browser", () => {
    for (const d of [en, zh]) for (const v of leafValues(d)) expect(v).not.toMatch(/never leaves|不会离开/i);
  });
  it("same keys in en and zh, none empty", () => {
    expect(shape(zh)).toEqual(shape(en));
    for (const d of [en, zh]) for (const v of leafValues(d)) expect(v.trim()).not.toBe("");
  });
  it("rendered info pages never claim it either", () => {
    for (const lang of ["en", "zh"] as const)
      for (const h of ["#/how-it-works", "#/faq", "#/contact", "#/privacy"]) {
        setup(h, lang);
        expect(document.body.textContent ?? "").not.toMatch(/never leaves|不会离开/i);
        cleanup();
      }
  });
  it("FAQ texts live in the dictionaries", () => {
    const enAll = leafValues(en).map(norm).join("\n");
    const zhAll = leafValues(zh).map(norm).join("\n");
    for (const qa of FAQ) {
      expect(enAll).toContain(norm(qa.enQ));
      expect(enAll).toContain(norm(qa.enA));
      expect(zhAll).toContain(norm(qa.zhQ));
      expect(zhAll).toContain(norm(qa.zhA));
    }
  });
});
