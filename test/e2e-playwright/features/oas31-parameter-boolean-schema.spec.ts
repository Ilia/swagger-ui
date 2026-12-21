/**
 * @prettier
 */
import type { Page } from "@playwright/test"
import { test, expect } from "../support/fixtures"

const COULD_NOT_RENDER = "Could not render"
// Logged on every page load, with a `schema: {}` parameter too (see
// /schema-empty), so it is not caused by a boolean schema.
const PAGE_LOAD_NOISE =
  'Warning: You are importing createRoot from "react-dom" which is not supported. You should instead import it from "react-dom/client".'

test.describe("OpenAPI 3.1 parameter with a boolean schema", () => {
  let consoleErrors: string[]

  test.beforeEach(async ({ page }) => {
    consoleErrors = []
    page.on("console", (message) => {
      if (message.type() === "error" && message.text() !== PAGE_LOAD_NOISE)
        consoleErrors.push(message.text())
    })
    await page.goto(
      "/?url=/documents/features/oas31-parameter-boolean-schema.yaml"
    )
  })

  const openOperation = async (page: Page, path: string) => {
    await page
      .locator(".opblock-summary-path span")
      .filter({ hasText: path })
      .click()
    return page.locator(".opblock.is-open")
  }

  for (const [path, requestPath] of [
    ["/pets", "/pets"],
    ["/content-true", "/content-true"],
  ]) {
    test(`renders, tries out and executes ${path}`, async ({ page }) => {
      const opblock = await openOperation(page, path)
      const row = opblock.locator('tr[data-param-name="anything"]')

      await expect(row.locator('input[type="text"]')).toBeVisible()
      await expect(page.getByText(COULD_NOT_RENDER)).toHaveCount(0)

      await opblock.locator(".try-out__btn").click()

      await expect(row.locator('input[type="text"]')).toBeVisible()
      await expect(page.getByText(COULD_NOT_RENDER)).toHaveCount(0)
      expect(consoleErrors).toEqual([])

      await row.locator('input[type="text"]').fill("hello")
      await opblock.locator(".execute").click()

      await expect(opblock.locator(".request-url pre")).toHaveText(
        `http://localhost:3230${requestPath}?anything=hello`
      )
    })
  }

  // /schema-empty is the control: it renders on origin/main and logs the same noise.
  for (const path of ["/schema-empty", "/schema-false", "/content-false"]) {
    test(`renders the row for ${path}`, async ({ page }) => {
      const opblock = await openOperation(page, path)

      await expect(
        opblock.locator('tr[data-param-name="anything"]')
      ).toBeVisible()
      await expect(page.getByText(COULD_NOT_RENDER)).toHaveCount(0)
      expect(consoleErrors).toEqual([])
    })
  }
})
