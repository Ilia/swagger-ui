/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
import type { Locator, Page } from "@playwright/test"

const MIN_CONTRAST = 4.5

const ok = { responses: { 200: { description: "ok" } } }

const doc = {
  openapi: "3.2.0",
  info: { title: "t", version: "1" },
  paths: {
    "/a": {
      get: {
        ...ok,
        parameters: [
          {
            name: "q",
            in: "query",
            required: true,
            schema: { type: "string" },
          },
        ],
      },
      post: ok,
      put: ok,
      delete: ok,
      patch: ok,
      head: ok,
      options: ok,
      trace: ok,
      query: ok,
      additionalOperations: { COPY: ok },
    },
    "/old": { get: { ...ok, deprecated: true } },
  },
}

// COPY is a custom method: Try it out (and so Execute) only shows for a method
// in supportedSubmitMethods, and the query parameter replaces the default list.
const SUBMIT_METHODS = [
  "get",
  "put",
  "post",
  "delete",
  "options",
  "head",
  "patch",
  "trace",
  "query",
  "COPY",
]

const CLASSES = [
  "opblock-get",
  "opblock-post",
  "opblock-put",
  "opblock-delete",
  "opblock-patch",
  "opblock-head",
  "opblock-options",
  "opblock-query",
  "opblock-custom",
  "opblock-trace",
  "opblock-deprecated",
]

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

const open = async (page: Page, dark: boolean) => {
  await page.route(
    (url) => url.pathname === "/execute.json",
    (route) => route.fulfill({ json: doc })
  )
  const params = new URLSearchParams({
    url: "/execute.json",
    docExpansion: "full",
    tryItOutEnabled: "true",
  })
  SUBMIT_METHODS.forEach((m, i) =>
    params.set(`supportedSubmitMethods[${i}]`, m)
  )
  await page.goto(`/?${params}`)
  // .btn has `transition: all 0.3s`.
  await page.addStyleTag({
    content: "*{transition:none!important;animation:none!important}",
  })
  if (dark) {
    await page.evaluate(() =>
      document.documentElement.classList.add("dark-mode")
    )
  }
}

const borderColor = (el: Locator) =>
  el.evaluate((e) => getComputedStyle(e).borderTopColor)

test.describe("Execute button", () => {
  test("light: black text on the blue, readable on every operation", async ({
    page,
  }) => {
    await open(page, false)
    for (const cls of CLASSES) {
      const execute = page.locator(`.${cls} .btn.execute`).first()
      await expect(execute, cls).toBeVisible()
      const m: Measured = await measure(execute)
      expect(m.color, cls).toBe("rgb(0, 0, 0)")
      expect(m.background, cls).toBe("rgb(73, 144, 226)")
      expect(await borderColor(execute), cls).toBe("rgb(73, 144, 226)")
      expect(m.ratio, cls).toBeGreaterThanOrEqual(MIN_CONTRAST)
    }
  })

  test("dark: keeps its pale blue and near-black text", async ({ page }) => {
    await open(page, true)
    const execute = page.locator(".opblock-get .btn.execute").first()
    await expect(execute).toBeVisible()
    const m: Measured = await measure(execute)
    expect(m.color).toBe("rgb(8, 10, 11)")
    expect(m.background).toBe("rgb(81, 168, 255)")
    expect(await borderColor(execute)).toBe("rgb(81, 168, 255)")
  })
})
