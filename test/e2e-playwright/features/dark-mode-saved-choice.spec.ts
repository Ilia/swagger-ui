/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
import type { Page } from "@playwright/test"

const KEY = "swagger-ui-theme"
const LIGHT = "Switch to light mode" // the name in dark mode
const stored = (page: Page) =>
  page.evaluate((key) => localStorage.getItem(key), KEY)
const seed = (page: Page, value: string) =>
  page.addInitScript(([key, v]) => localStorage.setItem(key, v), [KEY, value])

const toggle = (page: Page, name: "light" | "dark") =>
  page.getByRole("button", { name: `Switch to ${name} mode`, exact: true })

async function expectMode(page: Page, mode: "light" | "dark") {
  const dark = mode === "dark"
  const label = `Switch to ${dark ? "light" : "dark"} mode`
  const button = toggle(page, dark ? "light" : "dark")
  await expect(button).toBeVisible()
  await expect(button).toHaveAttribute("aria-label", label)
  await expect(button).toHaveAttribute("title", label)
  if (dark) {
    await expect(page.locator("#swagger-ui")).toHaveClass(/dark-mode/)
  } else {
    await expect(page.locator("#swagger-ui")).not.toHaveClass(/dark-mode/)
  }
}

test.describe("Dark mode saved choice", () => {
  test("a click to light survives a reload with the OS dark", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" })
    await page.goto("/")
    await toggle(page, "light").click()
    await expectMode(page, "light")

    await page.reload()
    await expectMode(page, "light")

    await toggle(page, "dark").click()
    await expectMode(page, "dark")
    expect(await stored(page)).toBe("dark")
  })

  test("a click to dark survives a reload with the OS light", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" })
    await page.goto("/")
    await toggle(page, "dark").click()
    await expectMode(page, "dark")

    await page.reload()
    await expectMode(page, "dark")
  })

  for (const mode of [undefined, "dark", "light"]) {
    test(`nothing is stored before a click (defaultMode ${mode ?? "unset"})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: "dark" })
      await page.goto(mode ? `/?theme.defaultMode=${mode}` : "/")
      const button = page.getByRole("button", {
        name: /Switch to (light|dark) mode/,
      })
      await expect(button).toBeVisible()
      expect(await stored(page)).toBeNull()

      const wasDark = (await button.getAttribute("aria-label")) === LIGHT
      await button.click()
      expect(await stored(page)).toBe(wasDark ? "light" : "dark")
    })
  }

  test("a saved choice wins over the setting and the OS, without a flash", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" })
    await seed(page, "light")
    await page.addInitScript(() => {
      const w = window as unknown as Record<string, boolean>
      new MutationObserver(() => {
        const mount = document.getElementById("swagger-ui")
        if (mount?.classList.contains("dark-mode")) w.__sawDark = true
        const button = document.querySelector(".dark-mode-toggle button")
        if (button?.getAttribute("aria-label") === "Switch to light mode") {
          w.__sawLightLabel = true
        }
      }).observe(document, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["class", "aria-label"],
      })
    })
    await page.goto("/?theme.defaultMode=dark")
    await expectMode(page, "light")
    const saw = await page.evaluate(() => {
      const w = window as unknown as Record<string, boolean>
      return [w.__sawDark, w.__sawLightLabel]
    })
    expect(saw).toEqual([undefined, undefined])

    const other = await page.context().newPage()
    await other.emulateMedia({ colorScheme: "light" })
    await other.addInitScript(
      ([key, v]) => localStorage.setItem(key, v),
      [KEY, "dark"]
    )
    await other.goto("/?theme.defaultMode=light")
    await expectMode(other, "dark")
  })

  test("an invalid saved value is ignored and left alone", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" })
    await seed(page, "blue")
    await page.goto("/")
    await expectMode(page, "dark")
    expect(await stored(page)).toBe("blue")
  })

  test.describe("another page in the same browser context", () => {
    test.use({ colorScheme: "dark" })

    test("starts in the clicked mode", async ({ page, context }) => {
      await page.goto("/")
      await toggle(page, "light").click()
      await expectMode(page, "light")

      const second = await context.newPage()
      await second.goto("/")
      await expectMode(second, "light")
    })
  })

  test("Space on the focused toggle saves like a click", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" })
    await page.goto("/")
    const button = toggle(page, "light")
    await button.focus()
    await page.keyboard.press("Space")

    await expectMode(page, "light")
    await expect(toggle(page, "dark")).toBeFocused()
    expect(await stored(page)).toBe("light")

    await page.reload()
    await expectMode(page, "light")
  })
})
