/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
import type { Locator, Page } from "@playwright/test"

const MIN_CONTRAST = 4.5
const DEPRECATED = "rgb(255, 155, 155)"
const EXTENSION = "rgb(183, 188, 191)"
const LIGHT_DEPRECATED = "rgb(255, 0, 0)"
const LIGHT_EXTENSION = "rgb(128, 128, 128)"

const ok = { responses: { 200: { description: "ok" } } }
const withParam = {
  ...ok,
  parameters: [
    {
      name: "p",
      in: "query",
      deprecated: true,
      "x-note": "n",
      schema: { type: "string", minLength: 2 },
    },
  ],
}

const doc = {
  openapi: "3.2.0",
  info: { title: "t", version: "1" },
  paths: {
    "/a": {
      get: withParam,
      post: withParam,
      put: withParam,
      delete: withParam,
      patch: withParam,
      head: withParam,
      options: withParam,
      trace: withParam,
      query: withParam,
      additionalOperations: { COPY: withParam },
    },
    "/old": { get: { ...withParam, deprecated: true } },
    "/form": {
      post: {
        ...ok,
        requestBody: {
          content: {
            "application/x-www-form-urlencoded": {
              schema: {
                type: "object",
                properties: {
                  f: { type: "string", deprecated: true, minLength: 2 },
                },
              },
            },
          },
        },
      },
    },
  },
}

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

// Opacity 1 on the element and every ancestor, an opaque operation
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
    const bg = getComputedStyle(e.closest(".opblock")!).backgroundColor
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
    (url) => url.pathname === "/labels.json",
    (route) => route.fulfill({ json: doc })
  )
  const params = new URLSearchParams({
    url: "/labels.json",
    docExpansion: "full",
    showCommonExtensions: "true",
    showExtensions: "true",
  })
  await page.goto(`/?${params}`)
  await page.addStyleTag({
    content: "*{transition:none!important;animation:none!important}",
  })
  if (dark) {
    await page.evaluate(() =>
      document.documentElement.classList.add("dark-mode")
    )
  }
}

const checkLabel = async (label: Locator, color: string, name: string) => {
  await expect(label, name).toBeVisible()
  await expect(label, name).toHaveCSS("color", color)
  const { faded, opaque, ratio } = await contrast(label)
  expect(faded, `${name}: faded ancestors`).toEqual([])
  expect(opaque, `${name}: opaque background`).toBe(true)
  expect(ratio, name).toBeGreaterThanOrEqual(MIN_CONTRAST)
}

const deprecated = (scope: Locator) =>
  scope.locator(".parameter__deprecated", { hasText: /^deprecated$/ }).first()
const extension = (scope: Locator, text: string) =>
  scope.locator(".parameter__extension", { hasText: text }).first()

test.describe("Parameter labels", () => {
  test("dark: deprecated label is pale red and readable on every method tint", async ({
    page,
  }) => {
    await open(page, true)
    for (const cls of CLASSES) {
      await checkLabel(
        deprecated(page.locator(`.${cls}`).first()),
        DEPRECATED,
        cls
      )
    }
  })

  test("dark: limits and extensions are muted and readable on every method tint", async ({
    page,
  }) => {
    await open(page, true)
    for (const cls of CLASSES) {
      const op = page.locator(`.${cls}`).first()
      await checkLabel(extension(op, "minLength: 2"), EXTENSION, `${cls} limit`)
      await checkLabel(extension(op, "x-note: n"), EXTENSION, `${cls} x-`)
    }
  })

  test("dark: request-body form row", async ({ page }) => {
    await open(page, true)
    const row = page
      .locator(".opblock-post", { has: page.locator('[data-path="/form"]') })
      .locator("tr[data-property-name]")
    await checkLabel(deprecated(row), DEPRECATED, "form deprecated")
    await checkLabel(extension(row, "minLength: 2"), EXTENSION, "form limit")
  })

  test("light: unchanged", async ({ page }) => {
    await open(page, false)
    const op = page.locator(".opblock-get").first()
    await expect(deprecated(op)).toHaveCSS("color", LIGHT_DEPRECATED)
    await expect(extension(op, "minLength: 2")).toHaveCSS(
      "color",
      LIGHT_EXTENSION
    )
  })
})
