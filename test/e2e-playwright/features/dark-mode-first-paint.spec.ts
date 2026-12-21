/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"

import type { Page, Route } from "@playwright/test"

type Scheme = "light" | "dark"
type Win = { __bodyBg: string[] }

const DARK = "rgb(28, 32, 34)"
const LIGHT = "rgb(250, 250, 250)"

// `dist/index.css` is the host page style of the shipped `dist/index.html`.
// The e2e page has its own inline style, so these tests hold the scripts
// back and inject the shipped file, to see the page as it is before Swagger
// UI starts.
const stall = async (
  page: Page,
  scheme: Scheme,
  { mode, sample }: { mode?: "light"; sample?: boolean } = {}
) => {
  const held: Route[] = []
  let released = false
  await page.route(/\/swagger-ui-(bundle|standalone-preset)\.js$/, (route) => {
    if (released) return route.continue()
    held.push(route)
  })
  if (sample) {
    await page.addInitScript(() => {
      const w = window as unknown as Win
      w.__bodyBg = []
      const tick = () => {
        if (document.body) {
          const bg = getComputedStyle(document.body).backgroundColor
          if (w.__bodyBg[w.__bodyBg.length - 1] !== bg) w.__bodyBg.push(bg)
        }
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
  }
  await page.emulateMedia({ colorScheme: scheme })
  // `load` and `domcontentloaded` never fire while a script is held.
  await page.goto(mode ? `/?theme.defaultMode=${mode}` : "/", {
    waitUntil: "commit",
  })
  await expect(page.locator("#swagger-ui")).toBeEmpty()
  await page.addStyleTag({ path: "dist/index.css" })
  if (sample) {
    await page.evaluate(() => {
      ;(window as unknown as Win).__bodyBg.length = 0
    })
    // Wait for the sampler to record a frame before the scripts are released.
    // The colour is asserted by the tests, after their screenshots.
    await expect
      .poll(() =>
        page.evaluate(() => (window as unknown as Win).__bodyBg.length)
      )
      .toBeGreaterThan(0)
  }

  return async () => {
    released = true
    while (held.length) await held.pop()!.continue()
    await page.unroute(/\/swagger-ui-(bundle|standalone-preset)\.js$/)
    await expect(page.locator(".swagger-ui").first()).toBeVisible()
  }
}

const bodyDark = (page: Page) =>
  expect(page.locator("body")).toHaveCSS("background-color", DARK)
const bodyLight = (page: Page) =>
  expect(page.locator("body")).toHaveCSS("background-color", LIGHT)

const sampled = async (page: Page) => {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      )
  )
  return page.evaluate(() => (window as unknown as Win).__bodyBg)
}

test.describe("Dark mode first paint (dist/index.css)", () => {
  test("a dark OS gets a dark page before the scripts run, and keeps it", async ({
    page,
  }) => {
    const release = await stall(page, "dark", { sample: true })

    await page.screenshot({ path: test.info().outputPath("stalled.png") })
    await page.setViewportSize({ width: 375, height: 667 })
    await page.screenshot({
      path: test.info().outputPath("stalled-narrow.png"),
    })
    await page.setViewportSize({ width: 1280, height: 720 })
    await bodyDark(page)

    await release()
    await expect(page.locator("#swagger-ui")).toHaveClass(/dark-mode/)
    await bodyDark(page)
    expect(await sampled(page)).toEqual([DARK])
  })

  test("theme.defaultMode=light switches to light once, never back", async ({
    page,
  }) => {
    const release = await stall(page, "dark", { mode: "light", sample: true })

    await page.screenshot({
      path: test.info().outputPath("stalled-light-mode.png"),
    })
    await bodyDark(page)

    await release()
    await expect(page.locator("#swagger-ui")).not.toHaveClass(/dark-mode/)
    await bodyLight(page)
    expect(await sampled(page)).toEqual([DARK, LIGHT])
  })

  test("a light OS stays light before and after the scripts run", async ({
    page,
  }) => {
    const release = await stall(page, "light")

    await bodyLight(page)

    await release()
    await bodyLight(page)
    await expect(page.locator("#swagger-ui")).not.toHaveClass(/dark-mode/)
  })

  test("switching the OS theme while waiting changes the page, without a reload", async ({
    page,
  }) => {
    const release = await stall(page, "light")
    await bodyLight(page)

    await page.emulateMedia({ colorScheme: "dark" })
    await bodyDark(page)

    await page.emulateMedia({ colorScheme: "light" })
    await bodyLight(page)

    await release()
  })
})
