/**
 * @prettier
 */
import type { Locator } from "@playwright/test"
import { test, expect } from "../support/fixtures"

const MIN_CONTRAST = 4.5

// Contrast of an element's text against its closest .errors-wrapper.
const contrast = (locator: Locator) =>
  locator.evaluate((el) => {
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
      const ratio = await contrast(panel.locator(selector).first())
      expect(ratio, name).toBeGreaterThanOrEqual(MIN_CONTRAST)
    }
  })

  test("the JSON Schema dialect warning link is readable", async ({ page }) => {
    await page.goto(
      "/?url=/documents/features/json-schema-dialect-other.openapi.yaml"
    )
    await page.evaluate(() =>
      document.documentElement.classList.add("dark-mode")
    )

    const panel = page.locator(".info .errors-wrapper")
    const link = page.locator(".info .errors-wrapper a.link")
    await expect(link).toBeVisible()

    // The ratio ignores alpha, so the background has to be the opaque one.
    await expect(panel).toHaveCSS("background-color", "rgb(67, 75, 79)")
    // .info a has a 0.4s transition: toHaveCSS polls until the colour settles.
    await expect(link).toHaveCSS("color", "rgb(228, 230, 230)")
    await expect(link).toHaveCSS("text-decoration-line", "underline")
    expect(await contrast(link)).toBeGreaterThanOrEqual(MIN_CONTRAST)

    // Links outside the warning keep the page link colour.
    await expect(page.locator(".info__contact a.link")).toHaveCSS(
      "color",
      "rgb(81, 168, 255)"
    )
  })

  test("Jump to line links are readable", async ({ page }) => {
    await page.goto(
      "/?url=/documents/features/errors-panel-broken-ref.openapi.yaml"
    )
    await page.evaluate(() =>
      document.documentElement.classList.add("dark-mode")
    )
    await page.locator("#operations-default-get_pets").click()
    await expect(
      page.locator(".errors-wrapper .error-wrapper").first()
    ).toBeVisible()

    // The real link needs Swagger Editor's editorActions.jumpToLine, so inject
    // the same markup (errors.jsx: an <a> without href inside .error-line).
    await page.evaluate(() => {
      document
        .querySelector(".errors-wrapper .error-wrapper > div")!
        .insertAdjacentHTML(
          "beforeend",
          '<div class="error-line"><a>Jump to line 1</a></div>'
        )
    })
    const link = page.locator(".errors-wrapper .error-line a")
    await expect(link).toHaveCSS("color", "rgb(228, 230, 230)")
    await expect(link).toHaveCSS("text-decoration-line", "underline")
    expect(await contrast(link)).toBeGreaterThanOrEqual(MIN_CONTRAST)
  })
})
