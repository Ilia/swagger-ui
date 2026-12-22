/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
import type { Locator, Page } from "@playwright/test"

const MIN_CONTRAST = 4.5
// Light deprecated operations fade to 60% opacity (#67 owns that): 3.20 is
// accepted under owner decision A, so the floor there is 3.0.
const DEPRECATED_LIGHT_MIN = 3.0

const LIGHT = { color: "rgb(129, 1, 240)", bg: "rgb(242, 242, 242)" }
const DARK = { color: "rgb(182, 138, 225)", bg: "rgb(8, 10, 11)" }

const operation = (deprecated = false) => ({
  ...(deprecated ? { deprecated: true } : {}),
  summary: "s",
  description: "Operation `code`",
  responses: {
    200: {
      description: "Response `code`",
      headers: {
        "X-Rate": { description: "Header `code`", schema: { type: "string" } },
      },
    },
  },
})

const methods = [
  "get",
  "post",
  "put",
  "delete",
  "patch",
  "head",
  "options",
  "trace",
  "query",
] as const

const operationsDoc = {
  openapi: "3.2.0",
  info: { title: "t", version: "1" },
  paths: {
    ...Object.fromEntries(
      methods.map((m) => [`/${m}`, { [m]: operation() }] as const)
    ),
    "/custom": { additionalOperations: { COPY: operation() } },
    "/old": { get: operation(true) },
  },
}

const schema = {
  type: "object",
  description: "Object `code`",
  properties: {
    name: { type: "string", description: "Property `code`" },
  },
}
const schemasDoc = {
  openapi: "3.0.3",
  info: { title: "t", version: "1" },
  paths: Object.fromEntries(
    ["get", "head"].map((m) => [
      `/${m}`,
      {
        [m]: {
          summary: "s",
          responses: {
            200: {
              description: "ok",
              content: { "application/json": { schema } },
            },
          },
        },
      },
    ])
  ),
}

