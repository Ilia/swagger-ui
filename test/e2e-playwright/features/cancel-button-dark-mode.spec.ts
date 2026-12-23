/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
import type { Locator, Page } from "@playwright/test"

const MIN_CONTRAST = 4.5
const CANCEL = "rgb(255, 155, 155)"
const LIGHT_CANCEL = "rgb(208, 0, 0)"
const REQUIRED_ASTERISK = "rgb(255, 95, 95)"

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

const bodyDoc = {
  swagger: "2.0",
  info: { title: "t", version: "1" },
  paths: {
    "/p": {
      post: {
        consumes: ["application/json"],
        parameters: [
          {
            name: "body",
            in: "body",
            schema: { type: "object", properties: { a: { type: "string" } } },
          },
        ],
        responses: { 200: { description: "ok" } },
      },
    },
  },
}

// COPY is a custom method: Try it out (and so Cancel) only shows for a method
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

// Opacity 1 on the element and every ancestor, an opaque section header
// background, then the text contrast against it.
const contrast = (el: Locator) =>
  el.evaluate((e) => {
    const luminance = (rgb: string) => {
      const [r, g, b] = rgb
        .match(/[\d.]+/g)!
        .map(Number)
        .slice(0, 3)
        .map((c) => {
          const s = c / 255
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
        })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const faded: string[] = []
    for (let n: Element | null = e; n; n = n.parentElement) {
      if (getComputedStyle(n).opacity !== "1") faded.push(n.className)
    }
    const bg = getComputedStyle(
      e.closest(".opblock-section-header")!
    ).backgroundColor
    const fg = luminance(getComputedStyle(e).color)
    const bgL = luminance(bg)
    return {
      faded,
      opaque: /^rgb\(/.test(bg),
      ratio: (Math.max(fg, bgL) + 0.05) / (Math.min(fg, bgL) + 0.05),
    }
  })

// Light backgrounds are translucent (the section header is rgba(255, 255, 255,
// 0.8), the tints rgba(.., 0.1)), so composite every background from <html>
// down, then measure text and top border against the result. Copied from
// inline-code-method-tints.spec.ts.
const measureLight = (el: Locator) =>
  el.evaluate((node) => {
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
    const ratio = (a: number[], b: number[]) => {
      const [x, y] = [luminance(a), luminance(b)]
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
    }
    const chain: Element[] = []
    for (let n: Element | null = node; n; n = n.parentElement) chain.unshift(n)
    let bg: Rgba = parse(getComputedStyle(document.body).backgroundColor)
    bg[3] = 1
    const faded: string[] = []
    for (const n of chain) {
      const s = getComputedStyle(n)
      if (s.opacity !== "1") faded.push(String(n.className))
      bg = over(parse(s.backgroundColor), bg)
    }
    const style = getComputedStyle(node)
    return {
      faded,
      ratio: ratio(over(parse(style.color), bg), bg),
      borderRatio: ratio(over(parse(style.borderTopColor), bg), bg),
    }
  })

const open = async (page: Page, dark: boolean) => {
  await page.route(
    (url) => url.pathname === "/cancel.json",
    (route) => route.fulfill({ json: doc })
  )
  const params = new URLSearchParams({
    url: "/cancel.json",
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

test.describe("Cancel button", () => {
  test("dark: pale red and readable on every method tint", async ({ page }) => {
    await open(page, true)
    for (const cls of CLASSES) {
      const cancel = page.locator(`.${cls} .try-out__btn.cancel`).first()
      await expect(cancel, cls).toBeVisible()
      await expect(cancel, cls).toHaveCSS("color", CANCEL)
      await expect(cancel, cls).toHaveCSS("border-top-color", CANCEL)
      const { faded, opaque, ratio } = await contrast(cancel)
      expect(faded, `${cls}: faded ancestors`).toEqual([])
      expect(opaque, `${cls}: opaque background`).toBe(true)
      expect(ratio, cls).toBeGreaterThanOrEqual(MIN_CONTRAST)
    }
  })

  test("dark: a required parameter's asterisk keeps its red", async ({
    page,
  }) => {
    await open(page, true)
    await expect(
      page.locator(".opblock-get .parameter__name.required span")
    ).toHaveCSS("color", REQUIRED_ASTERISK)
  })

  test("light: readable on every method tint", async ({ page }) => {
    await open(page, false)
    for (const cls of CLASSES) {
      const cancel = page.locator(`.${cls} .try-out__btn.cancel`).first()
      await expect(cancel, cls).toBeVisible()
      await expect(cancel, cls).toHaveCSS("color", LIGHT_CANCEL)
      await expect(cancel, cls).toHaveCSS("border-top-color", LIGHT_CANCEL)
      const { faded, ratio, borderRatio } = await measureLight(cancel)
      expect(faded, `${cls}: faded ancestors`).toEqual([])
      expect(ratio, `${cls} text`).toBeGreaterThanOrEqual(MIN_CONTRAST)
      expect(borderRatio, `${cls} border`).toBeGreaterThanOrEqual(3)
    }
  })

  test("OAS2 body Cancel: readable in light and dark", async ({ page }) => {
    await page.route(
      (url) => url.pathname === "/cancel-body.json",
      (route) => route.fulfill({ json: bodyDoc })
    )
    await page.goto(
      "/?url=/cancel-body.json&docExpansion=full&tryItOutEnabled=true"
    )
    await page.addStyleTag({
      content: "*{transition:none!important;animation:none!important}",
    })
    const cancel = page.locator(".btn.cancel.body-param__example-edit")
    await expect(cancel).toBeVisible()

    await expect(cancel).toHaveCSS("color", LIGHT_CANCEL)
    const light = await measureLight(cancel)
    expect(light.ratio, "light text").toBeGreaterThanOrEqual(MIN_CONTRAST)
    expect(light.borderRatio, "light border").toBeGreaterThanOrEqual(3)

    await page.evaluate(() =>
      document.documentElement.classList.add("dark-mode")
    )
    await expect(cancel).toHaveCSS("color", CANCEL)
    await expect(cancel).toHaveCSS("border-top-color", CANCEL)
    // The dark tint is opaque, so the light measure is exact here too.
    const dark = await measureLight(cancel)
    expect(dark.ratio, "dark text").toBeGreaterThanOrEqual(MIN_CONTRAST)
  })
})
