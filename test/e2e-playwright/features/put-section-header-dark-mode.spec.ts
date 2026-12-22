/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
import type { Locator } from "@playwright/test"

const MIN_CONTRAST = 4.5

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

const HEADER = ".opblock-section-header"

test.describe("PUT section headers in dark mode", () => {
  test("dark header, readable text, unchanged accent", async ({ page }) => {
    await page.goto("/?url=/documents/features/petstore-only-pet.openapi.yaml")
    // .btn has `transition: all 0.3s` and Try it out swaps to Cancel.
    await page.addStyleTag({
      content: "*{transition:none!important;animation:none!important}",
    })
    await page.evaluate(() =>
      document.documentElement.classList.add("dark-mode")
    )
    await page
      .locator("#operations-pet-updatePet .opblock-summary-control")
      .click()
    const put = page.locator("#operations-pet-updatePet")
    expect(await put.evaluate((e) => e.classList.contains("opblock-put"))).toBe(
      true
    )

    const header = put.locator(HEADER).first()
    const responsesHeader = put.locator(`.responses-wrapper ${HEADER}`)
    await expect(header).toHaveCSS("background-color", "rgb(66, 40, 28)")
    await expect(responsesHeader).toHaveCSS(
      "background-color",
      "rgb(66, 40, 28)"
    )

    const texts = {
      Parameters: put.locator(".opblock-title > span", {
        hasText: "Parameters",
      }),
      Responses: put.locator(".responses-wrapper h4", { hasText: "Responses" }),
      "Try it out": put.locator(".try-out__btn"),
    }
    for (const [name, el] of Object.entries(texts)) {
      const ratio = await contrastOn(el.first(), HEADER)
      expect(ratio, name).toBeGreaterThanOrEqual(MIN_CONTRAST)
    }

    await put.locator(".try-out__btn").click()
    const cancel = put.locator(".try-out__btn.cancel")
    await expect(cancel).toHaveCSS("color", "rgb(255, 155, 155)")
    expect(await contrastOn(cancel, HEADER), "Cancel").toBeGreaterThanOrEqual(
      MIN_CONTRAST
    )

    const requestBodyHeader = put.locator(
      `.opblock-section-request-body ${HEADER}`
    )
    // Try it out is on now: every header keeps the colour and its text.
    for (const h of [header, responsesHeader, requestBodyHeader]) {
      await expect(h).toHaveCSS("background-color", "rgb(66, 40, 28)")
    }
    for (const name of ["Parameters", "Responses"] as const) {
      expect(
        await contrastOn(texts[name].first(), HEADER),
        `${name} (Try it out on)`
      ).toBeGreaterThanOrEqual(MIN_CONTRAST)
    }
    expect(
      await contrastOn(requestBodyHeader.locator("h4").first(), HEADER),
      "Request body"
    ).toBeGreaterThanOrEqual(MIN_CONTRAST)

    // The accent and summary row keep their colours.
    await expect(put).toHaveCSS("background-color", "rgb(39, 32, 30)")
    await expect(put).toHaveCSS("border-color", "rgb(82, 53, 36)")
    await expect(put.locator(".opblock-summary-method")).toHaveCSS(
      "background-color",
      "rgb(255, 125, 53)"
    )
    expect(
      await put
        .locator(".tab-item.active h4 span")
        .first()
        .evaluate((e) => getComputedStyle(e, "::after").backgroundColor),
      "active tab underline"
    ).toBe("rgb(255, 125, 53)")
  })
})
