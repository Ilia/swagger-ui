/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"

const DARK = "rgb(28, 32, 34)"

// The fixture mounts Swagger UI straight into <body>, so the class goes on its own root.
test.describe("Dark mode with Swagger UI mounted in <body>", () => {
  test("follows a dark OS and switches with the toggle", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" })
    await page.goto("/pages/body-mount/")

    const ui = page.locator("body > .swagger-ui")
    const toDark = page.getByRole("button", {
      name: "Switch to dark mode",
      exact: true,
    })
    const toLight = page.getByRole("button", {
      name: "Switch to light mode",
      exact: true,
    })
    await expect(ui).toHaveClass(/dark-mode/)
    await expect(ui).toHaveCSS("background-color", DARK)
    await expect(page.locator(".dark-mode")).toHaveCount(1)
    await expect(toLight).toBeVisible()

    await toLight.click()
    await expect(ui).not.toHaveClass(/dark-mode/)
    await expect(toDark).toBeVisible()

    await toDark.click()
    await expect(ui).toHaveClass(/dark-mode/)
    await expect(toLight).toBeVisible()

    await expect(page.locator("body")).not.toHaveClass(/dark-mode/)
    await expect(page.locator("html")).not.toHaveClass(/dark-mode/)
  })

  test("one click turns a light OS dark", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" })
    await page.goto("/pages/body-mount/")

    const ui = page.locator("body > .swagger-ui")
    await expect(ui).not.toHaveClass(/dark-mode/)
    await page
      .getByRole("button", { name: "Switch to dark mode", exact: true })
      .click()
    await expect(ui).toHaveClass(/dark-mode/)
    await expect(ui).toHaveCSS("background-color", DARK)
    await expect(page.locator("body")).not.toHaveClass(/dark-mode/)
    await expect(page.locator("html")).not.toHaveClass(/dark-mode/)
  })

  test("BaseLayout follows theme.defaultMode", async ({ page }) => {
    await page.goto("/pages/body-mount/?layout=BaseLayout&mode=dark")

    const ui = page.locator("body > .swagger-ui")
    await expect(ui).toHaveClass(/dark-mode/)
    await expect(ui).toHaveCSS("background-color", DARK)
    await expect(page.locator("body")).not.toHaveClass(/dark-mode/)
    await expect(page.locator("html")).not.toHaveClass(/dark-mode/)
  })

  test("removing Swagger UI leaves no class behind", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" })
    await page.goto("/pages/body-mount/")
    const ui = page.locator("body > .swagger-ui")
    await expect(ui).toHaveClass(/dark-mode/)

    const before = await page.evaluate(() => [
      document.body.className,
      document.documentElement.className,
    ])
    await ui.evaluate((el) => el.remove())
    const after = await page.evaluate(() => ({
      dark: document.querySelectorAll(".dark-mode").length,
      classes: [document.body.className, document.documentElement.className],
    }))

    expect(after.dark).toBe(0)
    expect(after.classes).toEqual(before)
  })

  // The fixture sets no box-sizing, so a content-box span.model-box with
  // width: 100% and padding overflows its row by the padding.
  for (const mode of ["dark", "light"] as const) {
    test(`Schemas rows stay inside their container (${mode})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: mode })
      await page.goto("/pages/body-mount/")

      const ui = page.locator("body > .swagger-ui")
      if (mode === "dark") {
        await expect(ui).toHaveClass(/dark-mode/)
      } else {
        await expect(ui).not.toHaveClass(/dark-mode/)
      }
      await expect(
        page.locator("section.models .model-container").first()
      ).toBeVisible()

      const overflows = await page
        .locator("section.models .model-container")
        .evaluateAll((rows) =>
          rows.map((row) => {
            const box = row.querySelector(":scope > .model-box")
            if (!box) return Infinity
            const r = row.getBoundingClientRect()
            const b = box.getBoundingClientRect()
            return Math.max(b.right - r.right, r.left - b.left)
          })
        )

      expect(overflows.length).toBeGreaterThan(0)
      for (const overflow of overflows) {
        expect(overflow, JSON.stringify(overflows)).toBeLessThanOrEqual(0.5)
      }
    })
  }
})