// Contrast of the text against the background it is painted on. Alpha counts:
// every background from <html> down is composited over what is behind it, and
// an element with opacity below 1 blends its own result with that backdrop.
const measure = (code: Locator) =>
  code.evaluate((el) => {
    type Rgba = [number, number, number, number]
    const parse = (css: string): Rgba => {
      const n = css.match(/[\d.]+/g)!.map(Number)
      return [n[0], n[1], n[2], n[3] ?? 1]
    }
    const over = (top: Rgba, back: number[]): Rgba => [
      top[0] * top[3] + back[0] * (1 - top[3]),
      top[1] * top[3] + back[1] * (1 - top[3]),
      top[2] * top[3] + back[2] * (1 - top[3]),
      1,
    ]
    const luminance = (c: number[]) => {
      const [r, g, b] = c.slice(0, 3).map((v) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }

    const chain: Element[] = []
    for (let n: Element | null = el; n; n = n.parentElement) chain.unshift(n)
    // The body's colour stands in for the page behind <html>.
    let bg: Rgba = parse(getComputedStyle(document.body).backgroundColor)
    bg[3] = 1
    const fades: { opacity: number; backdrop: Rgba }[] = []
    for (const n of chain) {
      const s = getComputedStyle(n)
      const opacity = Number(s.opacity)
      if (opacity < 1) fades.push({ opacity, backdrop: bg })
      bg = over(parse(s.backgroundColor), bg)
    }
    let fg: number[] = over(parse(getComputedStyle(el).color), bg)
    for (const { opacity, backdrop } of fades.reverse()) {
      fg = fg.map((v, i) => opacity * v + (1 - opacity) * backdrop[i])
      bg = bg.map((v, i) => opacity * v + (1 - opacity) * backdrop[i]) as Rgba
    }
    const a = luminance(fg)
    const b = luminance(bg)
    const style = getComputedStyle(el)
    return {
      ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
      color: style.color,
      background: style.backgroundColor,
      fontFamily: style.fontFamily,
      fontWeight: style.fontWeight,
      parentColor: getComputedStyle(el.parentElement!).color,
    }
  })

type Measured = Awaited<ReturnType<typeof measure>>

const open = async (page: Page, doc: object, dark: boolean, query = "") => {
  await page.route(
    (url) => url.pathname === "/inline-code.json",
    (route) => route.fulfill({ json: doc })
  )
  await page.goto(`/?url=/inline-code.json${query}`)
  // .btn has `transition: all 0.3s` and the tint fades in with the operation.
  await page.addStyleTag({
    content: "*{transition:none!important;animation:none!important}",
  })
  if (dark) {
    await page.evaluate(() =>
      document.documentElement.classList.add("dark-mode")
    )
  }
}

const expandAll = async (page: Page, selector = ".opblock") => {
  const summaries = page.locator(`${selector} .opblock-summary-control`)
  const count = await summaries.count()
  for (let i = 0; i < count; i++) await summaries.nth(i).click()
}

// One entry per operation x description kind.
const operationCodes = async (page: Page) => {
  const found: Record<string, Measured> = {}
  const blocks = [
    ...methods.map((m) => [m, `.opblock-${m}`] as const),
    ["custom", ".opblock-custom"],
    ["deprecated", ".opblock-deprecated"],
  ] as const
  const kinds = [
    ["operation", ".opblock-description-wrapper code"],
    ["response", ".response-col_description__inner code"],
    ["header", ".headers td.header-col code"],
  ] as const
  for (const [name, block] of blocks) {
    for (const [kind, selector] of kinds) {
      const code = page.locator(`${block} ${selector}`).first()
      await expect(code, `${name} ${kind}`).toBeVisible()
      found[`${name} ${kind}`] = await measure(code)
    }
  }
  return found
}

const schemaCodes = async (page: Page) => {
  const found: Record<string, Measured> = {}
  for (const m of ["get", "head"]) {
    const block = page.locator(`.opblock-${m}`)
    await block.locator(".opblock-summary-control").click()
    await block.getByRole("tab", { name: "Schema" }).click()
    for (const text of ["Object", "Property"]) {
      const code = block
        .locator(".model-box :is(.markdown, .renderedMarkdown) p", {
          hasText: text,
        })
        .first()
        .locator("code")
      await expect(code, `${m} ${text}`).toBeVisible()
      found[`${m} schema ${text}`] = await measure(code)
    }
  }
  return found
}

for (const dark of [false, true]) {
  const mode = dark ? "dark" : "light"
  const expected = dark ? DARK : LIGHT

  test.describe(`inline code, ${mode} mode`, () => {
    test("operations: readable, one colour and box", async ({ page }) => {
      await open(page, operationsDoc, dark)
      await expandAll(page)
      const found = await operationCodes(page)

      for (const [name, m] of Object.entries(found)) {
        const floor =
          !dark && name.startsWith("deprecated")
            ? DEPRECATED_LIGHT_MIN
            : MIN_CONTRAST
        expect(m.ratio, name).toBeGreaterThanOrEqual(floor)
        expect(m.color, `${name} colour`).toBe(expected.color)
        expect(m.background, `${name} background`).toBe(expected.bg)
        expect(m.fontFamily, `${name} font`).toContain("monospace")
        expect(m.fontWeight, `${name} weight`).toBe("600")
        expect(m.color, `${name} vs paragraph`).not.toBe(m.parentColor)
      }
    })

    test("schemas: readable, one colour and box", async ({ page }) => {
      await open(page, schemasDoc, dark, "&defaultModelExpandDepth=5")
      const found = await schemaCodes(page)

      for (const [name, m] of Object.entries(found)) {
        expect(m.ratio, name).toBeGreaterThanOrEqual(MIN_CONTRAST)
        expect(m.color, `${name} colour`).toBe(expected.color)
        expect(m.background, `${name} background`).toBe(expected.bg)
        expect(m.fontFamily, `${name} font`).toContain("monospace")
        expect(m.fontWeight, `${name} weight`).toBe("600")
        expect(m.color, `${name} vs paragraph`).not.toBe(m.parentColor)
      }
    })
  })
}

test("light mode: HEAD and TRACE badges keep their colour", async ({
  page,
}) => {
  await open(page, operationsDoc, false)
  for (const m of ["head", "trace"]) {
    await expect(
      page.locator(`.opblock-${m} .opblock-summary-method`)
    ).toHaveCSS("background-color", "rgb(144, 18, 254)")
  }
})
