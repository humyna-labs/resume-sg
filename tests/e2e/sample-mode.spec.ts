// resume-sg#21 (sample mode) criterion 6, end to end and with no key: Try an example (case 1), Generate, see the label,
// switch template, download Markdown (the file contains "Jamie Lin"), and no network request at any point except the
// page's own files. Screenshots in test-results/sample-*.png.
// Hooks: see tests/unit/sample-mode.test.tsx (a "Try an example" button on step 1 that opens a list of the two cases).
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

test.use({ locale: "en-US" });

test("criterion 6: sample flow with no key and no foreign request", async ({ page, baseURL }) => {
  const origin = new URL(baseURL ?? "http://127.0.0.1:4173").origin;
  const urls: string[] = [];
  page.on("request", (q) => urls.push(q.url()));
  await page.goto("/#/app");
  await page.getByRole("button", { name: /^(Try an example|用示例试试)/ }).click();
  await page.getByText(/English · Backend engineer/).first().click();
  await expect(page.getByLabel(/^(Your current resume|你的原始简历)/)).toHaveValue(/Jamie Lin — Backend Engineer/);
  await page.screenshot({ path: "test-results/sample-1-filled.png", fullPage: true });

  await page.getByTestId("step-next").click();
  await expect(page.getByLabel(/^(Job description|职位描述)/)).toHaveValue(/Kestrel Pay/);
  await page.getByTestId("step-next").click();
  await page.getByTestId("step-next").click();
  const generate = page.getByRole("button", { name: /^(Generate tailored resume|生成定制简历)$/ });
  await expect(generate).toBeEnabled();
  await page.screenshot({ path: "test-results/sample-2-ready.png", fullPage: true });
  await generate.click();

  await expect(page.getByTestId("tailor-result")).toBeVisible();
  await expect(page.getByRole("main")).toContainText("Example result (no AI call)");
  await expect(page.getByTestId("resume-preview")).toContainText("Jamie Lin");
  await page.screenshot({ path: "test-results/sample-3-result.png", fullPage: true });

  const bar = page.getByTestId("tailor-toolbar");
  const modern = /^modern/i;
  await bar
    .getByRole("radio", { name: modern })
    .or(bar.getByRole("tab", { name: modern }))
    .or(bar.getByRole("button", { name: modern }))
    .first()
    .click();
  await expect(page.getByTestId("resume-preview")).toHaveAttribute("data-template", "modern");
  await page.screenshot({ path: "test-results/sample-4-modern.png", fullPage: true });

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    (async () => {
      await page.getByTestId("result-header").getByRole("button", { name: /^(Export|导出)/ }).click();
      await page.getByRole("menuitem", { name: /download markdown|下载 ?Markdown/i }).click();
    })(),
  ]);
  const path = await download.path();
  expect(readFileSync(path as string, "utf8")).toContain("Jamie Lin");

  const foreign = urls.filter((u) => !(u.startsWith(origin) || u.startsWith("data:") || u.startsWith("blob:")));
  expect(foreign).toEqual([]);
});
