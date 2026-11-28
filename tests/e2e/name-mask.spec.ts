// resume-sg#49 (name-mask) end to end: two rows (a company and a person), the mocked AI echoes the tokens; the page shows the
// restored names and the network log shows neither name. Synthetic data, fake key. Screenshot in test-results/.
// Hooks: tests/unit/name-mask-ui.test.tsx (mask-panel, mask-row, "Set up ▾", "Add a row", labels, mask-sent).
import { expect, test } from "@playwright/test";
import { COMPANY, COMPANY_SHOW, JD, ORIGINAL, PERSON, maskedOutput } from "../fixtures/name-mask.ts";
import { apiBody } from "../fixtures/tailor-flow.ts";

const API = "https://api.anthropic.com/v1/messages";
const KEY = "sk-ant-fakekey-abcd3f9a";
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "POST, OPTIONS",
};

test.describe("name mask e2e", () => {
  test.use({ locale: "en-US" });

  test("two rows: the AI sees tokens only, the page shows the restored names, the network log shows neither name", async ({ page }) => {
    const bodies: string[] = [];
    const urls: string[] = [];
    page.on("request", (q) => urls.push(`${q.url()} ${q.postData() ?? ""}`));
    await page.route(API, async (route) => {
      const req = route.request();
      if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
      bodies.push(req.postData() ?? "");
      const o = maskedOutput();
      // the person and the company only: this run has two rows, no school
      o.resume.education = [];
      return route.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" }, body: apiBody(JSON.stringify(o)) });
    });
    await page.goto("/#/app");
    await page.getByLabel(/^Your current resume/).fill(ORIGINAL);
    await page.getByTestId("step-next").click();
    await page.getByLabel(/^Job description/).fill(JD);
    await page.getByTestId("step-next").click();
    await page.getByTestId("step-next").click();
    await page.getByLabel(/^Anthropic API key/).fill(KEY);

    const panel = page.getByTestId("mask-panel");
    await expect(panel).toContainText("Privacy: replace names");
    await panel.getByRole("button", { name: "Set up ▾" }).click();
    for (const [type, written, showAs] of [["company", COMPANY, COMPANY_SHOW], ["person", PERSON, ""]] as const) {
      await panel.getByRole("button", { name: /Add a row$/ }).click();
      const row = page.getByTestId("mask-row").last();
      await row.getByRole("combobox", { name: /^Type$/ }).selectOption(type);
      await row.getByLabel(/^As written in the original/).fill(written);
      if (showAs) await row.getByLabel(/^Show in the resume as/).fill(showAs);
    }
    await expect(page.getByTestId("mask-token")).toHaveText(["[[COMPANY_1]]", "[[PERSON_1]]"]);
    await page.screenshot({ path: "test-results/name-mask-step4.png", fullPage: true });

    await panel.getByRole("button", { name: /See what the AI will receive/ }).click();
    const sent = page.getByTestId("mask-sent");
    await expect(sent).toContainText("[[COMPANY_1]]");
    await expect(sent).not.toContainText(COMPANY);
    await expect(sent).not.toContainText(PERSON);
    await page.getByRole("button", { name: /^Close$/ }).click();

    await page.getByRole("button", { name: "Generate tailored resume" }).click();
    const result = page.getByTestId("tailor-result");
    await expect(result).toBeVisible();
    await expect(page.getByTestId("resume-preview")).toContainText(COMPANY_SHOW);
    await expect(page.getByTestId("resume-preview")).toContainText(PERSON);
    await expect(page.locator("body")).not.toContainText("[[");
    await page.screenshot({ path: "test-results/name-mask-result.png", fullPage: true });

    expect(bodies.length).toBeGreaterThanOrEqual(1);
    for (const b of bodies) {
      expect(b).not.toContain(COMPANY);
      expect(b).not.toContain(PERSON);
      expect(b).not.toContain(COMPANY_SHOW);
      expect(b).toContain("[[COMPANY_1]]");
    }
    for (const u of urls) {
      expect(u).not.toContain(COMPANY);
      expect(u).not.toContain(PERSON);
      expect(u).not.toContain(encodeURIComponent(COMPANY));
    }
  });
});
