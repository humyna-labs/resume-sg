// resume-sg#83 criterion 3 end to end (English): the result page has Clear all and Delete all my data, and afterwards
// sessionStorage holds no jd2cv. entry (and localStorage no key after Delete all my data). Synthetic data, fake key.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { apiBody, validOutput } from "../fixtures/tailor-flow.ts";
import { walkToStep4 } from "./flow-helpers.ts";

const API = "https://api.anthropic.com/v1/messages";
const KEY = "sk-ant-fakekey-abcd3f9a";
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "POST, OPTIONS",
};
const jd2cvKeys = (page: Page, store: "sessionStorage" | "localStorage") =>
  page.evaluate((s) => Object.keys(window[s as "sessionStorage"]).filter((k) => k.startsWith("jd2cv")), store);

async function toResult(page: Page) {
  await page.route(API, (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    return route.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" }, body: apiBody(JSON.stringify(validOutput())) });
  });
  await page.goto("/#/app");
  await walkToStep4(page, "Sam Sample\nEngineer at Example Co", "Any job", KEY);
  await page.getByRole("button", { name: /^Generate tailored resume$/ }).click();
  await expect(page.getByTestId("tailor-result")).toBeVisible();
  await expect.poll(() => jd2cvKeys(page, "sessionStorage")).toContain("jd2cv.session");
}

test.describe("security-r2-privacy e2e", () => {
  test("criterion 3: Clear all on the result page empties the tab's storage and goes back to step 1", async ({ page }) => {
    await toResult(page);
    const note = page.getByTestId("autosave-note");
    await expect(note).toContainText("cleared automatically after 2 hours");
    await expect(page.getByRole("main").getByRole("button", { name: /^Delete all my data$/ })).toBeVisible();
    await page.screenshot({ path: "test-results/privacy-r2-result.png", fullPage: true });
    await note.getByRole("button", { name: /^Clear all$/ }).click();
    // #87: the shell confirms first; no remembered key, so no key question after it
    const ask = page.getByRole("alertdialog", { name: "Clear everything?" });
    await expect(ask).toBeVisible();
    await ask.getByRole("button", { name: "Clear", exact: true }).click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(page.locator('[data-testid="wizard-progress"] [data-state="current"]')).toHaveAttribute("data-step", "1");
    await expect(page.getByLabel(/^Your current resume/)).toHaveValue("");
    expect(await jd2cvKeys(page, "sessionStorage")).toEqual([]);
  });

  test("criterion 3: Delete all my data on the result page: Cancel changes nothing, Confirm removes everything", async ({ page }) => {
    await toResult(page);
    await page.evaluate((k) => localStorage.setItem("jd2cv.apiKey", k), KEY); // a remembered copy
    const del = page.getByRole("main").getByRole("button", { name: /^Delete all my data$/ });
    const dialog = page.getByRole("alertdialog").or(page.getByRole("dialog"));
    await del.click();
    await dialog.getByTestId("delete-all-cancel").click();
    await expect(page.getByTestId("tailor-result")).toBeVisible();
    expect(await jd2cvKeys(page, "sessionStorage")).toContain("jd2cv.session");
    await del.click();
    await dialog.getByTestId("delete-all-confirm").click();
    await expect(page.locator('[data-testid="wizard-progress"] [data-state="current"]')).toHaveAttribute("data-step", "1");
    expect(await jd2cvKeys(page, "sessionStorage")).toEqual([]);
    expect(await jd2cvKeys(page, "localStorage")).toEqual([]);
  });

  test("criterion 2: a session saved 3 hours ago is not restored on load", async ({ page }) => {
    await toResult(page);
    await page.evaluate(() => {
      const s = JSON.parse(sessionStorage.getItem("jd2cv.session") as string) as { savedAt: number };
      s.savedAt = Date.now() - 3 * 60 * 60 * 1000;
      sessionStorage.setItem("jd2cv.session", JSON.stringify(s));
    });
    await page.reload();
    await expect(page.getByLabel(/^Your current resume/)).toHaveValue("");
    expect(await page.evaluate(() => sessionStorage.getItem("jd2cv.session"))).toBeNull();
  });

  test("layout: the new step 5 buttons add no horizontal overflow at 1440 and 390 px", async ({ page }) => {
    await toResult(page);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `${width}px`).toBeLessThanOrEqual(0);
    }
  });
});
