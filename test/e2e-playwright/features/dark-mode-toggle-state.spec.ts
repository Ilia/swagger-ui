/**
 * @prettier
 */
import type { Page } from "@playwright/test"
import { test, expect } from "../support/fixtures"

const LIGHT = "Switch to light mode"
const DARK = "Switch to dark mode"

type Win = {
  ui: { themeActions: { setDarkMode: (dark: boolean) => void } }
  uiA: { themeActions: { setDarkMode: (dark: boolean) => void } }
}

const SAVED = () => localStorage.getItem("swagger-ui-theme")

test.describe("The toggle shows the real mode", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" })
  })

  test("starts dark from the config while the OS is light", async ({
    page,
  }) => {
    await page.goto("/?theme.defaultMode=dark")

    const button = page.locator(".dark-mode-toggle button")
    await expect(button).toHaveAttribute("aria-pressed", "true")
    await expect(button).toHaveAttribute("aria-label", LIGHT)
    await expect(button).toHaveAttribute("title", LIGHT)
    await expect(page.locator("#swagger-ui")).toHaveClass(/dark-mode/)
  })

  test("follows the system action, then the next click goes from there", async ({
    page,
  }) => {
    await page.goto("/?theme.defaultMode=light")

    const button = page.locator(".dark-mode-toggle button")
    await expect(button).toHaveAttribute("aria-pressed", "false")
    await page.evaluate(() =>
      (window as unknown as Win).ui.themeActions.setDarkMode(true)
    )

    await expect(button).toHaveAttribute("aria-pressed", "true")
    await expect(button).toHaveAttribute("aria-label", LIGHT)
    await expect(button).toHaveAttribute("title", LIGHT)
    await expect(page.locator("#swagger-ui")).toHaveClass(/dark-mode/)
    expect(await page.evaluate(SAVED)).toBeNull()

    await button.click()
    await expect(button).toHaveAttribute("aria-pressed", "false")
    await expect(button).toHaveAttribute("aria-label", DARK)
    await expect(button).toHaveAttribute("title", DARK)
    await expect(page.locator("#swagger-ui")).not.toHaveClass(/dark-mode/)
  })

  test("two instances on one page each match their own mode", async ({
    page,
  }) => {
    await page.goto("/pages/two-instances/")

    const mountA = page.locator("#swagger-ui-a")
    const mountB = page.locator("#swagger-ui-b")
    const buttonA = page.locator("#swagger-ui-a .dark-mode-toggle button")
    const buttonB = page.locator("#swagger-ui-b .dark-mode-toggle button")
    const svg = (page: Page, id: string) =>
      page
        .locator(`${id} .dark-mode-toggle button svg`)
        .evaluate((el) => el.outerHTML)
    const expectState = async (
      button: typeof buttonA,
      mount: typeof mountA,
      dark: boolean
    ) => {
      const label = dark ? LIGHT : DARK
      await expect(button).toHaveAttribute("aria-pressed", String(dark))
      await expect(button).toHaveAttribute("aria-label", label)
      await expect(button).toHaveAttribute("title", label)
      if (dark) await expect(mount).toHaveClass(/dark-mode/)
      else await expect(mount).not.toHaveClass(/dark-mode/)
      await expect(page.locator("html")).not.toHaveClass(/dark-mode/)
    }

    // Both are mounted before any click.
    await expectState(buttonA, mountA, true)
    await expectState(buttonB, mountB, false)
    const darkSvg = await svg(page, "#swagger-ui-a")
    const lightSvg = await svg(page, "#swagger-ui-b")
    expect(darkSvg).not.toBe(lightSvg)

    await buttonB.click()
    await expectState(buttonB, mountB, true)
    await expectState(buttonA, mountA, true)
    expect(await svg(page, "#swagger-ui-b")).toBe(darkSvg)
    expect(await svg(page, "#swagger-ui-a")).toBe(darkSvg)

    await page.evaluate(() =>
      (window as unknown as Win).uiA.themeActions.setDarkMode(false)
    )
    await expectState(buttonA, mountA, false)
    await expectState(buttonB, mountB, true)
    expect(await svg(page, "#swagger-ui-a")).toBe(lightSvg)
    expect(await svg(page, "#swagger-ui-b")).toBe(darkSvg)
  })
})
