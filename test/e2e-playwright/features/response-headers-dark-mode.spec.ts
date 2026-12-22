/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"

const MIN_CONTRAST = 4.5

const operations = [
  { method: "GET", id: "getRate", background: "rgb(24, 37, 54)" },
  { method: "POST", id: "postRate", background: "rgb(17, 41, 41)" },
]
const columns = ["name", "description", "type"]

test.describe("Response headers: dark mode", () => {
  for (const { method, id, background } of operations) {
    test(`${method} header cells are readable`, async ({ page }) => {
      await page.goto(
        "/?url=/documents/features/response-headers-dark-mode.openapi.yaml"
      )
      // Expanding the operation animates its colours; read them settled.
      await page.addStyleTag({
        content: "*{transition:none!important;animation:none!important}",
      })
      await page.evaluate(() =>
        document.documentElement.classList.add("dark-mode")
      )
      const operation = page.locator(`#operations-default-${id}`)
      await operation.locator(".opblock-summary-control").click()

      // The ratio below ignores alpha, so the background has to be the opaque one.
      await expect(operation).toHaveCSS("background-color", background)

      const cells = operation.locator("tbody td.header-col")
      await expect(cells).toHaveCount(3)
      await expect(cells.nth(0)).toHaveCSS("color", "rgb(228, 230, 230)")
      await expect(cells.nth(2)).toHaveCSS("color", "rgb(228, 230, 230)")

      for (const [i, column] of columns.entries()) {
        const ratio = await cells.nth(i).evaluate((cell) => {
          const el = cell.querySelector("p") ?? cell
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
            getComputedStyle(el.closest(".opblock")!).backgroundColor
          )
          return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)
        })
        expect(ratio, `${method} ${column}`).toBeGreaterThanOrEqual(
          MIN_CONTRAST
        )
      }
    })
  }
})
