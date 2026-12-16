/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"

const MIN_CONTRAST = 4.5

test.describe("Errors panel: dark mode", () => {
  test("text is readable when a document loads with errors", async ({
    page,
  }) => {
    await page.goto(
      "/?url=/documents/features/errors-panel-broken-ref.openapi.yaml"
    )
    await page.evaluate(() =>
      document.documentElement.classList.add("dark-mode")
    )
    await page.locator("#operations-default-get_pets").click()

    const panel = page.locator(".errors-wrapper")
    await expect(panel.locator(".error-wrapper small").first()).toBeVisible()

    // The ratio below ignores alpha, so the background has to be the opaque one.
    await expect(panel).toHaveCSS("background-color", "rgb(67, 75, 79)")

    const texts = {
      title: ".errors__title",
      "hide button": ".errors__clear-btn",
      "error label": ".error-wrapper h4",
      "error path": ".error-wrapper h4 small",
    }
    for (const [name, selector] of Object.entries(texts)) {
      const ratio = await panel
        .locator(selector)
        .first()
        .evaluate((el) => {
          const channels = (rgb: string) =>
            rgb
              .match(/[\d.]+/g)!
              .map(Number)
              .slice(0, 3)
          const luminance = (rgb: string) => {
            const [r, g, b] = channels(rgb).map((c) => {
              const s = c / 255
              return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
            })
            return 0.2126 * r + 0.7152 * g + 0.0722 * b
          }
          const panelEl = el.closest(".errors-wrapper")!
          const fg = luminance(getComputedStyle(el).color)
          const bg = luminance(getComputedStyle(panelEl).backgroundColor)
          return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)
        })
      expect(ratio, name).toBeGreaterThanOrEqual(MIN_CONTRAST)
    }
  })
})
