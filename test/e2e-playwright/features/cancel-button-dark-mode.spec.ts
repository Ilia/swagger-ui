/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
import type { Locator, Page } from "@playwright/test"

const MIN_CONTRAST = 4.5
const CANCEL = "rgb(255, 155, 155)"
const LIGHT_CANCEL = "rgb(255, 96, 96)"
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

  test("light: unchanged", async ({ page }) => {
    await open(page, false)
    await expect(page.locator(".opblock-post .try-out__btn.cancel")).toHaveCSS(
      "color",
      LIGHT_CANCEL
    )
  })
})
