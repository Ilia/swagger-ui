/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
import type { Locator, Page } from "@playwright/test"

const MIN_CONTRAST = 4.5
const DEPRECATED_BADGE = "rgb(140, 150, 154)"
const GET_BADGE = "rgb(85, 161, 255)"

const doc = {
  openapi: "3.0.3",
  info: { title: "t", version: "1" },
  paths: {
    // No `default` response: with one, every status counts as documented and
    // "Undocumented" would never render.
    "/old": {
      get: {
        operationId: "oldOp",
        deprecated: true,
        summary: "Old",
        description: "Operation `code` and [link](http://e.com)",
        responses: { 200: { description: "ok" } },
      },
    },
    "/new": {
      get: { summary: "New", responses: { 200: { description: "ok" } } },
      trace: { summary: "Trace", responses: { 200: { description: "ok" } } },
    },
  },
}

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

// Opacity 1 on the element and every ancestor, then the contrast against the
// nearest opaque ancestor background. The text colour is only trustworthy
// once nothing above it is translucent.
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
    let bgEl: Element | null = e
    while (
      bgEl &&
      /^rgba\(.*, 0\)$|^transparent$/.test(
        getComputedStyle(bgEl).backgroundColor
      )
    ) {
      bgEl = bgEl.parentElement
    }
    const bg = getComputedStyle(bgEl!).backgroundColor
    const opaque = /^rgb\(/.test(bg)
    const fg = luminance(getComputedStyle(e).color)
    const bgL = luminance(bg)
    return {
      faded,
      opaque,
      ratio: (Math.max(fg, bgL) + 0.05) / (Math.min(fg, bgL) + 0.05),
    }
  })

const expectReadable = async (name: string, el: Locator) => {
  await expect(el.first(), name).toBeVisible()
  const { faded, opaque, ratio } = await contrast(el.first())
  expect(faded, `${name}: faded ancestors`).toEqual([])
  expect(opaque, `${name}: opaque background`).toBe(true)
  expect(ratio, name).toBeGreaterThanOrEqual(MIN_CONTRAST)
}

const open = async (page: Page, query = "") => {
  await page.route(
    (url) => url.pathname === "/deprecated.json",
    (route) => route.fulfill({ json: doc })
  )
  await page.goto(`/?url=/deprecated.json${query}`)
  // .btn has `transition: all 0.3s` and Try it out swaps to Cancel.
  await page.addStyleTag({
    content: "*{transition:none!important;animation:none!important}",
  })
  await page.evaluate(() => document.documentElement.classList.add("dark-mode"))
}

test.describe("deprecated operation, dark mode", () => {
  test("collapsed: deprecated reads differently from active GET and TRACE", async ({
    page,
  }) => {
    await open(page)
    const old = page.locator(".opblock-deprecated")
    const get = page.locator(".opblock-get")
    const trace = page.locator(".opblock-trace")
    const path = ".opblock-summary-path, .opblock-summary-path__deprecated"
    const badge = ".opblock-summary-method"

    await expect(old.locator(badge)).toHaveCSS(
      "background-color",
      DEPRECATED_BADGE
    )
    await expect(get.locator(badge)).toHaveCSS("background-color", GET_BADGE)
    await expect(old.locator(path)).toHaveCSS(
      "text-decoration-line",
      "line-through"
    )
    await expect(get.locator(path)).not.toHaveCSS(
      "text-decoration-line",
      "line-through"
    )
    await expect(trace.locator(badge)).toHaveCSS(
      "background-color",
      DEPRECATED_BADGE
    )
    await expect(trace.locator(path)).not.toHaveCSS(
      "text-decoration-line",
      "line-through"
    )
    await expect(old.locator(badge)).toHaveText("GET")
    await expect(trace.locator(badge)).toHaveText("TRACE")
  })

  test("expanded: full strength text, grey badge, still struck through", async ({
    page,
  }) => {
    await open(page)
    const old = page.locator(".opblock-deprecated")
    await old.locator(".opblock-summary-control").click()

    await expect(old).toHaveCSS("opacity", "1")
    const badge = old.locator(".opblock-summary-method")
    await expect(badge).toHaveCSS("background-color", DEPRECATED_BADGE)
    await expect(old.locator(".opblock-summary-path__deprecated")).toHaveCSS(
      "text-decoration-line",
      "line-through"
    )

    const texts: Record<string, Locator> = {
      "badge text": badge,
      path: old.locator(".opblock-summary-path__deprecated"),
      summary: old.locator(".opblock-summary-description"),
      "Warning: Deprecated": old.locator(".opblock-title_normal", {
        hasText: "Warning: Deprecated",
      }),
      "description p": old.locator(".opblock-description-wrapper p", {
        hasText: "Operation",
      }),
      "inline code": old.locator(".opblock-description-wrapper p code"),
      link: old.locator(".opblock-description-wrapper p a"),
      "Parameters h4": old.locator(".opblock-section-header h4").first(),
      "Responses h4": old.locator(".responses-wrapper h4"),
      "Try it out": old.locator(".try-out__btn"),
      "No parameters": old.locator(".opblock-description-wrapper p", {
        hasText: "No parameters",
      }),
      status: old.locator(".response-col_status"),
      "response description p": old.locator(
        ".responses-table .response-col_description p"
      ),
      "No links": old.locator(".response-col_links i"),
    }
    for (const [name, el] of Object.entries(texts)) {
      await expectReadable(name, el)
    }

    // The badge must also stand out from the card it sits on (UI part, 3:1).
    const [badgeBg, cardBg] = await Promise.all([
      badge.evaluate((e) => getComputedStyle(e).backgroundColor),
      old.evaluate((e) => getComputedStyle(e).backgroundColor),
    ])
    const [a, b] = [luminance(badgeBg), luminance(cardBg)]
    expect(
      (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
      "badge against operation"
    ).toBeGreaterThanOrEqual(3)
  })

  test("theme switch: no fade in either mode, badge follows the theme without a reload", async ({
    page,
  }) => {
    await open(page)
    const old = page.locator(".opblock-deprecated")
    await old.locator(".opblock-summary-control").click()
    const html = page.locator("html")

    await html.evaluate((e) => e.classList.remove("dark-mode"))
    await expect(old).toHaveCSS("opacity", "1")
    await expect(old.locator(".opblock-summary-method")).toHaveCSS(
      "background-color",
      "rgb(96, 96, 96)"
    )

    await html.evaluate((e) => e.classList.add("dark-mode"))
    await expect(old).toHaveCSS("opacity", "1")
    await expect(old.locator(".opblock-summary-method")).toHaveCSS(
      "background-color",
      DEPRECATED_BADGE
    )
  })

  test("try it out: Cancel, Execute and Undocumented are readable", async ({
    page,
  }) => {
    await open(page, "&tryItOutEnabled=true")
    const old = page.locator(".opblock-deprecated")
    await old.locator(".opblock-summary-control").click()

    await expectReadable("Cancel", old.locator(".try-out__btn.cancel"))
    await expectReadable("Execute", old.locator(".btn.execute"))

    await page.route(
      (url) => url.pathname === "/old",
      (route) => route.fulfill({ status: 418, body: "x" })
    )
    await old.locator(".btn.execute").click()
    const undocumented = old.locator(".response-undocumented")
    await expectReadable("Undocumented", undocumented)
    await expect(undocumented).toHaveCSS("color", "rgb(228, 230, 230)")
    await expect(old).toHaveCSS("opacity", "1")
  })
})
