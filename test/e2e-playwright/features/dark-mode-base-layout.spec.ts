/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"

interface TestWindow {
  __firstDark?: boolean
  __marker?: boolean
  ui: { themeActions: { setDarkMode: (isDark: boolean) => void } }
}

type Scheme = "light" | "dark"
type Mode = "light" | "dark" | "system" | undefined

const url = (mode: Mode | "blue") =>
  `/?layout=BaseLayout&${
    mode ? `theme.defaultMode=${mode}&` : ""
  }url=/documents/petstore-expanded.openapi.yaml`

test.describe("Dark mode in the base layout (theme.defaultMode)", () => {
  const cases: Array<[Mode | "blue", Scheme, boolean]> = [
    ["dark", "light", true],
    ["dark", "dark", true],
    ["light", "dark", false],
    ["light", "light", false],
    ["system", "dark", true],
    ["system", "light", false],
    ["blue", "dark", true],
    [undefined, "dark", false],
    [undefined, "light", false],
  ]

  for (const [mode, scheme, expectDark] of cases) {
    test(`mode ${mode ?? "unset"} with the OS ${scheme} is ${expectDark ? "dark" : "light"}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await page.goto(url(mode))

      const mount = page.locator("#swagger-ui")
      await expect(page.locator(".swagger-ui").first()).toBeVisible()
      if (expectDark) {
        await expect(mount).toHaveClass(/dark-mode/)
      } else {
        await expect(mount).not.toHaveClass(/dark-mode/)
      }
    })
  }

  test("dark goes on the mount element only, with no toggle", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" })
    await page.goto(url("dark"))

    await expect(page.locator("#swagger-ui")).toHaveClass(/dark-mode/)
    await expect(page.locator("#swagger-ui > .swagger-ui")).toHaveCSS(
      "color-scheme",
      "dark"
    )
    await expect(page.locator(".dark-mode-toggle")).toHaveCount(0)
    await expect(page.locator("html")).not.toHaveClass(/dark-mode/)
    await expect(page.locator("body")).not.toHaveClass(/dark-mode/)
    // the test page has no `:has` rule, so the host page keeps its colours
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      "rgb(250, 250, 250)"
    )
  })

  test("the hidden span adds nothing to the page", async ({ page }) => {
    await page.goto(url("dark"))
    await expect(page.locator("#swagger-ui")).toHaveClass(/dark-mode/)

    const span = page.locator("#swagger-ui > span[hidden]")
    await expect(span).toHaveCount(1)
    await expect(span).toBeHidden()
    await expect(span).toHaveText("")
    await expect(span).not.toHaveAttribute("tabindex", /.*/)
    await expect(span).not.toHaveAttribute("role", /.*/)
    expect(
      await page.evaluate(
        () => document.querySelector("#swagger-ui")?.firstElementChild?.tagName
      )
    ).toBe("SPAN")
  })

  for (const [mode, scheme] of [
    ["dark", "light"],
    ["system", "dark"],
  ] as Array<[Mode, Scheme]>) {
    test(`mode ${mode} with the OS ${scheme} is dark before the first paint`, async ({
      page,
    }) => {
      await page.addInitScript(() => {
        new MutationObserver((_, obs) => {
          const mount = document.querySelector("#swagger-ui")
          if (mount?.querySelector(".swagger-ui")) {
            ;(window as unknown as TestWindow).__firstDark =
              mount.classList.contains("dark-mode")
            obs.disconnect()
          }
        }).observe(document, { childList: true, subtree: true })
      })
      await page.emulateMedia({ colorScheme: scheme })
      await page.goto(url(mode))

      await expect(page.locator("#swagger-ui")).toHaveClass(/dark-mode/)
      expect(
        await page.evaluate(() => (window as unknown as TestWindow).__firstDark)
      ).toBe(true)
    })
  }

  test("switches at runtime without a reload", async ({ page }) => {
    await page.goto(url("dark"))
    await page.waitForFunction(() => (window as unknown as TestWindow).ui)
    await page.evaluate(() => {
      ;(window as unknown as TestWindow).__marker = true
    })

    const mount = page.locator("#swagger-ui")
    await expect(mount).toHaveClass(/dark-mode/)

    await page.evaluate(() =>
      (window as unknown as TestWindow).ui.themeActions.setDarkMode(false)
    )
    await expect(mount).not.toHaveClass(/dark-mode/)

    await page.evaluate(() =>
      (window as unknown as TestWindow).ui.themeActions.setDarkMode(true)
    )
    await expect(mount).toHaveClass(/dark-mode/)

    expect(
      await page.evaluate(() => (window as unknown as TestWindow).__marker)
    ).toBe(true)
  })
})
