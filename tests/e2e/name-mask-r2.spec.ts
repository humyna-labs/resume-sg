// resume-sg#85 (e2e): a Latin name next to Han and a full-width name never reach the network; an invalid row blocks Generate.
// Fake key, synthetic names only. Hooks as in tests/unit/name-mask-ui.test.tsx.
import { expect, test } from "@playwright/test";
import { apiBody, emptyOutput } from "../fixtures/tailor-flow.ts";

const API = "https://api.anthropic.com/v1/messages";
const KEY = "sk-ant-fakekey-abcd3f9a";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST, OPTIONS" };
const RESUME = "任职Acme公司，负责支付清算。\nＺｏｅ Example 主导重构。";
const JD = "Senior backend engineer for payments. Acme hiring.";

for (const lang of ["en", "zh"] as const) {
  test.describe(`name mask round 2, ${lang}`, () => {
    test.use({ locale: lang === "en" ? "en-US" : "zh-CN" });

    const open = async (page: import("@playwright/test").Page, bodies: string[]) => {
      await page.route(API, async (route) => {
        const req = route.request();
        if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
        bodies.push(req.postData() ?? "");
        return route.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" }, body: apiBody(JSON.stringify(emptyOutput())) });
      });
      await page.goto("/#/app");
      await page.getByLabel(/^(Your current resume|你的原始简历)/).fill(RESUME);
      await page.getByTestId("step-next").click();
      await page.getByLabel(/^(Job description|职位描述)/).fill(JD);
      await page.getByTestId("step-next").click();
      await page.getByTestId("step-next").click();
      await page.getByLabel(/^Anthropic API key/).fill(KEY);
      const panel = page.getByTestId("mask-panel");
      await panel.getByRole("button", { name: /^(Set up|设置)/ }).click();
    };
    const addRow = async (page: import("@playwright/test").Page, written: string) => {
      const panel = page.getByTestId("mask-panel");
      await panel.getByRole("button", { name: /(Add a row|添加一行)/ }).click();
      await panel.getByTestId("mask-row").last().getByLabel(/^(As written in the original|原文里的写法)/).fill(written);
    };

    test("neither name reaches the network", async ({ page }) => {
      const bodies: string[] = [];
      await open(page, bodies);
      await addRow(page, "Acme");
      await addRow(page, "Zoe Example");
      await page.getByTestId("step-next").click();
      await expect(page.getByTestId("tailor-result")).toBeVisible();
      expect(bodies.length).toBeGreaterThan(0);
      for (const b of bodies) expect(b).not.toMatch(/acme|ａｃｍｅ|zoe example|ｚｏｅ/i);
    });

    test("a one-character row blocks Generate and says why", async ({ page }) => {
      const bodies: string[] = [];
      await open(page, bodies);
      await addRow(page, "Acme");
      await addRow(page, "Z");
      await page.getByTestId("step-next").click({ force: true });
      const msg = lang === "en" ? /Row 2 of the name table is not valid: A single character is easily replaced by mistake; write the full name\. Fix or delete it to continue\./ : /名称表第 2 行无效：单字容易误替换，请填写完整名称。 ?改好或删掉这一行才能继续。/;
      await expect(page.getByRole("main")).toContainText(msg);
      expect(bodies).toHaveLength(0);
    });
  });
}
