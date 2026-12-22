/**
 * @prettier
 */
import { test, expect } from "../../../support/fixtures"

test.describe("Unified JSON Schema: dark mode", () => {
  test("changes the text color of a schema title", async ({ page }) => {
    await page.goto(
      "/?url=/documents/features/json-schema-unified/keywords.openapi31.yaml&unifiedJSONSchemaEnabled=true"
    )
    const title = page
      .locator(
        '[data-json-schema-unified-models] [data-json-schema-unified][data-schema-name="Pet"]'
      )
      .first()
      .locator("[data-json-schema-title]")
      .first()
    await expect(title).toHaveText("Pet")
    const color = () => title.evaluate((el) => getComputedStyle(el).color)
    const lightColor = await color()

    await page.evaluate(() =>
      document.documentElement.classList.add("dark-mode")
    )
    await expect.poll(color).not.toBe(lightColor)
    const darkColor = await color()

    await page.evaluate(() =>
      document.documentElement.classList.remove("dark-mode")
    )
    await expect.poll(color).toBe(lightColor)
    expect(darkColor).not.toBe(lightColor)
  })

  test("gives the Schemas heading a visible one-tone hover in dark mode", async ({
    page,
  }) => {
    await page.goto(
      "/?url=/documents/features/json-schema-unified/keywords.openapi31.yaml&unifiedJSONSchemaEnabled=true"
    )
    const heading = page.locator("[data-json-schema-unified-models] > h4")
    const control = heading.locator("button")

    // Composites each ancestor's background from the root down, on white.
    const measure = () =>
      heading.evaluate((h) => {
        const parse = (c: string) => {
          const m = c.match(/[\d.]+/g)!.map(Number)
          return { rgb: m.slice(0, 3), a: m[3] ?? 1 }
        }
        const behind = (el: Element) => {
          let out = [255, 255, 255]
          const chain: Element[] = []
          for (let e: Element | null = el; e; e = e.parentElement) {
            chain.unshift(e)
          }
          for (const e of chain) {
            const { rgb, a } = parse(getComputedStyle(e).backgroundColor)
            out = out.map((c, i) => rgb[i] * a + c * (1 - a))
          }
          return out
        }
        const lum = (rgb: number[]) => {
          const [r, g, b] = rgb.map((c) => {
            const s = c / 255
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
          })
          return 0.2126 * r + 0.7152 * g + 0.0722 * b
        }
        const ratio = (a: number[], b: number[]) => {
          const [x, y] = [lum(a), lum(b)]
          return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
        }
        const span = h.querySelector("button span")!
        const svg = h.querySelector("button svg")!
        const fg = (el: Element) => parse(getComputedStyle(el).color).rgb
        const rowBg = behind(h)
        const spanBg = behind(span)
        return {
          rowBg: rowBg.map(Math.round),
          spanBg: spanBg.map(Math.round),
          rowLum: lum(rowBg),
          label: ratio(fg(span), spanBg),
          arrow: ratio(fg(svg), behind(svg)),
        }
      })

    await heading.hover()
    await expect(heading).toHaveCSS("background-color", "rgba(0, 0, 0, 0.02)")
    await expect(control).toHaveCSS("background-color", "rgba(0, 0, 0, 0.02)")

    await page.evaluate(() =>
      document.documentElement.classList.add("dark-mode")
    )
    await expect(heading).toHaveCSS(
      "background-color",
      "rgba(255, 255, 255, 0.06)"
    )
    await expect(control).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    const hovered = await measure()
    expect(hovered.spanBg).toEqual(hovered.rowBg)
    expect(hovered.label).toBeGreaterThanOrEqual(4.5)
    expect(hovered.arrow).toBeGreaterThanOrEqual(3)

    await page.mouse.move(0, 0)
    await expect(heading).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    const normal = await measure()
    const [hi, lo] = [hovered.rowLum, normal.rowLum].sort((a, b) => b - a)
    expect((hi + 0.05) / (lo + 0.05)).toBeGreaterThanOrEqual(1.15)

    await heading.hover()
    await page.evaluate(() =>
      document.documentElement.classList.remove("dark-mode")
    )
    await expect(heading).toHaveCSS("background-color", "rgba(0, 0, 0, 0.02)")
  })
})
