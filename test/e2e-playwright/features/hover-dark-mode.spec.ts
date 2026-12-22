/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
import type { Page } from "@playwright/test"

const DARK_TINT = "rgba(255, 255, 255, 0.06)"
const LIGHT_TINT = "rgba(0, 0, 0, 0.02)"
const TRANSPARENT = "rgba(0, 0, 0, 0)"

const TAG = ".opblock-tag"
const SCHEMAS = "section.models h4"

const doc = {
  openapi: "3.0.3",
  info: { title: "t", version: "1" },
  tags: [
    {
      name: "pets",
      description: "Everything about *pets*",
      externalDocs: { url: "https://example.com/docs", description: "More" },
    },
  ],
  paths: {
    "/pets": {
      get: { tags: ["pets"], responses: { 200: { description: "ok" } } },
    },
  },
  components: { schemas: { Pet: { type: "object" } } },
}

const open = async (page: Page, dark: boolean) => {
  await page.route(
    (url) => url.pathname === "/hover.json",
    (route) => route.fulfill({ json: doc })
  )
  await page.goto("/?url=/hover.json&docExpansion=list")
  // Both rows have `transition: all 0.2s`.
  await page.addStyleTag({
    content: "*{transition:none!important;animation:none!important}",
  })
  await page.evaluate(
    (on) => document.documentElement.classList.toggle("dark-mode", on),
    dark
  )
}

// For each part: its colour, and the opaque colour behind it, which is every
// background from the root down to the part composited over a white canvas.
const measure = (page: Page, row: string, parts: Record<string, string>) =>
  page.evaluate(
    ([rowSel, partSels]) => {
      const rgba = (s: string) => {
        const [r, g, b, a = 1] = s.match(/[\d.]+/g)!.map(Number)
        return [r, g, b, a]
      }
      const behind = (el: Element) => {
        const chain: Element[] = []
        for (let n: Element | null = el; n; n = n.parentElement) {
          chain.unshift(n)
        }
        let c = [255, 255, 255]
        for (const n of chain) {
          const [r, g, b, a] = rgba(getComputedStyle(n).backgroundColor)
          c = [r, g, b].map((v, i) => v * a + c[i] * (1 - a))
        }
        return c
      }
      const out: Record<string, { bg: number[]; fg: number[] }> = {}
      const rowEl = document.querySelector(rowSel)!
      out.row = { bg: behind(rowEl), fg: [] }
      for (const [name, sel] of Object.entries(partSels)) {
        const el = rowEl.querySelector(sel)
        if (!el) throw new Error(`${sel} not found in ${rowSel}`)
        const style = getComputedStyle(el)
        // Arrows are painted with `color` (dark mode sets it on the svg).
        out[name] = { bg: behind(el), fg: rgba(style.color).slice(0, 3) }
      }
      return out
    },
    [row, parts] as const
  )

const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a: number[], b: number[]) => {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

const TAG_PARTS = {
  name: "a.nostyle span",
  description: "small p",
  link: "a.link",
  arrow: ".expand-operation svg",
}
const SCHEMAS_PARTS = {
  label: ".models-control span",
  arrow: ".models-control svg",
}

test.describe("Hover feedback", () => {
  test("dark: a hovered tag row gets a visible tint", async ({ page }) => {
    await open(page, true)
    await page.locator(TAG).first().hover()
    await expect(page.locator(TAG).first()).toHaveCSS(
      "background-color",
      DARK_TINT
    )
  })

  test("dark: the hovered Schemas heading gets the same tint", async ({
    page,
  }) => {
    await open(page, true)
    await page.locator(SCHEMAS).hover()
    await expect(page.locator(SCHEMAS)).toHaveCSS("background-color", DARK_TINT)
  })

  test("dark: the hovered rows are visible and readable", async ({ page }) => {
    await open(page, true)
    for (const [row, parts, text] of [
      [TAG, TAG_PARTS, ["name", "description", "link"]],
      [SCHEMAS, SCHEMAS_PARTS, ["label"]],
    ] as const) {
      await page.mouse.move(0, 0)
      const normal = await measure(page, row, parts)
      await page.locator(row).first().hover()
      const hovered = await measure(page, row, parts)
      expect(ratio(hovered.row.bg, normal.row.bg), row).toBeGreaterThanOrEqual(
        1.15
      )
      for (const name of Object.keys(parts) as (keyof typeof parts)[]) {
        const floor = (text as readonly string[]).includes(name) ? 4.5 : 3
        const part = hovered[name]
        expect(
          ratio(part.fg, part.bg),
          `${row} ${name}`
        ).toBeGreaterThanOrEqual(floor)
      }
      if (row === SCHEMAS) {
        // One tone: the label sits on the heading's own tint.
        expect(hovered.label.bg).toEqual(hovered.row.bg)
      }
    }
  })

  test("light: unchanged, and follows a theme switch under the pointer", async ({
    page,
  }) => {
    await open(page, false)
    await page.locator(TAG).first().hover()
    await expect(page.locator(TAG).first()).toHaveCSS(
      "background-color",
      LIGHT_TINT
    )
    await page.locator(SCHEMAS).hover()
    await expect(page.locator(SCHEMAS)).toHaveCSS(
      "background-color",
      LIGHT_TINT
    )

    // Switch themes with the pointer kept on the row.
    const tag = page.locator(TAG).first()
    await tag.hover()
    const toggle = (on: boolean) =>
      page.evaluate(
        (v) => document.documentElement.classList.toggle("dark-mode", v),
        on
      )
    await toggle(true)
    await expect(tag).toHaveCSS("background-color", DARK_TINT)
    await toggle(false)
    await expect(tag).toHaveCSS("background-color", LIGHT_TINT)
    await toggle(true)
    await expect(tag).toHaveCSS("background-color", DARK_TINT)
  })

  test("the Schemas label button repaints no tint in dark only", async ({
    page,
  }) => {
    const control = page.locator(`${SCHEMAS} .models-control`)
    await open(page, true)
    await page.locator(SCHEMAS).hover()
    await expect(control).toHaveCSS("background-color", TRANSPARENT)

    await open(page, false)
    await page.locator(SCHEMAS).hover()
    await expect(control).toHaveCSS("background-color", LIGHT_TINT)
  })

  test("dark: keyboard focus adds no tint", async ({ page }) => {
    await open(page, true)
    await page.mouse.move(0, 0)
    await page.locator(`${TAG} .expand-operation`).first().focus()
    await expect(page.locator(TAG).first()).toHaveCSS(
      "background-color",
      TRANSPARENT
    )
    await page.locator(`${SCHEMAS} .models-control`).focus()
    await expect(page.locator(SCHEMAS)).toHaveCSS(
      "background-color",
      TRANSPARENT
    )
  })
})
