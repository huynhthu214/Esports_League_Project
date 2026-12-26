import { chromium } from "playwright";
import { preview } from "vite";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

export async function browserTest(credentials, season, serverPort, run) {
  const root = fileURLToPath(new URL(".", import.meta.url));
  const site = await preview({
    root,
    configFile: false,
    preview: { host: "localhost", port: 5173, strictPort: true },
  });
  let browser;
  try {
    browser = await chromium.launch(
      process.platform === "win32" ? { channel: "msedge" } : {},
    );
    const page = await browser.newPage({
      viewport: { width: 1360, height: 860 },
    });
    page.setDefaultTimeout(15000);
    page.on("response", (r) => {
      if (r.url().includes("/auth/login"))
        console.log("Login HTTP", r.status());
    });
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === "http://localhost:5000") {
        url.hostname = "127.0.0.1";
        url.port = String(serverPort);
        return route.continue({ url: url.href });
      }
      if (url.origin === "http://localhost:5173") return route.continue();
      return route.abort();
    });
    await page.goto("http://localhost:5173/admin/match");
    await page.waitForURL("**/login");
    await page.fill("[name=username]", credentials.username);
    await page.fill("[name=password]", credentials.password);
    await page.click("button[type=submit]");
    await page.waitForURL("**/admin");
    if (run) return await run(page, root);
    await page.goto("http://localhost:5173/admin/match");
    await page
      .getByLabel("Mùa giải", { exact: false })
      .first()
      .selectOption(season);
    await page
      .locator("select")
      .filter({ has: page.locator("option", { hasText: " vs " }) })
      .first()
      .selectOption(season);
    await page.getByText("Xác nhận kết quả", { exact: true }).waitFor();
    assert.equal(
      await page
        .locator("form")
        .last()
        .evaluate((f) => f.checkValidity()),
      false,
    );
    for (const width of [1360, 390]) {
      await page.setViewportSize({ width, height: 860 });
      await page.waitForTimeout(400);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "Overflow " + width,
      );
      await page.screenshot({ path: root + "../docs/match-" + width + ".png" });
    }
  } finally {
    await browser?.close();
    await site.close();
  }
}
