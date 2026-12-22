/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
import type { Locator, Page } from "@playwright/test"

const PETSTORE_URL = "/?url=/documents/features/petstore-only-pet.openapi.yaml"
const MIN_CONTRAST = 3
const OPERATION = "#operations-pet-addPet"
const GREY = "rgb(140, 150, 154)" // $neutral-50
const GREEN = "rgb(62, 206, 144)" // $authorize-button
const BLUE = "rgb(81, 168, 255)" // $link
const RED = "rgb(255, 95, 95)" // $error-30
const DISABLED = "rgb(32, 34, 37)" // $textarea-disabled

const open = async (page: Page, colorScheme: "dark" | "light") => {
  await page.emulateMedia({ colorScheme })
  await page.goto(PETSTORE_URL)
  if (colorScheme === "dark")
    await expect(page.locator("#swagger-ui.dark-mode")).toHaveCount(1)
  // Invalid fields play a shake animation.
  await page.addStyleTag({
    content: "*{transition:none!important;animation:none!important}",
  })
}

const textareaOf = async (
  page: Page,
  swaggerUi: {
    toggleOperation: (s: string) => Promise<void>
    tryItOut: () => Promise<void>
  }
) => {
  await swaggerUi.toggleOperation(OPERATION)
  await swaggerUi.tryItOut()
  const textarea = page.locator(`${OPERATION} textarea.body-param__text`)
  await expect(textarea).toBeVisible()
  return textarea
}

// Ratio of an element's border-top-color to the background of the given
// ancestor (or itself, with "&"). Ignores alpha, so it asserts the background
// is opaque first.
const borderContrastOn = (el: Locator, backgroundSelector: string) =>
  el.evaluate((e, selector) => {
    const parse = (rgb: string) => rgb.match(/[\d.]+/g)!.map(Number)
    const luminance = (rgb: string) => {
      const [r, g, b] = parse(rgb)
        .slice(0, 3)
        .map((c) => {
          const s = c / 255
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
        })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const bgEl = selector === "&" ? e : e.closest(selector)!
    const bg = getComputedStyle(bgEl).backgroundColor
    const alpha = parse(bg)[3] ?? 1
    if (alpha !== 1)
      throw new Error(`${selector} background is not opaque: ${bg}`)
    const fg = luminance(getComputedStyle(e).borderTopColor)
    const back = luminance(bg)
    return (Math.max(fg, back) + 0.05) / (Math.min(fg, back) + 0.05)
  }, backgroundSelector)

const border = async (el: Locator) => ({
  color: await el.evaluate((e) => getComputedStyle(e).borderTopColor),
  width: await el.evaluate((e) => getComputedStyle(e).borderTopWidth),
})

test.describe("Dark mode form edges", () => {
  test("request body box has a visible edge, and focus, disabled and invalid stay distinct", async ({
    page,
    swaggerUi,
  }) => {
    await open(page, "dark")
    const textarea = await textareaOf(page, swaggerUi)

    // 1. Normal edge
    expect(await border(textarea)).toEqual({ color: GREY, width: "1px" })
    expect(await borderContrastOn(textarea, "&")).toBeGreaterThanOrEqual(
      MIN_CONTRAST
    )
    expect(await borderContrastOn(textarea, ".opblock")).toBeGreaterThanOrEqual(
      MIN_CONTRAST
    )

    // 5. Disabled (before invalid: .invalid would win over [disabled])
    await textarea.evaluate((e) => e.setAttribute("disabled", ""))
    expect(await border(textarea)).toEqual({ color: DISABLED, width: "1px" })
    await expect(textarea).toHaveCSS("background-color", DISABLED)
    await textarea.evaluate((e) => e.removeAttribute("disabled"))

    // 4. Focus
    await textarea.focus()
    expect(await border(textarea)).toEqual({ color: BLUE, width: "1px" })

    // 3. Invalid
    await textarea.fill("")
    await page.locator(`${OPERATION} .execute.opblock-control__btn`).click()
    await expect(textarea).toHaveClass(/(^|\s)invalid(\s|$)/)
    expect(await border(textarea)).toEqual({ color: RED, width: "1px" })
  })

  test("URL field has a visible edge", async ({ page }) => {
    await open(page, "dark")
    const input = page.locator(".download-url-input")
    await expect(input).toBeVisible()

    expect(await border(input)).toEqual({ color: GREEN, width: "2px" })
    expect(await borderContrastOn(input, "&")).toBeGreaterThanOrEqual(
      MIN_CONTRAST
    )
    expect(await borderContrastOn(input, ".topbar")).toBeGreaterThanOrEqual(
      MIN_CONTRAST
    )
  })
})

test.describe("Light mode form edges", () => {
  test("request body box has no border and the URL field keeps its green", async ({
    page,
    swaggerUi,
  }) => {
    await open(page, "light")
    const textarea = await textareaOf(page, swaggerUi)
    await expect(textarea).toHaveCSS("border-top-style", "none")
    await expect(page.locator(".download-url-input")).toHaveCSS(
      "border-top-color",
      "rgb(98, 160, 63)"
    )
  })
})
