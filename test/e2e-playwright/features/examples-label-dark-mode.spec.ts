/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
import type { Page } from "@playwright/test"

const MIN_CONTRAST = 4.5
const LABEL = ".examples-select__section-label"
const DOCUMENT =
  "/?url=/documents/features/examples-label-dark-mode.openapi.yaml"

// 11 request bodies and 1 parameter row.
const LABEL_COUNT = 12

type LabelStyle = {
  operation: string
  color: string
  ratio: number
  backgroundAlpha: number
}

const readLabels = (page: Page): Promise<LabelStyle[]> =>
  page.locator(LABEL).evaluateAll((labels) => {
    const channels = (rgb: string) => rgb.match(/[\d.]+/g)!.map(Number)
    const luminance = (rgb: string) => {
      const [r, g, b] = channels(rgb)
        .slice(0, 3)
        .map((c) => {
          const s = c / 255
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
        })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    return labels.map((el) => {
      let bgEl: Element | null = el
      let bg = "rgba(0, 0, 0, 0)"
      while (bgEl) {
        bg = getComputedStyle(bgEl).backgroundColor
        if ((channels(bg)[3] ?? 1) > 0) break
        bgEl = bgEl.parentElement
      }
      const color = getComputedStyle(el).color
      const fg = luminance(color)
      const bgL = luminance(bg)
      return {
        operation: `${el.closest(".opblock")!.id} ${
          el.closest("tr") ? "parameter" : "request body"
        }`,
        color,
        ratio: (Math.max(fg, bgL) + 0.05) / (Math.min(fg, bgL) + 0.05),
        backgroundAlpha: channels(bg)[3] ?? 1,
      }
    })
  })

const expandAll = async (page: Page) => {
  const summaries = page.locator(".opblock-summary-control")
  for (const summary of await summaries.all()) {
    await summary.click()
  }
  await expect(page.locator(LABEL)).toHaveCount(LABEL_COUNT)
}

const expectReadable = async (page: Page, tryOut: string) => {
  for (const label of await readLabels(page)) {
    const name = `${label.operation} (${tryOut})`
    // The ratio ignores alpha, so the background has to be opaque.
    expect.soft(label.backgroundAlpha, `${name} background alpha`).toBe(1)
    expect
      .soft(label.ratio, `${name} contrast ${label.ratio.toFixed(2)}:1`)
      .toBeGreaterThanOrEqual(MIN_CONTRAST)
    expect.soft(label.color, `${name} colour`).toBe("rgb(228, 230, 230)")
  }
}

test.describe("Examples label: dark mode", () => {
  test("is readable in every operation, with Try it out off and on", async ({
    page,
  }) => {
    await page.goto(DOCUMENT)
    await page.evaluate(() =>
      document.documentElement.classList.add("dark-mode")
    )
    await expandAll(page)
    await expectReadable(page, "try it out off")

    for (const button of await page.locator(".try-out__btn").all()) {
      await button.click()
    }
    await expect(page.locator(LABEL)).toHaveCount(LABEL_COUNT)
    await expectReadable(page, "try it out on")
  })

  test("keeps its colour in light mode", async ({ page }) => {
    await page.goto(DOCUMENT)
    await expandAll(page)
    for (const label of await readLabels(page)) {
      expect
        .soft(label.color, `${label.operation} colour`)
        .toBe("rgb(59, 65, 81)")
    }
  })
})
