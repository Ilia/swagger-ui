/**
 * @prettier
 */
import type { Locator, Page } from "@playwright/test"
import { test, expect } from "../support/fixtures"

const DROPDOWN_PAGE = "/?configUrl=/configs/urls.yaml"
const URL_BOX_PAGE = "/?url=/documents/features/petstore-only-pet.openapi.yaml"
const ONE = "/documents/features/urls/1.yaml"
const RING = "rgb(19, 145, 255)"

const title = (page: Page) => page.locator("h1.title")
const select = (page: Page) => page.locator("#select")
const box = (page: Page) => page.locator("#download-url-input")
const toggle = (page: Page) => page.locator(".dark-mode-toggle button")

// A request held until `release()`, so a test can act while a load is pending.
// afterEach releases whatever a failed assertion left held.
const releases: Array<() => void> = []
const hold = async (page: Page, glob: string, status?: number) => {
  let release: () => void = () => {}
  const held = new Promise<void>((r) => (release = r))
  releases.push(release)
  await page.route(glob, async (route) => {
    await held
    if (status) await route.fulfill({ status })
    else await route.continue()
  })
  return release
}

// Starts a load with `start` and holds it until the control shows disabled. A load
// that ends within one frame can finish before the browser drops focus from the
// disabled control, which would make these tests depend on timing.
const loadHeld = async (
  page: Page,
  glob: string,
  control: Locator,
  start: () => Promise<unknown>,
  status?: number
) => {
  const release = await hold(page, glob, status)
  await start()
  await expect(control).toBeDisabled()
  // focus has left the control; ending the load earlier would let a test pass with no restore
  await expect(control).not.toBeFocused()
  release()
}

const open = async (page: Page, url: string, scheme = "light") => {
  await page.emulateMedia({ colorScheme: scheme as "light" | "dark" })
  await page.goto(url)
  await expect(page.locator("#swagger-ui.dark-mode")).toHaveCount(
    scheme === "dark" ? 1 : 0
  )
  await page.addStyleTag({
    content: "*{transition:none!important;animation:none!important}",
  })
}

const openDropdown = async (page: Page, scheme = "light") => {
  await open(page, DROPDOWN_PAGE, scheme)
  await expect(select(page)).toBeEnabled()
  await expect(title(page)).toContainText("One")
}

const openUrlBox = async (page: Page, scheme = "light") => {
  await open(page, URL_BOX_PAGE, scheme)
  await expect(box(page)).toBeEnabled()
}

const reachSelect = async (page: Page, how: "skip link" | "toggle") => {
  if (how === "skip link") {
    await page.locator(".swagger-ui__skip-link").first().focus()
    await page.keyboard.press("Tab")
  } else {
    await toggle(page).focus()
    await page.keyboard.press("Shift+Tab")
  }
  await expect(select(page)).toBeFocused()
}

const expectRing = async (el: ReturnType<typeof select>) => {
  await expect(el).toHaveCSS("outline-style", "solid")
  await expect(el).toHaveCSS("outline-color", RING)
}

const loadOneFromUrlBox = async (page: Page) => {
  await box(page).focus()
  await box(page).fill(ONE)
  await loadHeld(page, "**/urls/1.yaml", box(page), () =>
    page.keyboard.press("Enter")
  )
  await expect(box(page)).toBeEnabled()
  await expect(title(page)).toContainText("One")
}

test.afterEach(() => {
  releases.splice(0).forEach((release) => release())
})

