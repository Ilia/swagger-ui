/**
 * @prettier
 */
import type { Page } from "@playwright/test"
import { test, expect } from "../support/fixtures"

const LIGHT = "Switch to light mode" // the name in dark mode
const DARK = "Switch to dark mode" // the name in light mode

type Win = {
  ui: {
    themeSelectors: { isDarkMode: () => boolean | undefined }
    themeActions: { setDarkMode: (dark: boolean) => void }
  }
}

const isDarkMode = (page: Page) =>
  page.evaluate(() => (window as unknown as Win).ui.themeSelectors.isDarkMode())

test.describe("A bare toggle in a custom top bar, with the two bundles", () => {
  test("shares the theme state with the page and the API", async ({ page }) => {
    const errors: Error[] = []
    page.on("pageerror", (e) => errors.push(e))
    await page.emulateMedia({ colorScheme: "light" })
    await page.goto("/pages/bare-toggle/")

    const button = page.locator(".dark-mode-toggle button")
    const mount = page.locator("#swagger-ui")
    await expect(button).toBeVisible()
    await expect(button).toHaveAttribute("aria-label", DARK)
    expect(errors).toEqual([])

    const agree = async (dark: boolean) => {
      if (dark) await expect(mount).toHaveClass(/dark-mode/)
      else await expect(mount).not.toHaveClass(/dark-mode/)
      await expect(button).toHaveAttribute("aria-label", dark ? LIGHT : DARK)
      expect(await isDarkMode(page)).toBe(dark)
    }

    await button.click()
    await agree(true)

    await page.evaluate(() =>
      (window as unknown as Win).ui.themeActions.setDarkMode(false)
    )
    await agree(false)

    await button.focus()
    await page.keyboard.press("Enter")
    await agree(true)
  })
})
