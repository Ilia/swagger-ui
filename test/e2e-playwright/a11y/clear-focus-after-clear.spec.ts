/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
import type { Page } from "@playwright/test"

const OP = "#operations-default-get_400_any"
const RING = "rgb(240, 241, 241)"
const BAND = "rgb(8, 10, 11) 0px 0px 0px 2px"
const LIGHT_RING = "rgb(0, 0, 0)"
const LIGHT_BAND = "rgb(255, 255, 255) 0px 0px 0px 2px"

test.describe("Focus after Clear", () => {
  let hits = 0

  const open = async (
    page: Page,
    swaggerUi: {
      toggleOperation(s: string): Promise<void>
      tryItOut(): Promise<void>
    },
    scheme: "light" | "dark" = "light",
    size = { width: 1280, height: 900 }
  ) => {
    hits = 0
    await page.setViewportSize(size)
    await page.emulateMedia({ colorScheme: scheme })
    await page.route("**/400-any", (route) => {
      hits++
      return route.fulfill({ status: 400, body: "held" })
    })
    await page.goto(
      "?url=/documents/features/try-it-out-non-200-response-body.yaml"
    )
    await expect(page.locator("#swagger-ui.dark-mode")).toHaveCount(
      scheme === "dark" ? 1 : 0
    )
    await page.addStyleTag({
      content: "*{transition:none!important;animation:none!important}",
    })
    await swaggerUi.toggleOperation(OP)
    await swaggerUi.tryItOut()
    const execute = page.locator(`${OP} .btn.execute`)
    await execute.click()
    const clear = page.locator(`${OP} .btn-group .btn-clear`)
    await expect(clear).toBeVisible()
    expect(hits).toBe(1)
    return { execute, clear }
  }

  const cleared = async (page: Page, execute: ReturnType<Page["locator"]>) => {
    await expect(page.locator(`${OP} .live-responses-table`)).toHaveCount(0)
    await expect(page.locator(`${OP} .btn-clear`)).toHaveCount(0)
    await expect(execute).toBeFocused()
    expect(await execute.evaluate((e) => e.matches(":focus-visible"))).toBe(
      true
    )
  }

  test("Enter on Clear puts focus on Execute, light", async ({
    page,
    swaggerUi,
  }) => {
    const { execute, clear } = await open(page, swaggerUi)
    await clear.focus()
    await expect(clear).toBeInViewport()
    const before = await page.evaluate(() => window.scrollY)
    await page.keyboard.press("Enter")
    await cleared(page, execute)
    await expect(
      page.locator(OP).getByRole("button", { name: "Execute" })
    ).toBeFocused()
    await expect(execute).toHaveCSS("outline-style", "solid")
    await expect(execute).toHaveCSS("outline-color", LIGHT_RING)
    await expect(execute).toHaveCSS("outline-width", "2px")
    await expect(execute).toHaveCSS("outline-offset", "2px")
    await expect(execute).toHaveCSS("box-shadow", LIGHT_BAND)
    expect(await page.evaluate(() => window.scrollY)).toBe(before)
    expect(hits).toBe(1)
  })

  test("Enter on Clear puts focus on Execute, dark ring", async ({
    page,
    swaggerUi,
  }) => {
    const { execute, clear } = await open(page, swaggerUi, "dark")
    await clear.focus()
    await page.keyboard.press("Enter")
    await cleared(page, execute)
    await expect(execute).toHaveCSS("outline-style", "solid")
    await expect(execute).toHaveCSS("outline-color", RING)
    await expect(execute).toHaveCSS("outline-width", "2px")
    await expect(execute).toHaveCSS("outline-offset", "2px")
    await expect(execute).toHaveCSS("box-shadow", BAND)
    expect(hits).toBe(1)
  })

  test("Space on Clear puts focus on Execute", async ({ page, swaggerUi }) => {
    const { execute, clear } = await open(page, swaggerUi)
    await clear.focus()
    await page.keyboard.press("Space")
    await cleared(page, execute)
    expect(hits).toBe(1)
  })

  test("Shift+Tab from the restored Execute reaches Cancel", async ({
    page,
    swaggerUi,
  }) => {
    const { execute, clear } = await open(page, swaggerUi)
    await clear.focus()
    await page.keyboard.press("Enter")
    await cleared(page, execute)
    await page.keyboard.press("Shift+Tab")
    await expect(page.locator(`${OP} .try-out__btn.cancel`)).toBeFocused()
  })

  test("a mouse click on Clear clears and moves focus nowhere", async ({
    page,
    swaggerUi,
  }) => {
    const { execute, clear } = await open(page, swaggerUi)
    await clear.click()
    await expect(page.locator(`${OP} .live-responses-table`)).toHaveCount(0)
    await expect(execute).not.toBeFocused()
  })

  test("at 320 wide the ring is not clipped", async ({ page, swaggerUi }) => {
    const { execute, clear } = await open(page, swaggerUi, "light", {
      width: 320,
      height: 568,
    })
    await clear.focus()
    await page.keyboard.press("Enter")
    await cleared(page, execute)
    const box = (await execute.boundingBox())!
    expect(box.x - 4).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width + 4).toBeLessThanOrEqual(320)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(320)
  })
})
