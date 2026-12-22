/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
import type { Page } from "@playwright/test"

const HOST_STYLES = ["color", "backgroundColor", "colorScheme"] as const

// Adds unstyled host elements next to Swagger UI and returns their computed styles.
async function hostStyles(page: Page) {
  return page.evaluate(
    (props) => {
      const host = document.createElement("div")
      host.id = "host"
      host.innerHTML = `
      <p id="host-text">Host text</p>
      <input id="host-input" value="host input" />
      <button id="host-button">Host button</button>
      <div id="host-card" style="background: #fff"><p id="host-card-text">Text on a white card</p></div>`
      document.body.prepend(host)

      const ids = ["host-text", "host-input", "host-button", "host-card-text"]
      const result: Record<string, Record<string, string>> = {}
      for (const el of [document.documentElement, document.body]) {
        const style = getComputedStyle(el)
        result[el.tagName] = Object.fromEntries(
          props.map((p) => [p, style[p as keyof CSSStyleDeclaration] as string])
        )
      }
      for (const id of ids) {
        const style = getComputedStyle(document.getElementById(id)!)
        result[id] = Object.fromEntries(
          props.map((p) => [p, style[p as keyof CSSStyleDeclaration] as string])
        )
      }
      return result
    },
    HOST_STYLES as unknown as string[]
  )
}

test.describe("Dark mode scope", () => {
  test("does not change the host page", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" })
    await page.goto("/")
    await expect(page.locator(".swagger-ui").first()).toBeVisible()
    const light = await hostStyles(page)

    await page.emulateMedia({ colorScheme: "dark" })
    await page.goto("/")
    await expect(page.locator("#swagger-ui.dark-mode")).toHaveCount(1)
    const dark = await hostStyles(page)

    // The page root and the host elements are identical in both schemes.
    // The test page sets its own body background, so that is part of the comparison too.
    expect(dark).toEqual(light)
  })

  test("leaves no dark class and no host change once Swagger UI's element is removed", async ({
    page,
  }) => {
    const afterRemoval = async () => {
      await page.addStyleTag({ path: "dist/index.css" })
      await page.evaluate(() => document.getElementById("swagger-ui")!.remove())
      expect(await page.locator(".dark-mode").count()).toBe(0)
      return hostStyles(page)
    }

    await page.emulateMedia({ colorScheme: "light" })
    await page.goto("/")
    await expect(page.locator(".swagger-ui").first()).toBeVisible()
    const light = await afterRemoval()

    await page.emulateMedia({ colorScheme: "dark" })
    await page.goto("/")
    await expect(page.locator("#swagger-ui.dark-mode")).toHaveCount(1)
    const dark = await afterRemoval()

    expect(dark).toEqual(light)
  })

  test("puts the class on the mount element, not on <html>", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" })
    await page.goto("/")

    await expect(page.locator("#swagger-ui")).toHaveClass(/dark-mode/)
    await expect(page.locator("html")).not.toHaveClass(/dark-mode/)
    await expect(page.locator(".swagger-ui").first()).toHaveCSS(
      "color-scheme",
      "dark"
    )
  })

  test("still styles Swagger UI when the host sets the class on <html>", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" })
    await page.goto("/")
    await page.evaluate(() =>
      document.documentElement.classList.add("dark-mode")
    )

    await expect(page.locator(".swagger-ui").first()).toHaveCSS(
      "background-color",
      "rgb(28, 32, 34)"
    )
  })
})

test.describe("Shipped page (dist/index.css)", () => {
  // The e2e page does not link the stylesheet, so each test loads the committed file itself.
  test("makes the window scrollbar dark", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" })
    await page.goto("/")
    await expect(page.locator("#swagger-ui.dark-mode")).toHaveCount(1)
    await page.addStyleTag({ path: "dist/index.css" })

    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark")
  })

  test("keeps the window scrollbar light in light mode", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" })
    await page.goto("/")
    await expect(page.locator(".swagger-ui").first()).toBeVisible()
    await page.addStyleTag({ path: "dist/index.css" })

    await expect(page.locator("html")).toHaveCSS("color-scheme", "normal")
  })

  test("follows the toggle without a reload", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" })
    await page.goto("/")
    await expect(page.locator("#swagger-ui.dark-mode")).toHaveCount(1)
    await page.addStyleTag({ path: "dist/index.css" })
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark")

    await page.getByRole("button", { name: "Switch to light mode" }).click()
    await expect(page.locator("html")).toHaveCSS("color-scheme", "normal")

    await page.getByRole("button", { name: "Switch to dark mode" }).click()
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark")
  })
})
