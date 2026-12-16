/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
import type { Page } from "@playwright/test"

const documents = [
  {
    name: "a missing version",
    url: "/documents/features/version-pragma/missing.yaml",
    message: "version-pragma__message--missing",
  },
  {
    name: "an unsupported version",
    url: "/documents/features/version-pragma/unsupported.yaml",
    message: "version-pragma__message--missing",
  },
  {
    name: "both swagger and openapi",
    url: "/documents/features/version-pragma/both.yaml",
    message: "version-pragma__message--ambiguous",
  },
  {
    name: "an unsupported dialect",
    url: "/documents/json-schema-document/refused-oas-dialect.yaml",
    message: "version-pragma__message--unsupported-dialect",
  },
]

// WCAG 2.x contrast ratio of the text and background of every `code` in the message.
const contrastRatios = (page: Page, message: string) =>
  page.locator(`.${message} code`).evaluateAll((elements) => {
    const channels = (color: string) =>
      (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number)
    const luminance = (color: string) => {
      const [r, g, b] = channels(color).map((c) => {
        const s = c / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    return elements.map((el) => {
      const style = getComputedStyle(el)
      const [a, b] = [style.color, style.backgroundColor]
        .map(luminance)
        .sort((x, y) => y - x)
      return (a + 0.05) / (b + 0.05)
    })
  })

test.describe("Unable to render this definition: dark mode", () => {
  for (const { name, url, message } of documents) {
    test(`shows readable code for ${name}`, async ({ page }) => {
      await page.goto(`/?url=${url}`)
      await expect(page.locator(`.${message}`)).toBeVisible()
      await page.evaluate(() =>
        document.documentElement.classList.add("dark-mode")
      )

      const ratios = await contrastRatios(page, message)
      expect(ratios.length).toBeGreaterThan(0)
      for (const ratio of ratios) {
        expect(ratio).toBeGreaterThanOrEqual(4.5)
      }
    })
  }
})
