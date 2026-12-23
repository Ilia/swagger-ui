/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
import type { Locator, Page } from "@playwright/test"

const OP = "#operations-default-get_400_any"
const GLOB = "**/400-any"
const RING = "rgb(240, 241, 241)"
const BAND = "rgb(8, 10, 11) 0px 0px 0px 2px"
const LIGHT_RING = "rgb(0, 0, 0)"
const LIGHT_BAND = "rgb(255, 255, 255) 0px 0px 0px 2px"

const releases: Array<() => void> = []
// Holds the response to GET /400-any until the returned function is called.
const hold = async (page: Page, glob: string, end: "400" | "abort" = "400") => {
  let release: () => void = () => {}
  const held = new Promise<void>((r) => (release = r))
  releases.push(release)
  await page.route(glob, async (route) => {
    await held
    if (end === "abort") await route.abort()
    else await route.fulfill({ status: 400, body: "held" })
  })
  return release
}

test.describe("Execute focus after a request", () => {
  test.afterEach(() => {
    releases.splice(0).forEach((r) => r())
  })

  const open = async (
    page: Page,
    swaggerUi: {
      toggleOperation(s: string): Promise<void>
      tryItOut(): Promise<void>
    },
    scheme: "light" | "dark" = "light",
    size = { width: 1280, height: 900 }
  ) => {
    await page.setViewportSize(size)
    await page.emulateMedia({ colorScheme: scheme })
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
    return page.locator(`${OP} .btn.execute`)
  }

  // Enter on a focused Execute; returns once the request is held
  const press = async (page: Page, execute: Locator, key = "Enter") => {
    const release = await hold(page, GLOB)
    await execute.focus()
    await page.keyboard.press(key)
    await expect(execute).toBeDisabled()
    await expect(execute).not.toBeFocused()
    return release
  }

  const restored = async (execute: Locator) => {
    await expect(execute).toBeEnabled()
    await expect(execute).toBeFocused()
    expect(await execute.evaluate((e) => e.matches(":focus-visible"))).toBe(
      true
    )
  }

  test("keyboard press: focus returns, then Tab reaches Clear and a second press works", async ({
    page,
    swaggerUi,
  }) => {
    const execute = await open(page, swaggerUi)
    const release = await press(page, execute)
    await expect(execute).toHaveCSS("opacity", "0.3")
    await expect(execute).toHaveCSS("outline-style", "none")
    release()
    await restored(execute)
    const inGroup = page.locator(`${OP} .btn-group .btn.execute`)
    await expect(inGroup).toBeFocused()
    await page.keyboard.press("Tab")
    await expect(page.locator(`${OP} .btn-group .btn-clear`)).toBeFocused()

    await page.unroute(GLOB)
    await inGroup.focus()
    const again = await press(page, inGroup)
    again()
    await restored(inGroup)
  })

  test("keyboard press in dark mode: restored ring matches a Tab focus", async ({
    page,
    swaggerUi,
  }) => {
    const execute = await open(page, swaggerUi, "dark")
    const release = await press(page, execute)
    release()
    await restored(execute)
    await expect(execute).toHaveCSS("outline-style", "solid")
    await expect(execute).toHaveCSS("outline-color", RING)
    await expect(execute).toHaveCSS("outline-width", "2px")
    await expect(execute).toHaveCSS("outline-offset", "2px")
    await expect(execute).toHaveCSS("box-shadow", BAND)
    await expect(execute).toHaveCSS("z-index", "1")
  })

  test("light restored ring matches a Tab focus", async ({
    page,
    swaggerUi,
  }) => {
    const execute = await open(page, swaggerUi)
    const release = await press(page, execute)
    release()
    await restored(execute)
    await expect(execute).toHaveCSS("outline-style", "solid")
    await expect(execute).toHaveCSS("outline-color", LIGHT_RING)
    await expect(execute).toHaveCSS("outline-width", "2px")
    await expect(execute).toHaveCSS("outline-offset", "2px")
    await expect(execute).toHaveCSS("box-shadow", LIGHT_BAND)
    await expect(execute).toHaveCSS("z-index", "1")
  })

  test("an aborted request restores focus", async ({ page, swaggerUi }) => {
    const execute = await open(page, swaggerUi)
    const release = await hold(page, GLOB, "abort")
    await execute.focus()
    await page.keyboard.press("Enter")
    await expect(execute).toBeDisabled()
    await expect(execute).not.toBeFocused()
    release()
    await restored(execute)
  })

  test("a mouse click does not restore focus", async ({ page, swaggerUi }) => {
    const execute = await open(page, swaggerUi)
    const release = await hold(page, GLOB)
    await execute.click()
    await expect(execute).toBeDisabled()
    await expect(execute).not.toBeFocused()
    release()
    await expect(execute).toBeEnabled()
    await expect(execute).not.toBeFocused()
  })

  test("focus the user moved stays", async ({ page, swaggerUi }) => {
    const execute = await open(page, swaggerUi)
    const release = await press(page, execute)
    const summary = page.locator(`${OP} .opblock-summary-control`)
    await summary.focus()
    release()
    await expect(execute).toBeEnabled()
    await expect(summary).toBeFocused()
  })

  test("Space restores focus like Enter, and hover keeps the ring", async ({
    page,
    swaggerUi,
  }) => {
    const execute = await open(page, swaggerUi, "dark")
    const release = await press(page, execute, "Space")
    release()
    await restored(execute)
    await execute.hover()
    await expect(execute).toHaveCSS("outline-style", "solid")
    await expect(execute).toHaveCSS("box-shadow", BAND)
  })

  test("hover keeps the ring in light mode", async ({ page, swaggerUi }) => {
    const execute = await open(page, swaggerUi, "light")
    const release = await press(page, execute, "Space")
    release()
    await restored(execute)
    await execute.hover()
    await expect(execute).toHaveCSS("outline-style", "solid")
    await expect(execute).toHaveCSS("box-shadow", LIGHT_BAND)
  })

  test("switching theme during the request: light to dark", async ({
    page,
    swaggerUi,
  }) => {
    const execute = await open(page, swaggerUi, "light")
    const release = await press(page, execute)
    await page.emulateMedia({ colorScheme: "dark" })
    await expect(page.locator("#swagger-ui.dark-mode")).toHaveCount(1)
    release()
    await restored(execute)
    await expect(execute).toHaveCSS("outline-color", RING)
    await expect(execute).toHaveCSS("box-shadow", BAND)
    await expect(execute).toHaveCSS("outline-width", "2px")
    await expect(execute).toHaveCSS("outline-offset", "2px")
    await expect(execute).toHaveCSS("z-index", "1")
  })

  test("switching theme during the request: dark to light", async ({
    page,
    swaggerUi,
  }) => {
    const execute = await open(page, swaggerUi, "dark")
    const release = await press(page, execute)
    await page.emulateMedia({ colorScheme: "light" })
    await expect(page.locator("#swagger-ui.dark-mode")).toHaveCount(0)
    release()
    await restored(execute)
    await expect(execute).toHaveCSS("outline-style", "solid")
    await expect(execute).toHaveCSS("outline-color", LIGHT_RING)
    await expect(execute).toHaveCSS("box-shadow", LIGHT_BAND)
  })

  test("Shift+Tab from a restored Execute goes where it goes from a Tab focus", async ({
    page,
    swaggerUi,
  }) => {
    const execute = await open(page, swaggerUi)
    const release = await press(page, execute)
    release()
    await restored(execute)
    const where = () =>
      page.evaluate(() => {
        const a = document.activeElement as HTMLElement
        return `${a.className}|${a.closest(".opblock")?.id}`
      })
    await page.keyboard.press("Shift+Tab")
    const fromRestored = await where()
    expect(fromRestored.split("|")[1]).toBe(OP.slice(1))
    await page.keyboard.press("Tab")
    await expect(execute).toBeFocused()
    await page.keyboard.press("Shift+Tab")
    expect(await where()).toBe(fromRestored)
  })

  test("at 320 wide the ring is not clipped", async ({ page, swaggerUi }) => {
    const execute = await open(page, swaggerUi, "light", {
      width: 320,
      height: 800,
    })
    const release = await press(page, execute)
    release()
    await restored(execute)
    await expect(page.locator(`${OP} .btn-group .btn-clear`)).toBeVisible()
    const box = (await execute.boundingBox())!
    expect(box.x - 4).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width + 4).toBeLessThanOrEqual(320)
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth
      )
    ).toBe(true)
  })

  test("scrolled away during the request, focus brings Execute into view", async ({
    page,
    swaggerUi,
  }) => {
    const execute = await open(page, swaggerUi, "light", {
      width: 1280,
      height: 300,
    })
    const release = await press(page, execute)
    await page.keyboard.press("End")
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(0)
    release()
    await restored(execute)
    const box = (await execute.boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual(300)
  })

  for (const scheme of ["light", "dark"] as const) {
    test(`forced colours keep the ring (${scheme})`, async ({
      page,
      swaggerUi,
    }) => {
      const execute = await open(page, swaggerUi, scheme)
      await page.emulateMedia({ forcedColors: "active" })
      const release = await press(page, execute)
      release()
      await restored(execute)
      await expect(execute).not.toHaveCSS("outline-style", "none")
    })
  }
})
