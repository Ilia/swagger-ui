/**
 * @prettier
 */
import type { Page } from "@playwright/test"
import { test, expect } from "../support/fixtures"

type Scheme = "light" | "dark"
type Sample = { frame: number; dark: boolean; pressed: string | null }
type Win = {
  __frame: number
  __samples: Sample[]
  __events: Array<{ frame: number; dark: boolean }>
  __marker?: boolean
  ui: { themeActions: { setDarkMode: (dark: boolean) => void } }
}

const KEY = "swagger-ui-theme"
const LIGHT = "Switch to light mode"
const DARK = "Switch to dark mode"
const PETSTORE = "url=/documents/petstore-expanded.openapi.yaml"
const BASE = `/?layout=BaseLayout&theme.defaultMode=system&${PETSTORE}`
const STANDALONE = `/?${PETSTORE}`

const mount = (page: Page) => page.locator("#swagger-ui")
const button = (page: Page) => page.locator(".dark-mode-toggle button")
const saved = (page: Page) => page.evaluate((k) => localStorage.getItem(k), KEY)
const dark = (page: Page, on: boolean) =>
  on
    ? expect(mount(page)).toHaveClass(/dark-mode/)
    : expect(mount(page)).not.toHaveClass(/dark-mode/)

const open = async (page: Page, url: string, scheme: Scheme) => {
  await page.emulateMedia({ colorScheme: scheme })
  await page.goto(url)
  await expect(page.locator(".swagger-ui").first()).toBeVisible()
  await expect(page.locator(".opblock").first()).toBeVisible()
}

// Samples the mount element's class and the toggle once per animation frame,
// and records the frame of every OS `change` event.
const startSampling = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as Win
    const target = document.querySelector("#swagger-ui")!
    w.__frame = 0
    w.__samples = []
    w.__events = []
    const tick = () => {
      w.__frame += 1
      w.__samples.push({
        frame: w.__frame,
        dark: target.classList.contains("dark-mode"),
        pressed:
          document
            .querySelector(".dark-mode-toggle button")
            ?.getAttribute("aria-pressed") ?? null,
      })
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    window
      .matchMedia("(prefers-color-scheme: dark)")
      .addEventListener("change", (e) =>
        w.__events.push({ frame: w.__frame, dark: e.matches })
      )
  })

const frames = (page: Page, n: number) =>
  page.evaluate(
    (count) =>
      new Promise<void>((resolve) => {
        const step = (left: number) =>
          left === 0 ? resolve() : requestAnimationFrame(() => step(left - 1))
        step(count)
      }),
    n
  )

const sampled = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as Win
    return { samples: w.__samples, events: w.__events }
  })

const flip = async (page: Page, scheme: Scheme) => {
  await page.emulateMedia({ colorScheme: scheme })
  await frames(page, 4)
}

const changes = (samples: Sample[]) =>
  samples.filter((s, i) => i > 0 && s.dark !== samples[i - 1].dark).length

const icon = (page: Page) => button(page).innerHTML()

const live = (page: Page) =>
  page.locator('[aria-live], [role="status"], [role="alert"]').count()

