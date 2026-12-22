/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"

const MIN_CONTRAST = 4.5
const URL =
  "/?url=/documents/features/schema-details-dark-mode.openapi.yaml&showExtensions=true&defaultModelsExpandDepth=2"

const rows = {
  externalDocs: "tr.external-docs td",
  // Primitive extension rows have the "extension" class too.
  objectExtension: "tr.extension:not(.primitive) td",
  primitiveExtension: "tr.property.primitive.extension td",
}

const contrast = (cell: import("@playwright/test").Locator) =>
  cell.evaluate((el) => {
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
    const fg = luminance(getComputedStyle(el).color)
    const bg = luminance(
      getComputedStyle(el.closest(".model-box")!).backgroundColor
    )
    return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)
  })

test.describe("Schema details: dark mode", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(URL)
    // Expanding the model animates its colours; read them settled.
    await page.addStyleTag({
      content: "*{transition:none!important;animation:none!important}",
    })
  })

  test("externalDocs and extension rows are readable", async ({ page }) => {
    await page.evaluate(() =>
      document.documentElement.classList.add("dark-mode")
    )
    const model = page.locator("#model-Item")
    await model.locator(".model-box-control").first().click()
    const box = model.locator("div.model-box")
    // The ratio below ignores alpha, so the background has to be the opaque one.
    await expect(box).toHaveCSS("background-color", "rgb(42, 46, 48)")

    for (const [name, selector] of Object.entries(rows)) {
      const cells = box.locator(selector)
      await expect(cells.first(), name).toBeVisible()
      const count = await cells.count()
      for (let i = 0; i < count; i++) {
        const cell = cells.nth(i)
        await expect(cell, `${name} ${i}`).toHaveCSS(
          "color",
          "rgb(183, 188, 191)"
        )
        expect(await contrast(cell), `${name} ${i}`).toBeGreaterThanOrEqual(
          MIN_CONTRAST
        )
      }
    }

    // Still secondary to property names.
    const nameCell = box.locator("tr.property-row > td:first-child").nth(1)
    await expect(nameCell).toHaveText(/name/)
    await expect(nameCell).toHaveCSS("color", "rgb(228, 230, 230)")
    const secondary = await contrast(box.locator(rows.objectExtension).first())
    expect(await contrast(nameCell)).toBeGreaterThan(secondary)
  })

  test("light mode is unchanged", async ({ page }) => {
    const model = page.locator("#model-Item")
    await model.locator(".model-box-control").first().click()
    const box = model.locator("div.model-box")
    await expect(box.locator(rows.externalDocs).first()).toHaveCSS(
      "color",
      "rgb(102, 102, 102)"
    )
    await expect(box.locator(rows.objectExtension).first()).toHaveCSS(
      "color",
      "rgb(119, 119, 119)"
    )
    await expect(box.locator(rows.primitiveExtension).first()).toHaveCSS(
      "color",
      "rgb(107, 107, 107)"
    )
  })
})
