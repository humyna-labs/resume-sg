import { expect, test, type Page } from "@playwright/test";

// #42 ui-polish (brief v6 sections 5 to 7): header width, contact fallbacks.

const DESKTOP = { width: 1440, height: 900 };
const LANGS = ["en", "zh"] as const;
const LOCALE = { en: "en-US", zh: "zh-CN" } as const;
const EMAIL = "jd2cv.admin@gmail.com";
const NAV = {
  en: { how: "How it works", faq: "FAQ", contact: "Contact", copy: /^Copy address/, copied: /Copied/, gmail: /Write in Gmail/, btn: "Send an email" },
  zh: { how: "工作原理", faq: "常见问题", contact: "联系我们", copy: /^复制邮箱/, copied: /已复制/, gmail: /用 Gmail 网页版写信/, btn: "发送邮件" },
};

const header = (page: Page) => page.getByRole("banner").first();

test.describe("criterion 2: header width at 1440", () => {
  for (const lang of LANGS) {
    test.describe(lang, () => {
      test.use({ locale: LOCALE[lang] });
      test("content box 980 px, centred, links 28 px apart", async ({ page }) => {
        await page.setViewportSize(DESKTOP);
        await page.goto("/#/");
        const h = header(page);
        await expect(h.getByRole("link", { name: NAV[lang].how })).toBeVisible();
        const m = await h.evaluate((root) => {
          const brand = root.querySelector('a[href="#/"]') as HTMLElement;
          const bar = brand.parentElement as HTMLElement;
          const cs = getComputedStyle(bar);
          const r = bar.getBoundingClientRect();
          const left = r.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
          const right = r.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth);
          return { width: right - left, left, right, vw: document.documentElement.clientWidth };
        });
        expect(m.width).toBeCloseTo(980, 0);
        expect(m.left).toBeCloseTo(m.vw - m.right, 0);
        const boxes = [] as { x: number; width: number }[];
        for (const name of [NAV[lang].how, NAV[lang].faq, NAV[lang].contact]) {
          const b = await h.getByRole("link", { name, exact: true }).boundingBox();
          if (!b) throw new Error("no box");
          boxes.push(b);
        }
        for (let i = 1; i < boxes.length; i++) {
          const prev = boxes[i - 1] as { x: number; width: number };
          expect((boxes[i] as { x: number }).x - (prev.x + prev.width)).toBeCloseTo(28, 0);
        }
      });
    });
  }
});

for (const lang of LANGS) {
  const n = NAV[lang];
  test.describe(`criterion 3: contact, ${lang}`, () => {
    test.use({ locale: LOCALE[lang], permissions: ["clipboard-read", "clipboard-write"] });

    test("mailto unchanged, copy writes the address, Gmail link right", async ({ page }) => {
      await page.setViewportSize(DESKTOP);
      await page.goto("/#/contact");
      const main = page.getByRole("main");
      await expect(main.getByRole("link", { name: n.btn })).toHaveAttribute("href", `mailto:${EMAIL}?subject=JD2CV%20feedback`);
      const copy = main.getByRole("button", { name: n.copy });
      await copy.click();
      await expect(copy).toHaveText(n.copied);
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(EMAIL);
      await expect(copy).toHaveText(n.copy, { timeout: 4000 });
      const gmail = main.getByRole("link", { name: n.gmail });
      await expect(gmail).toHaveAttribute("href", `https://mail.google.com/mail/?view=cm&to=${EMAIL}&su=JD2CV%20feedback`);
      await expect(gmail).toHaveAttribute("target", "_blank");
      const rel = ((await gmail.getAttribute("rel")) ?? "").split(/\s+/);
      expect(rel).toContain("noopener");
      expect(rel).toContain("noreferrer");
    });

    test("no request to another origin on load", async ({ page, baseURL }) => {
      const urls: string[] = [];
      page.on("request", (q) => urls.push(q.url()));
      await page.setViewportSize(DESKTOP);
      await page.goto("/#/contact");
      await expect(page.getByRole("main").getByRole("link", { name: n.gmail })).toBeVisible();
      const origin = new URL(baseURL ?? "http://127.0.0.1:4173").origin;
      for (const u of urls) if (!u.startsWith("data:") && !u.startsWith("blob:")) expect(u.startsWith(origin), u).toBe(true);
    });

    test("screenshot at 1440", async ({ page }) => {
      await page.setViewportSize(DESKTOP);
      await page.goto("/#/contact");
      await expect(page.getByRole("main").getByRole("link", { name: n.gmail })).toBeVisible();
      await page.screenshot({ path: `test-results/ui-polish-contact-desktop-${lang}.png`, fullPage: true });
    });
  });
}
