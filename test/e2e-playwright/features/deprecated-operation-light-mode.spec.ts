/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
import type { Locator, Page } from "@playwright/test"

const MIN_CONTRAST = 4.5
const BADGE = "rgb(96, 96, 96)"
const GET_BADGE = "rgb(97, 175, 254)"
const CANCEL = "rgb(208, 0, 0)"
const CODE = { color: "rgb(129, 1, 240)", bg: "rgb(242, 242, 242)" }

const doc = {
  openapi: "3.0.3",
  info: { title: "t", version: "1" },
  paths: {
    // No `default` response: with one, every status counts as documented.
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
    },
  },
}

const luminance = (c: number[]) => {
  const [r, g, b] = c.slice(0, 3).map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratioOf = (a: number[], b: number[]) => {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

// Contrast of the text and of the top border against the background they are
// painted on. Alpha counts: every background from <html> down is composited
// over what is behind it, because the light tints are rgba(.., 0.1) and the
// section header is rgba(255, 255, 255, 0.8). `faded` lists every ancestor
// with opacity below 1. Copied from inline-code-method-tints.spec.ts.
const measure = (el: Locator) =>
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
    // The body's colour stands in for the page behind <html>.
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
      bg: bg.slice(0, 3),
      ratio: ratio(over(parse(style.color), bg), bg),
      borderRatio: ratio(over(parse(style.borderTopColor), bg), bg),
      color: style.color,
      background: style.backgroundColor,
      borderColor: style.borderTopColor,
    }
  })

const open = async (page: Page, query = "") => {
  await page.route(
    (url) => url.pathname === "/deprecated-light.json",
    (route) => route.fulfill({ json: doc })
  )
  await page.goto(`/?url=/deprecated-light.json${query}`)
  // .btn has `transition: all 0.3s` and Try it out swaps to Cancel.
  await page.addStyleTag({
    content: "*{transition:none!important;animation:none!important}",
  })
}

test.describe("deprecated operation, light mode", () => {
  test("plain load: no fade, readable, still reads as deprecated", async ({
    page,
  }) => {
    await open(page)
    const old = page.locator(".opblock-deprecated")
    await old.locator(".opblock-summary-control").click()
    const badge = old.locator(".opblock-summary-method")
    const desc = old.locator(".opblock-description-wrapper")
    const table = old.locator(".responses-table")

    const texts: Record<string, Locator> = {
      "badge text": badge,
      path: old.locator(".opblock-summary-path__deprecated"),
      summary: old.locator(".opblock-summary-description"),
      "Warning: Deprecated": old.locator(".opblock-title_normal", {
        hasText: "Warning: Deprecated",
      }),
      "description p": desc.locator("p", { hasText: "Operation" }),
      "inline code": desc.locator("p code"),
      link: desc.locator("p a"),
      "No parameters": desc.locator("p", { hasText: "No parameters" }),
      "Parameters h4": old.locator(".opblock-section-header h4").first(),
      "Responses h4": old.locator(".responses-wrapper h4"),
      "Try it out": old.locator(".try-out__btn"),
      "Code header": table.locator(".responses-header .response-col_status"),
      "Description header": table.locator(
        ".responses-header .response-col_description"
      ),
      "Links header": table.locator(".responses-header .response-col_links"),
      status: table.locator("tr.response .response-col_status"),
      "response description p": table.locator(
        "tr.response .response-col_description p"
      ),
      "No links": table.locator("tr.response .response-col_links i"),
    }
    for (const [name, el] of Object.entries(texts)) {
      await expect(el.first(), name).toBeVisible()
      const { faded, ratio } = await measure(el.first())
      expect(faded, `${name}: faded ancestors`).toEqual([])
      expect(ratio, name).toBeGreaterThanOrEqual(MIN_CONTRAST)
    }

    // Still deprecated: struck-through path, warning, grey badge and border.
    await expect(old.locator(".opblock-summary-path__deprecated")).toHaveCSS(
      "text-decoration-line",
      "line-through"
    )
    await expect(badge).toHaveCSS("background-color", BADGE)
    await expect(old).toHaveCSS("border-top-color", BADGE)
    const card = await measure(old)
    const { background } = await measure(badge)
    expect(
      ratioOf(background.match(/[\d.]+/g)!.map(Number), card.bg),
      "badge against operation"
    ).toBeGreaterThanOrEqual(3)

    // One colour of inline code on every tint, deprecated included.
    const code = await measure(texts["inline code"].first())
    expect(code.color).toBe(CODE.color)
    expect(code.background).toBe(CODE.bg)

    // A GET that is not deprecated keeps its badge and its opacity.
    const get = page.locator(".opblock-get")
    await expect(get).toHaveCSS("opacity", "1")
    await expect(get.locator(".opblock-summary-method")).toHaveCSS(
      "background-color",
      GET_BADGE
    )
  })

  test("try it out: Cancel is deep red and readable", async ({ page }) => {
    await open(page, "&tryItOutEnabled=true")
    const old = page.locator(".opblock-deprecated")
    await old.locator(".opblock-summary-control").click()
    const cancel = old.locator(".try-out__btn.cancel")
    await expect(cancel).toBeVisible()
    await expect(cancel).toHaveCSS("color", CANCEL)
    const { ratio, borderRatio } = await measure(cancel)
    expect(ratio, "Cancel text").toBeGreaterThanOrEqual(MIN_CONTRAST)
    expect(borderRatio, "Cancel border").toBeGreaterThanOrEqual(3)
  })
})
