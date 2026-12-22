/**
 * @prettier
 */
import type { Page } from "@playwright/test"
import { test, expect } from "../support/fixtures"

const COULD_NOT_RENDER = "Could not render"
// Logged on every page load, so it is not caused by a boolean schema.
const PAGE_LOAD_NOISE =
  'Warning: You are importing createRoot from "react-dom" which is not supported. You should instead import it from "react-dom/client".'

const BODY = ".opblock-section-request-body"
const BADGE = `${BODY} .model-container .json-schema-2020-12__attribute--primary`

test.describe("request body with a boolean schema", () => {
  let consoleErrors: string[]

  test.beforeEach(({ page }) => {
    consoleErrors = []
    page.on("console", (message) => {
      if (message.type() === "error" && message.text() !== PAGE_LOAD_NOISE)
        consoleErrors.push(message.text())
    })
  })

  const openOperation = async (page: Page, path: string) => {
    await page
      .locator(".opblock-summary-path span")
      .filter({ hasText: path })
      .click()
    return page.locator(".opblock.is-open")
  }

  for (const version of ["31", "32"]) {
    const url = `/documents/features/oas${version}-request-body-boolean-schema.yaml`

    test.describe(`OpenAPI ${version}`, () => {
      for (const [path, badge] of [
        ["/true", "any"],
        ["/false", "never"],
      ]) {
        test(`shows ${badge} in the Schema tab of ${path}`, async ({
          page,
        }) => {
          await page.goto(`/?url=${url}`)
          await openOperation(page, path)

          await page.locator(`${BODY} button.tablinks[data-name=model]`).click()

          await expect(page.locator(BADGE)).toHaveText(badge)
          await expect(page.getByText(COULD_NOT_RENDER)).toHaveCount(0)
          expect(consoleErrors).toEqual([])
        })

        test(`opens the Schema tab of ${path} with defaultModelRendering=model`, async ({
          page,
        }) => {
          await page.goto(`/?defaultModelRendering=model&url=${url}`)
          await openOperation(page, path)

          await expect(page.locator(BADGE)).toHaveText(badge)
          await expect(page.getByText(COULD_NOT_RENDER)).toHaveCount(0)
          expect(consoleErrors).toEqual([])
        })

        test(`renders the ${path} response`, async ({ page }) => {
          await page.goto(`/?url=${url}`)
          const opblock = await openOperation(page, path)

          await expect(
            opblock.locator('tr.response[data-code="200"]')
          ).toBeVisible()
          await expect(page.getByText(COULD_NOT_RENDER)).toHaveCount(0)
          expect(consoleErrors).toEqual([])
        })
      }
    })
  }

  test("OpenAPI 3.0 request body with schema: false has no Schema tab", async ({
    page,
  }) => {
    await page.goto(
      "/?defaultModelRendering=model&url=/documents/features/oas30-request-body-boolean-schema.yaml"
    )
    await openOperation(page, "/false")

    await expect(page.locator(BODY)).toBeVisible()
    await expect(
      page.locator(`${BODY} button.tablinks[data-name=example]`)
    ).toHaveCount(1)
    await expect(
      page.locator(`${BODY} button.tablinks[data-name=model]`)
    ).toHaveCount(0)
  })
})