test.describe("Dark mode follows the OS while the page is open", () => {
  test("the base layout under system switches each time, without a reload", async ({
    page,
  }) => {
    await open(page, BASE, "light")
    await page.evaluate(() => {
      ;(window as unknown as Win).__marker = true
    })
    await dark(page, false)

    for (const scheme of ["dark", "light", "dark", "light"] as Scheme[]) {
      await page.emulateMedia({ colorScheme: scheme })
      await dark(page, scheme === "dark")
    }
    expect(await page.evaluate(() => (window as unknown as Win).__marker)).toBe(
      true
    )
    await expect(page.locator("html")).not.toHaveClass(/dark-mode/)
    await expect(page.locator("body")).not.toHaveClass(/dark-mode/)
  })

  test("the standalone page follows: class, aria-pressed, label, title and icon, in the same frame", async ({
    page,
  }) => {
    // the icons, as a page loaded in each mode shows them
    const other = await page.context().newPage()
    await open(other, STANDALONE, "dark")
    const darkIcon = await icon(other)
    await open(other, STANDALONE, "light")
    const lightIcon = await icon(other)
    await other.close()
    expect(darkIcon).not.toBe(lightIcon)

    await open(page, STANDALONE, "light")
    await startSampling(page)

    for (const scheme of ["dark", "light", "dark", "light"] as Scheme[]) {
      const isDark = scheme === "dark"
      await flip(page, scheme)
      await dark(page, isDark)
      await expect(button(page)).toHaveAttribute("aria-pressed", String(isDark))
      await expect(button(page)).toHaveAttribute(
        "aria-label",
        isDark ? LIGHT : DARK
      )
      await expect(button(page)).toHaveAttribute("title", isDark ? LIGHT : DARK)
      expect(await icon(page)).toBe(isDark ? darkIcon : lightIcon)
    }

    const { samples, events } = await sampled(page)
    // UX2: one change per flip, never old, new, old
    expect(changes(samples)).toBe(4)
    // UX7: the class and the button never disagree in a painted frame
    expect(samples.filter((s) => (s.pressed === "true") !== s.dark)).toEqual([])
    // UX1: painted no later than the second frame after the event
    expect(events).toHaveLength(4)
    for (const event of events) {
      const first = samples.find(
        (s) => s.frame > event.frame && s.dark === event.dark
      )
      expect(first!.frame - event.frame).toBeLessThanOrEqual(2)
    }
    // UX16: an OS change is not a choice
    expect(await saved(page)).toBeNull()
    await page.emulateMedia({ colorScheme: "dark" })
    await page.reload()
    await dark(page, true)
  })

  test("three flips sent without waiting end in the last OS mode", async ({
    page,
  }) => {
    await open(page, STANDALONE, "light")
    await Promise.all([
      page.emulateMedia({ colorScheme: "dark" }),
      page.emulateMedia({ colorScheme: "light" }),
      page.emulateMedia({ colorScheme: "dark" }),
    ])

    await dark(page, true)
    await expect(button(page)).toHaveAttribute("aria-pressed", "true")
  })

  test("after one click the OS changes leave the click's mode", async ({
    page,
  }) => {
    await open(page, STANDALONE, "light")
    await button(page).click()
    await dark(page, true)
    await expect(button(page)).toHaveAttribute("aria-pressed", "true")
    expect(await saved(page)).toBe("dark")
    await startSampling(page)

    await flip(page, "dark")
    await flip(page, "light")
    await flip(page, "dark")
    await dark(page, true)
    await expect(button(page)).toHaveAttribute("aria-pressed", "true")
    await expect(button(page)).toHaveAttribute("aria-label", LIGHT)
    expect(changes((await sampled(page)).samples)).toBe(0)
  })

  test("a saved choice is kept when the OS changes", async ({ page }) => {
    await page.addInitScript(
      ([k, v]) => localStorage.setItem(k, v),
      [KEY, "light"]
    )
    await open(page, STANDALONE, "light")
    await startSampling(page)

    await flip(page, "dark")
    await flip(page, "light")
    await flip(page, "dark")
    await dark(page, false)
    await expect(button(page)).toHaveAttribute("aria-pressed", "false")
    expect(changes((await sampled(page)).samples)).toBe(0)
  })

  for (const [name, url, withToggle] of [
    [
      "base layout, light",
      `/?layout=BaseLayout&theme.defaultMode=light&${PETSTORE}`,
      false,
    ],
    [
      "base layout, dark",
      `/?layout=BaseLayout&theme.defaultMode=dark&${PETSTORE}`,
      false,
    ],
    ["base layout, unset", `/?layout=BaseLayout&${PETSTORE}`, false],
    ["standalone, light", `/?theme.defaultMode=light&${PETSTORE}`, true],
    ["standalone, dark", `/?theme.defaultMode=dark&${PETSTORE}`, true],
  ] as Array<[string, string, boolean]>) {
    test(`${name}: OS changes change nothing`, async ({ page }) => {
      await open(page, url, "light")
      await startSampling(page)

      await flip(page, "dark")
      await flip(page, "light")
      await flip(page, "dark")
      const { samples } = await sampled(page)
      expect(changes(samples)).toBe(0)
      if (withToggle) {
        expect(new Set(samples.map((s) => s.pressed)).size).toBe(1)
      }
    })
  }

  for (const [name, url] of [
    ["base layout", BASE],
    ["standalone", STANDALONE],
  ]) {
    test(`${name}: setDarkMode is a choice, OS changes change nothing`, async ({
      page,
    }) => {
      await open(page, url, "light")
      await page.waitForFunction(() => (window as unknown as Win).ui)
      await page.evaluate(() =>
        (window as unknown as Win).ui.themeActions.setDarkMode(true)
      )
      await dark(page, true)
      await startSampling(page)

      await flip(page, "dark")
      await flip(page, "light")
      await flip(page, "dark")
      await flip(page, "light")
      await dark(page, true)
      expect(changes((await sampled(page)).samples)).toBe(0)
    })
  }

  test("UX3: after a flip the page looks as a fresh load in that mode", async ({
    page,
  }) => {
    const looks = (p: Page) =>
      p.evaluate(() => {
        const css = (sel: string, prop: "backgroundColor" | "color") =>
          getComputedStyle(document.querySelector(sel)!)[prop]
        return [
          css("body", "backgroundColor"),
          css(".swagger-ui .information-container", "backgroundColor"),
          css(".swagger-ui .info .title", "color"),
        ]
      })
    const fresh = await page.context().newPage()

    for (const url of [STANDALONE, BASE]) {
      await open(page, url, "light")
      await page.addStyleTag({ path: "dist/index.css" })
      for (const scheme of ["dark", "light"] as Scheme[]) {
        await open(fresh, url, scheme)
        await fresh.addStyleTag({ path: "dist/index.css" })
        const expected = await looks(fresh)
        await page.emulateMedia({ colorScheme: scheme })
        await dark(page, scheme === "dark")
        await expect.poll(() => looks(page)).toEqual(expected)
        await expect(page.locator("html")).not.toHaveClass(/dark-mode/)
        await expect(page.locator("body")).not.toHaveClass(/dark-mode/)
      }
    }
    await fresh.close()
  })

  for (const size of [
    { width: 1280, height: 800 },
    { width: 375, height: 800 },
  ]) {
    test(`UX4, UX5: nothing moves, scroll and typed values are kept at ${size.width}px`, async ({
      page,
    }) => {
      await page.setViewportSize(size)
      await open(page, STANDALONE, "light")
      await page.locator(".opblock-summary-control").first().click()
      await page.locator(".try-out__btn").first().click()
      const input = page.locator(".opblock.is-open .parameters input").first()
      await input.fill("dogs")

      const layout = () =>
        page.evaluate(() => {
          const box = (sel: string) => {
            const r = document.querySelector(sel)!.getBoundingClientRect()
            return [r.x, r.y, r.width, r.height]
          }
          return {
            boxes: [
              ".topbar",
              ".dark-mode-toggle button",
              ".information-container",
              ".opblock",
            ].map(box),
            blocks: document.querySelectorAll(".opblock").length,
            open: document.querySelectorAll(".opblock.is-open").length,
          }
        })
      await page.evaluate(() => window.scrollTo(0, 600))
      const y = await page.evaluate(() => window.scrollY)
      expect(y).toBeGreaterThan(0)
      await page.evaluate(() => window.scrollTo(0, 0))
      const before = await layout()
      await page.evaluate((top) => window.scrollTo(0, top), y)

      for (const scheme of ["dark", "light"] as Scheme[]) {
        await flip(page, scheme)
        await dark(page, scheme === "dark")
        expect(await page.evaluate(() => window.scrollY)).toBe(y)
        await page.evaluate(() => window.scrollTo(0, 0))
        expect(await layout()).toEqual(before)
        await page.evaluate((top) => window.scrollTo(0, top), y)
        await expect(input).toHaveValue("dogs")
        await expect(page.locator(".opblock.is-open")).toHaveCount(before.open)
      }
    })
  }

  test("UX6: focus stays on the toggle and in the URL input, tab order is kept", async ({
    page,
  }) => {
    await open(page, STANDALONE, "light")
    const focusTarget = page.locator("#download-url-input")
    // Tab goes on from where focus was, so each run starts on the skip link.
    const toStart = () => page.locator(".swagger-ui__skip-link").focus()
    const order = async () => {
      await toStart()
      const seen: string[] = []
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press("Tab")
        seen.push(
          await page.evaluate(() => {
            const el = document.activeElement!
            return `${el.tagName}#${el.id}.${el.className}`
          })
        )
      }
      return seen
    }
    const tabOrder = await order()

    // the toggle, reached with the keyboard
    await toStart()
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab")
      if (await button(page).evaluate((el) => el === document.activeElement))
        break
    }
    await expect(button(page)).toBeFocused()
    expect(
      await button(page).evaluate((el) => el.matches(":focus-visible"))
    ).toBe(true)
    for (const scheme of ["dark", "light"] as Scheme[]) {
      await flip(page, scheme)
      await dark(page, scheme === "dark")
      await expect(button(page)).toBeFocused()
      expect(
        await button(page).evaluate((el) => el.matches(":focus-visible"))
      ).toBe(true)
    }

    // the URL input, with text typed and the caret in the middle
    await focusTarget.fill("https://example.test/spec.yaml")
    await focusTarget.evaluate((el: HTMLInputElement) =>
      el.setSelectionRange(8, 15)
    )
    for (const scheme of ["dark", "light"] as Scheme[]) {
      await flip(page, scheme)
      await dark(page, scheme === "dark")
      await expect(focusTarget).toBeFocused()
      await expect(focusTarget).toHaveValue("https://example.test/spec.yaml")
      expect(
        await focusTarget.evaluate((el: HTMLInputElement) => [
          el.selectionStart,
          el.selectionEnd,
        ])
      ).toEqual([8, 15])
    }

    expect(await order()).toEqual(tabOrder)
  })

  for (const key of ["Space", "Enter"]) {
    test(`UX8: the next ${key} press goes from the OS mode`, async ({
      page,
    }) => {
      await open(page, STANDALONE, "light")
      await page.emulateMedia({ colorScheme: "dark" })
      await dark(page, true)

      await button(page).focus()
      await page.keyboard.press(key)
      await dark(page, false)
      await expect(button(page)).toHaveAttribute("aria-pressed", "false")
      expect(await saved(page)).toBe("light")

      await flip(page, "light")
      await flip(page, "dark")
      await dark(page, false)
    })
  }

  test("UX9: hover is kept, and a press right after a flip ends in the press's mode", async ({
    page,
  }) => {
    await open(page, STANDALONE, "light")
    await button(page).hover()
    const opacity = () =>
      button(page).evaluate((el) => getComputedStyle(el).opacity)
    await expect.poll(opacity).toBe(await opacity())
    const hovered = await opacity()

    await page.emulateMedia({ colorScheme: "dark" })
    await dark(page, true)
    await expect(button(page)).toHaveAttribute("title", LIGHT)
    await expect.poll(opacity).toBe(hovered)

    // a press sent as soon as emulateMedia resolves, without waiting
    await page.emulateMedia({ colorScheme: "light" })
    await button(page).click()
    await expect.poll(() => saved(page)).not.toBeNull()
    const choice = await saved(page)
    await dark(page, choice === "dark")
    await flip(page, "dark")
    await flip(page, "light")
    await dark(page, choice === "dark")
    await expect(button(page)).toHaveAttribute(
      "aria-pressed",
      String(choice === "dark")
    )
  })

  test("UX13: a flip adds no live region or text", async ({ page }) => {
    await open(page, STANDALONE, "light")
    const count = await live(page)
    const text = await page.locator(".topbar").innerText()

    await flip(page, "dark")
    await dark(page, true)
    expect(await live(page)).toBe(count)
    expect(await page.locator(".topbar").innerText()).toBe(text)
    await expect(page.locator("[role=tooltip]")).toHaveCount(0)
  })
})
