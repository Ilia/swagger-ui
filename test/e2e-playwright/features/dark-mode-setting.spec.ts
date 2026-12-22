/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"

const LIGHT = "Switch to light mode" // the name in dark mode
const DARK = "Switch to dark mode" // the name in light mode

type Scheme = "light" | "dark"
type Mode = "light" | "dark" | "system" | undefined

const url = (mode: Mode, extra = "") =>
  `/?${mode ? `theme.defaultMode=${mode}&` : ""}${extra}`

test.describe("Dark mode setting (theme.defaultMode)", () => {
  const cases: Array<[Mode, Scheme, boolean]> = [
    ["light", "dark", false],
    ["light", "light", false],
    ["dark", "light", true],
    ["dark", "dark", true],
    ["system", "dark", true],
    ["system", "light", false],
    // nothing set: follows the OS, as before
    [undefined, "dark", true],
    [undefined, "light", false],
  ]

  for (const [mode, scheme, expectDark] of cases) {
    test(`mode ${mode ?? "unset"} with the OS ${scheme} is ${expectDark ? "dark" : "light"}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await page.goto(url(mode))

      const mount = page.locator("#swagger-ui")
      if (expectDark) {
        await expect(mount).toHaveClass(/dark-mode/)
      } else {
        await expect(page.locator(".swagger-ui").first()).toBeVisible()
        await expect(mount).not.toHaveClass(/dark-mode/)
      }
      await expect(
        page.getByRole("button", {
          name: expectDark ? LIGHT : DARK,
          exact: true,
        })
      ).toBeVisible()
    })
  }

  test("falls back to the OS for an unknown value", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" })
    await page.goto(url("blue" as Mode))

    await expect(page.locator("#swagger-ui")).toHaveClass(/dark-mode/)
  })

  test("the toggle still switches a fixed mode", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" })
    await page.goto(url("light"))

    const toggle = page.getByRole("button", { name: "Switch to dark mode" })
    await toggle.click()
    await expect(page.locator("#swagger-ui")).toHaveClass(/dark-mode/)

    await page.getByRole("button", { name: "Switch to light mode" }).click()
    await expect(page.locator("#swagger-ui")).not.toHaveClass(/dark-mode/)
  })
})
