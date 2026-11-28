// resume-sg#49 (e2e): one run with two rows (a company and a person) where the mocked AI echoes the tokens; the page shows the
// restored names and the network log shows neither name. Fake key, synthetic names only.
// Hooks (see tests/unit/name-mask-ui.test.tsx): data-testid="mask-panel", "mask-row", "mask-token", "mask-preview"; the
// panel's open button "设置 ▾" / "Set up ▾", "＋ 添加一行" / "＋ Add a row", labelled inputs "原文里的写法" / "As written in the original" and
// "简历里显示为（可选）" / "Show in the resume as (optional)", a combobox "类型" / "Type".
import { expect, test } from "@playwright/test";
import { apiBody, emptyOutput } from "../fixtures/tailor-flow.ts";

const API = "https://api.anthropic.com/v1/messages";
const KEY = "sk-ant-fakekey-abcd3f9a";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST, OPTIONS" };
const COMPANY = "星河示范科技有限公司";
const PERSON = "陈示例";
const RESUME = `${PERSON} · 后端工程师\n${COMPANY} 后端技术负责人 2021.03 – 至今\n- 在${COMPANY}主导清算服务重构`;
const JD = "Senior backend engineer for payments. Kafka, idempotent APIs.";

for (const lang of ["en", "zh"] as const) {
  test.describe(`name mask, ${lang}`, () => {
    test.use({ locale: lang === "en" ? "en-US" : "zh-CN" });

    test("the network log shows neither name; the page shows the restored names", async ({ page }) => {
      const bodies: string[] = [];
      await page.route(API, async (route) => {
        const req = route.request();
        if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
        bodies.push(req.postData() ?? "");
        const o = emptyOutput();
        o.resume.basics.name = "[[PERSON_1]]";
        o.resume.experience = [
          {
            id: "e1", company: "[[COMPANY_1]]", title: "Backend lead", location: "", start: "2021", end: "Present",
            source: "[[COMPANY_1]] 后端技术负责人 2021.03 – 至今", bullets: [],
          },
        ];
        return route.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" }, body: apiBody(JSON.stringify(o)) });
      });
      await page.goto("/#/app");
      await page.getByLabel(/^(Your current resume|你的原始简历)/).fill(RESUME);
      await page.getByTestId("step-next").click();
      await page.getByLabel(/^(Job description|职位描述)/).fill(JD);
      await page.getByTestId("step-next").click();
      await page.getByRole("radio", { name: "English" }).or(page.getByRole("button", { name: "English" })).first().click();
      await page.getByTestId("step-next").click();
      await page.getByLabel(/^Anthropic API key/).fill(KEY);

      const panel = page.getByTestId("mask-panel");
      await panel.getByRole("button", { name: /^(Set up ▾|设置 ▾)$/ }).click();
      const rows: [string, string, string][] = [["company", COMPANY, "Xinghe Demo Technology Co., Ltd."], ["person", PERSON, "Alex Example"]];
      for (const [type, written, showAs] of rows) {
        await panel.getByRole("button", { name: /(Add a row|添加一行)/ }).click();
        const row = panel.getByTestId("mask-row").last();
        await row.getByRole("combobox", { name: /^(Type|类型)$/ }).selectOption(type);
        await row.getByLabel(/^(As written in the original|原文里的写法)/).fill(written);
        await row.getByLabel(/^(Show in the resume as|简历里显示为)/).fill(showAs);
      }
      await expect(panel.getByTestId("mask-token").first()).toHaveText("[[COMPANY_1]]");
      await expect(panel.getByTestId("mask-token").nth(1)).toHaveText("[[PERSON_1]]");
      await page.screenshot({ path: `test-results/name-mask-table-${lang}.png`, fullPage: true });

      await panel.getByRole("button", { name: /(See what the AI will receive|查看 AI 会收到的内容)/ }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText("[[COMPANY_1]]");
      await expect(dialog).not.toContainText(COMPANY);
      await page.screenshot({ path: `test-results/name-mask-modal-${lang}.png`, fullPage: true });
      await dialog.getByRole("button").first().click();

      await page.getByRole("button", { name: /^(Generate tailored resume|生成定制简历)$/ }).click();
      await expect(page.getByTestId("tailor-result")).toBeVisible({ timeout: 30_000 });
      const preview = page.getByTestId("resume-preview");
      await expect(preview).toContainText("Alex Example");
      await expect(preview).toContainText("Xinghe Demo Technology Co., Ltd.");
      await expect(page.getByTestId("tailor-result")).not.toContainText("[[");
      await page.screenshot({ path: `test-results/name-mask-result-${lang}.png`, fullPage: true });

      expect(bodies.length).toBeGreaterThanOrEqual(1);
      for (const b of bodies) {
        expect(b).not.toContain(COMPANY);
        expect(b).not.toContain(PERSON);
        expect(b).not.toContain("Xinghe Demo");
        expect(b).not.toContain("Alex Example");
        expect(b).toContain("[[COMPANY_1]]");
      }
    });
  });
}
