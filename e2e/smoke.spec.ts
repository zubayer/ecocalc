import { expect, test, type Page } from "@playwright/test";

const ROUTES = ["/", "/solver", "/calculators", "/calculators/investment-pw", "/cashflow", "/compare", "/compare?tab=incremental", "/compare?tab=budget", "/compare?tab=bc", "/compare?tab=explorer",
  "/factors", "/factors?tab=tables", "/factors?tab=interp", "/factors?tab=map", "/tax", "/tax?tab=aftertax", "/tax?tab=inflation", "/tax?tab=combined", "/tax?tab=replacement", "/tax?tab=defender",
  "/risk", "/risk?tab=breakeven", "/risk?tab=montecarlo", "/risk?tab=scenarios", "/risk?tab=tree", "/academy", "/academy/irr", "/academy/compare/irr-vs-marr",
  "/practice", "/cases", "/cases/cnc-machine", "/projects", "/export"];

async function guard(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  return errors;
}

for (const r of ROUTES) {
  test(`renders ${r} without errors, NaN or overflow`, async ({ page }) => {
    const errors = await guard(page);
    await page.goto(r);
    await expect(page.locator("main h1").first()).toBeVisible();
    await page.waitForTimeout(300);
    const text = await page.locator("main").innerText();
    expect(text).not.toMatch(/\bNaN\b|Infinity|undefined/);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
}

test("cash flow studio computes the machine example and clears on invalid rate", async ({ page }) => {
  await page.goto("/cashflow");
  await expect(page.getByText("$9,255.57").filter({ visible: true }).first()).toBeVisible();
  const rate = page.getByLabel("Interest rate (MARR) per period");
  await rate.fill("abc");
  await expect(page.getByRole("alert").first()).toBeVisible();
  await expect(page.getByText("$9,255.57")).toHaveCount(0);
  await rate.fill("8");
  await expect(page.getByText("$9,255.57").filter({ visible: true }).first()).toBeVisible();
});

test("solver interprets and solves the sample problem", async ({ page }) => {
  await page.goto("/solver");
  await page.getByRole("button", { name: "Interpret" }).click();
  await expect(page.getByText("Is the investment justified? (PW at MARR)").first()).toBeVisible();
  await page.getByRole("button", { name: "Solve", exact: true }).click();
  await expect(page.getByText("PW = $9,255.57").first()).toBeVisible();
  await expect(page.getByText(/all four methods agree/)).toBeVisible();
});

test("calculator updates live and rejects bad input", async ({ page }) => {
  await page.goto("/calculators/pa");
  await page.getByLabel("Interest rate i").fill("10");
  await page.getByLabel("Number of periods n").fill("10");
  await page.getByLabel("Given A").fill("1000");
  await expect(page.getByText("$6,144.57").first()).toBeVisible();
  await page.getByLabel("Number of periods n").fill("2.5");
  await expect(page.getByRole("alert")).toContainText("whole number");
});

test("multiple IRR template is flagged", async ({ page }) => {
  await page.goto("/cashflow");
  await page.getByLabel("Template").selectOption({ label: "Mine with cleanup (multiple IRR)" });
  await expect(page.getByText("Multiple", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/10\.00%, 20\.00%/).first()).toBeVisible();
});

test("projects save and reload", async ({ page }) => {
  await page.goto("/cashflow");
  await page.getByRole("button", { name: "Save project" }).click();
  await expect(page.getByText(/Saved “/)).toBeVisible();
  await page.goto("/projects");
  await expect(page.getByLabel("Project name").first()).toHaveValue("Machine purchase");
});

test("practice diagnoses a forgotten salvage", async ({ page }) => {
  await page.goto("/practice");
  await page.getByLabel("Topic").selectOption("pw-invest");
  const prompt = await page.locator("main p.text-\\[15px\\]").innerText();
  const nums = [...prompt.matchAll(/\$([\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, "")));
  const [P, A] = nums;
  const n = Number(prompt.match(/for (\d+) years/)![1]);
  const i = Number(prompt.match(/MARR of (\d+)%/)![1]) / 100;
  const pa = (1 - Math.pow(1 + i, -n)) / i;
  await page.getByLabel(/Your answer/).fill(String((-P + A * pa).toFixed(2)));
  await page.getByRole("button", { name: "Check" }).click();
  await expect(page.getByRole("status")).toContainText("left out the salvage");
});

test("combined model agrees in actual and real dollars and reacts to inputs", async ({ page }) => {
  await page.goto("/tax?tab=combined");
  await expect(page.getByText("Agrees ✓").first()).toBeVisible();
  await page.getByLabel("Share of first cost borrowed").fill("0");
  await expect(page.getByText(/Financing effect −?\$0\.00/)).toBeVisible();
  await page.getByLabel("Incremental tax rate").fill("150");
  await expect(page.getByRole("alert").first()).toBeVisible();
});
