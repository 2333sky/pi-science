import AxeBuilder from "@axe-core/playwright";
import { expect, test, workspaceRoute } from "./fixtures/app.fixture";
import { VISUAL_CWD } from "./fixtures/data.mjs";

const pages = [
  { id: "general", ready: 'button[aria-pressed]' },
  { id: "models", ready: '[data-provider-actions]' },
  { id: "agent", ready: '#compaction-threshold' },
  { id: "memory", ready: '[role="switch"]' },
  { id: "progress", ready: 'input[type="range"]' },
  { id: "web-search", ready: 'input[type="password"]' },
  { id: "network", ready: 'input[maxlength="8192"]' },
  { id: "compute", ready: 'input[placeholder="compute.example.org"]' },
] as const;

test.beforeEach(async ({ page }, testInfo) => {
  // This suite supplies its own screen sizes and theme combinations.
  test.skip(testInfo.project.name !== "desktop-light", "Settings matrix runs once per combination.");
  await page.route("**/api/settings/execution-permissions*", (route) => route.fulfill({
    json: { global: { bash: true }, project: { notebook: true } },
  }));
  await page.route("**/api/settings/web-access", (route) => route.fulfill({
    json: { web_access: { search_enabled: true, fetch_enabled: true, provider: "brave", api_keys: { brave: true } } },
  }));
  await page.route("**/api/settings/network", (route) => route.fulfill({
    json: {
      revision: 1,
      defaultsVersion: 2,
      rules: [
        { domain: "data.example.org", profile: "analysis", decision: "allow" },
        { domain: "https://private.example.org:443", profile: "mcp", decision: "deny" },
      ],
      profiles: {
        analysis: { defaultDomains: ["pypi.org", "api.crossref.org"], allowedDomains: ["data.example.org"], deniedDomains: [] },
        mcp: { defaultDomains: ["github.com"], allowedDomains: [], deniedDomains: ["https://private.example.org:443"] },
      },
    },
  }));
  await page.route("**/api/compute/machines?*", (route) => route.fulfill({
    json: { machines: [
      { label: "Lab cluster", host: "compute.example.org", user: "research", port: 22, identity_file: "~/.ssh/id_ed25519", scheduler: "slurm", auth_method: "key" },
    ] },
  }));
  await page.route("**/api/settings/progress", (route) => route.fulfill({ json: {} }));
});

for (const viewport of [{ width: 1280, height: 800 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
  for (const locale of ["en", "zh-Hans"]) {
    for (const theme of ["light", "dark"] as const) {
      test(`${viewport.width}×${viewport.height} ${locale} ${theme} @accessibility`, async ({ page }, testInfo) => {
        await page.setViewportSize(viewport);
        await page.emulateMedia({ colorScheme: theme });
        await page.addInitScript(({ locale, theme }) => {
          localStorage.setItem("pi-science.locale", JSON.stringify(locale));
          localStorage.setItem("pi-science.theme", JSON.stringify(theme));
        }, { locale, theme });

        await page.goto(workspaceRoute(VISUAL_CWD, "/settings?section=general"));
        const dialog = page.getByRole("dialog");
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await expect(dialog.getByRole("tab")).toHaveCount(8);
        await page.evaluate(() => document.fonts.ready);
        expect(await dialog.getByRole("tab").evaluateAll((tabs) => tabs.map((tab) => {
          const label = tab.querySelector("span")!;
          return label.scrollWidth <= label.clientWidth + 1
            && label.getBoundingClientRect().height <= parseFloat(getComputedStyle(label).lineHeight) + 1;
        }))).toEqual(Array(8).fill(true));

        for (const { id, ready } of pages) {
          await test.step(id, async () => {
            const tab = dialog.locator(`#settings-tab-${id}`);
            await tab.click();
            const panel = dialog.getByRole("tabpanel");
            await expect(tab).toHaveAttribute("aria-selected", "true");
            await expect(panel.locator(ready).first()).toBeVisible();
            await page.evaluate(() => document.fonts.ready);
            await expect.poll(() => panel.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
            await page.screenshot({ path: testInfo.outputPath(`${id}.png`), animations: "disabled" });
            // The middle viewport audits each locale and theme. The other
            // sizes add geometry coverage without repeating the same axe scan.
            if (viewport.width === 1440) {
              const violations = (await new AxeBuilder({ page }).include('dialog[open]').analyze()).violations
                .filter((violation) => violation.impact === "critical" || violation.impact === "serious");
              expect.soft(violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) })), id).toEqual([]);
            }

            const scrolled = await panel.evaluate((element) => {
              element.scrollTop = element.scrollHeight;
              return element.scrollTop > 1;
            });
            if (scrolled) {
              await expect(panel.getByRole("heading", { level: 1 })).toBeInViewport();
              await page.screenshot({ path: testInfo.outputPath(`${id}-end.png`), animations: "disabled" });
            }
          });
        }
      });
    }
  }
}