test.describe("Focus returns to the top bar control after a load", () => {
  for (const scheme of ["light", "dark"]) {
    for (const how of ["skip link", "toggle"] as const) {
      test(`dropdown, keyboard from the ${how}, ${scheme}`, async ({
        page,
      }) => {
        await openDropdown(page, scheme)
        await reachSelect(page, how)

        await loadHeld(page, "**/urls/2.yaml", select(page), () =>
          select(page).selectOption("Two")
        )

        await expect(title(page)).toContainText("Two")
        await expect(select(page)).toBeEnabled()
        await expect(select(page)).toBeFocused()
        await expectRing(select(page))
      })
    }
  }

  // light only: "URL box ring in dark mode" below covers dark
  test("URL box, Enter", async ({ page }) => {
    await openUrlBox(page)

    await loadOneFromUrlBox(page)

    await expect(box(page)).toBeFocused()
    await expectRing(box(page))
  })

  test("Explore, keyboard", async ({ page }) => {
    await openUrlBox(page)
    await box(page).fill(ONE)
    await page.keyboard.press("Tab")
    await expect(page.locator(".download-url-button")).toBeFocused()

    await loadHeld(page, "**/urls/1.yaml", box(page), () =>
      page.keyboard.press("Enter")
    )

    await expect(box(page)).toBeEnabled()
    await expect(title(page)).toContainText("One")
    await expect(page.locator(".download-url-button")).toBeFocused()
  })

  test("a failed dropdown load returns focus", async ({ page }) => {
    await openDropdown(page)
    await reachSelect(page, "toggle")

    await loadHeld(
      page,
      "**/urls/2.yaml",
      select(page),
      () => select(page).selectOption("Two"),
      404
    )

    await expect(select(page)).toBeEnabled()
    await expect(select(page)).toBeFocused()
  })

  test("a failed URL box load returns focus", async ({ page }) => {
    await openUrlBox(page)
    await box(page).focus()
    await box(page).fill(ONE)
    await loadHeld(
      page,
      "**/urls/1.yaml",
      box(page),
      () => page.keyboard.press("Enter"),
      404
    )

    await expect(page.locator(".download-url-input.failed")).toBeVisible()
    await expect(box(page)).toBeFocused()
  })

  test("focus moved during the load stays put", async ({ page }) => {
    await openDropdown(page)
    const release = await hold(page, "**/urls/2.yaml")
    await reachSelect(page, "toggle")
    await select(page).selectOption("Two")
    await expect(select(page)).toBeDisabled()

    await toggle(page).focus()
    release()

    await expect(select(page)).toBeEnabled()
    await expect(title(page)).toContainText("Two")
    await expect(toggle(page)).toBeFocused()
  })

  test("the controls are disabled while loading", async ({ page }) => {
    await openDropdown(page)
    const releaseTwo = await hold(page, "**/urls/2.yaml")
    await select(page).selectOption("Two")
    await expect(select(page)).toBeDisabled()
    releaseTwo()
    await expect(select(page)).toBeEnabled()

    await openUrlBox(page)
    const releaseOne = await hold(page, "**/urls/1.yaml")
    await box(page).fill(ONE)
    await page.keyboard.press("Enter")
    await expect(box(page)).toBeDisabled()
    releaseOne()
    await expect(box(page)).toBeEnabled()
  })
})

test.describe("Mouse use is unchanged", () => {
  test("dropdown: no focus restored", async ({ page }) => {
    await openDropdown(page)

    await select(page).click()
    await loadHeld(page, "**/urls/2.yaml", select(page), () =>
      select(page).selectOption("Two")
    )

    await expect(title(page)).toContainText("Two")
    await expect(select(page)).toBeEnabled()
    await expect(select(page)).not.toBeFocused()
    await expect(select(page)).toHaveCSS("outline-style", "none")
  })

  test("URL box: no focus restored", async ({ page }) => {
    await openUrlBox(page)

    await box(page).click()
    await box(page).fill(ONE)
    await loadHeld(page, "**/urls/1.yaml", box(page), () =>
      page
        .locator(".download-url-button")
        .evaluate((b: HTMLElement) => b.click())
    )

    await expect(box(page)).toBeEnabled()
    await expect(title(page)).toContainText("One")
    await expect(box(page)).not.toBeFocused()
  })
})

test.describe("UX of the restored focus", () => {
  test("URL box ring in dark mode", async ({ page }) => {
    await openUrlBox(page, "dark")
    await loadOneFromUrlBox(page)

    await expect(box(page)).toBeFocused()
    await expectRing(box(page))
  })

  test("Tab from the dropdown goes to the dark mode toggle", async ({
    page,
  }) => {
    await openDropdown(page)
    await reachSelect(page, "skip link")
    await loadHeld(page, "**/urls/2.yaml", select(page), () =>
      select(page).selectOption("Two")
    )
    await expect(title(page)).toContainText("Two")
    await expect(select(page)).toBeEnabled()
    await expect(select(page)).toBeFocused()

    await page.keyboard.press("Tab")

    await expect(toggle(page)).toBeFocused()
  })

  test("Tab from the URL box goes to Explore", async ({ page }) => {
    await openUrlBox(page)
    await loadOneFromUrlBox(page)
    await expect(box(page)).toBeFocused()

    await page.keyboard.press("Tab")

    await expect(page.locator(".download-url-button")).toBeFocused()
  })

  test("a 375px viewport keeps the dropdown on screen", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await openDropdown(page)
    await reachSelect(page, "skip link")

    await loadHeld(page, "**/urls/2.yaml", select(page), () =>
      select(page).selectOption("Two")
    )

    await expect(title(page)).toContainText("Two")
    await expect(select(page)).toBeEnabled()
    await expect(select(page)).toBeFocused()
    await expectRing(select(page))
    const b = (await select(page).boundingBox())!
    expect(b.x).toBeGreaterThanOrEqual(0)
    expect(b.x + b.width).toBeLessThanOrEqual(375)
  })
})
