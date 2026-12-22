/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
import type { Locator, Page } from "@playwright/test"

const MIN_CONTRAST = 4.5

const operation = {
  summary: "s",
  responses: { 200: { description: "ok" } },
}
const doc = {
  openapi: "3.0.4",
  info: { title: "t", version: "1" },
  paths: {
    "/trace": { trace: operation },
    "/head": { head: operation },
  },
}

// Ignores alpha, so assert the background is opaque before using it.
const contrastOn = (el: Locator, backgroundSelector: string) =>
  el.evaluate((e, selector) => {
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
    const fg = luminance(getComputedStyle(e).color)
    const bg = luminance(getComputedStyle(e.closest(selector)!).backgroundColor)
    return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)
  }, backgroundSelector)

const open = async (page: Page, dark: boolean) => {
  await page.route(
    (url) => url.pathname === "/trace-and-head.json",
    (route) => route.fulfill({ json: doc })
  )
  await page.goto("/?url=/trace-and-head.json")
  // .btn has `transition: all 0.3s` and Try it out swaps to Cancel.
  await page.addStyleTag({
    content: "*{transition:none!important;animation:none!important}",
  })
  if (dark) {
    await page.evaluate(() =>
      document.documentElement.classList.add("dark-mode")
    )
  }
  await page.locator(".opblock-trace .opblock-summary-control").click()
}

test.describe("TRACE operation colours", () => {
  test("dark mode: dark header and readable headings and buttons", async ({
    page,
  }) => {
    await open(page, true)
    const trace = page.locator(".opblock-trace")
    const header = trace.locator(".opblock-section-header").first()

    await expect(header).toHaveCSS("background-color", "rgb(42, 46, 48)")
    await expect(
      trace.locator(".responses-wrapper .opblock-section-header")
    ).toHaveCSS("background-color", "rgb(42, 46, 48)")
    await expect(trace).toHaveCSS("background-color", "rgb(34, 37, 39)")
    await expect(trace).toHaveCSS("border-color", "rgb(67, 75, 79)")
    await expect(trace.locator(".opblock-summary-method")).toHaveCSS(
      "background-color",
      "rgb(140, 150, 154)"
    )

    const texts = {
      Parameters: trace.locator(".opblock-title > span", {
        hasText: "Parameters",
      }),
      Responses: trace.locator(".responses-wrapper h4", {
        hasText: "Responses",
      }),
      "Try it out": trace.locator(".try-out__btn"),
    }
    for (const [name, el] of Object.entries(texts)) {
      const ratio = await contrastOn(el.first(), ".opblock-section-header")
      expect(ratio, name).toBeGreaterThanOrEqual(MIN_CONTRAST)
    }

    await trace.locator(".try-out__btn").click()
    const cancel = trace.locator(".try-out__btn.cancel")
    await expect(cancel).toHaveCSS("color", "rgb(255, 155, 155)")
    expect(
      await contrastOn(cancel, ".opblock-section-header"),
      "Cancel"
    ).toBeGreaterThanOrEqual(MIN_CONTRAST)

    await cancel.click()
    await expect(trace.locator(".try-out__btn:not(.cancel)")).toBeVisible()
    await expect(header).toHaveCSS("background-color", "rgb(42, 46, 48)")
  })

  test("light mode: TRACE is styled like HEAD, not black and untinted", async ({
    page,
  }) => {
    await open(page, false)
    await page.locator(".opblock-head .opblock-summary-control").click()
    const trace = page.locator(".opblock-trace")
    const head = page.locator(".opblock-head")
    const badge = trace.locator(".opblock-summary-method")

    await expect(badge).toHaveCSS("background-color", "rgb(144, 18, 254)")
    await expect(trace).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    expect(
      await badge.evaluate((e) => {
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
        const s = getComputedStyle(e)
        const fg = luminance(s.color)
        const bg = luminance(s.backgroundColor)
        return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)
      }),
      "badge text"
    ).toBeGreaterThanOrEqual(MIN_CONTRAST)

    for (const [selector, property] of [
      ["", "border-color"],
      ["", "background-color"],
      [".opblock-summary-method", "background-color"],
    ]) {
      const read = (op: Locator) =>
        (selector ? op.locator(selector) : op).evaluate(
          (e, p) => getComputedStyle(e).getPropertyValue(p),
          property
        )
      expect(await read(trace), `${selector} ${property}`).toBe(
        await read(head)
      )
    }
  })
})
