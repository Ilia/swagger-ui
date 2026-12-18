/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"

test.describe("BaseLayout theme.defaultMode", () => {
  const url = "/pages/base-layout-dark-mode/index.html"

  test("renders dark without a top bar", async ({ page }) => {
    await page.goto(`${url}?mode=dark`)
    await expect(page.locator(".swagger-ui .info")).toBeVisible()
    await expect(page.locator(".topbar")).toHaveCount(0)
    await expect(page.locator("html")).toHaveClass(/dark-mode/)
  })

  test("stays light by default", async ({ page }) => {
    await page.goto(url)
    await expect(page.locator(".swagger-ui .info")).toBeVisible()
    await expect(page.locator("html")).not.toHaveClass(/dark-mode/)
  })
})
