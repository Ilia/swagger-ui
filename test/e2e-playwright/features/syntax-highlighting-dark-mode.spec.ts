/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
import type { Page } from "@playwright/test"

const MIN_CONTRAST = 4.5
const DOCUMENT_URL = "/documents/features/syntax-highlighting-json-oas3.yaml"
const OPERATION = "#operations-default-post_setServices"
const WHITE = "rgb(255, 255, 255)"
const NEUTRAL_95 = "rgb(42, 46, 48)"
const OTHER_THEMES = [
  "agate",
  "arta",
  "monokai",
  "nord",
  "obsidian",
  "tomorrow-night",
]

const EXAMPLES = ".highlight-code pre.microlight"
const CURL = ".curl-command pre.microlight"
const RESPONSE_BODY = ".live-responses-table .highlight-code pre.microlight"
const REQUEST_URL = ".request-url pre.microlight"

const url = (theme: string, extra = "") =>
  `/?url=${DOCUMENT_URL}&syntaxHighlight.theme=${theme}${extra}`

type BlockStyle = {
  theme: string | null
  background: string
  colorScheme: string
  borderRadius: string
  // The `pre` and every `span` in it, against the nearest opaque background.
  ratios: { text: string; color: string; ratio: number }[]
}

const readBlocks = (page: Page, selector: string): Promise<BlockStyle[]> =>
  page.locator(selector).evaluateAll((blocks) => {
    const channels = (rgb: string) => rgb.match(/[\d.]+/g)!.map(Number)
    const luminance = (rgb: string) => {
      const [r, g, b] = channels(rgb)
        .slice(0, 3)
        .map((c) => {
          const s = c / 255
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
        })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const ratio = (el: Element) => {
      let bgEl: Element | null = el
      let bg = "rgba(0, 0, 0, 0)"
      while (bgEl) {
        bg = getComputedStyle(bgEl).backgroundColor
        if ((channels(bg)[3] ?? 1) > 0) break
        bgEl = bgEl.parentElement
      }
      const color = getComputedStyle(el).color
      const fg = luminance(color)
      const bgL = luminance(bg)
      return {
        text: (el.textContent ?? "").trim().slice(0, 30),
        color,
        ratio: (Math.max(fg, bgL) + 0.05) / (Math.min(fg, bgL) + 0.05),
      }
    }
    return blocks.map((pre) => {
      const style = getComputedStyle(pre)
      return {
        theme: pre.getAttribute("data-syntax-theme"),
        background: style.backgroundColor,
        colorScheme: style.colorScheme,
        borderRadius: style.borderRadius,
        ratios: [pre, ...pre.querySelectorAll("span")].map(ratio),
      }
    })
  })

const open = async (page: Page, theme: string, extra = "") => {
  await page.goto(url(theme, extra))
}

const goDark = async (page: Page) => {
  await page.evaluate(() => document.documentElement.classList.add("dark-mode"))
}

const expandOperation = async (
  page: Page,
  swaggerUi: { toggleOperation: (s: string) => Promise<void> }
) => {
  await swaggerUi.toggleOperation(OPERATION)
  await expect(page.locator(EXAMPLES).first()).toBeVisible()
}

const execute = async (
  page: Page,
  swaggerUi: { tryItOut: () => Promise<void>; execute: () => Promise<void> }
) => {
  await page.route("**/v1/setServices", (route) =>
    route.fulfill({
      json: { status: true, count: 1, name: "a" },
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "*",
      },
    })
  )
  await swaggerUi.tryItOut()
  await swaggerUi.execute()
  await expect(page.locator(RESPONSE_BODY).first()).toBeVisible()
  await expect(page.locator(CURL).first()).toBeVisible()
  await expect(page.locator(REQUEST_URL).first()).toBeVisible()
}

const expectIdeaLight = async (page: Page, selector: string, name: string) => {
  const blocks = await readBlocks(page, selector)
  expect(blocks.length, `${name}: blocks found`).toBeGreaterThan(0)
  for (const block of blocks) {
    expect.soft(block.theme, `${name} data-syntax-theme`).toBe("idea")
    expect.soft(block.background, `${name} background`).toBe(WHITE)
    expect.soft(block.colorScheme, `${name} color-scheme`).toBe("light")
    for (const { text, color, ratio } of block.ratios) {
      expect
        .soft(
          ratio,
          `${name} "${text}" ${color} contrast ${ratio.toFixed(2)}:1`
        )
        .toBeGreaterThanOrEqual(MIN_CONTRAST)
    }
  }
}

test.describe("Syntax highlighting: dark mode", () => {
  test("idea stays light and readable in the examples", async ({
    page,
    swaggerUi,
  }) => {
    await open(page, "idea")
    await goDark(page)
    await expandOperation(page, swaggerUi)
    await expectIdeaLight(page, EXAMPLES, "examples")
  })

  test("idea stays light and readable after Execute, plain blocks stay dark", async ({
    page,
    swaggerUi,
  }) => {
    await open(page, "idea")
    await goDark(page)
    await expandOperation(page, swaggerUi)
    await execute(page, swaggerUi)

    await expectIdeaLight(page, CURL, "curl")
    await expectIdeaLight(page, RESPONSE_BODY, "response body")

    const requestUrl = await readBlocks(page, REQUEST_URL)
    expect(requestUrl.length).toBeGreaterThan(0)
    for (const block of requestUrl) {
      expect.soft(block.theme, "request url data-syntax-theme").toBeNull()
      expect.soft(block.background, "request url background").toBe(NEUTRAL_95)
      expect.soft(block.colorScheme, "request url color-scheme").toBe("dark")
    }

    // The buttons keep their dark colours over the white block, and the
    // block keeps its rounded corners.
    await expect(page.locator(".curl-command .copy-to-clipboard")).toHaveCSS(
      "background-color",
      "rgb(84, 93, 97)"
    )
    for (const selector of [EXAMPLES, CURL]) {
      for (const block of await readBlocks(page, selector)) {
        expect.soft(block.borderRadius, `${selector} border-radius`).toBe("4px")
      }
    }
  })

  for (const theme of OTHER_THEMES) {
    test(`${theme} keeps the dark block`, async ({ page, swaggerUi }) => {
      const expectDark = async (selector: string) => {
        const blocks = await readBlocks(page, selector)
        expect(blocks.length, `${theme} ${selector} found`).toBeGreaterThan(0)
        for (const block of blocks) {
          expect
            .soft(block.background, `${theme} ${selector} background`)
            .toBe(NEUTRAL_95)
          expect
            .soft(block.colorScheme, `${theme} ${selector} color-scheme`)
            .toBe("dark")
          expect
            .soft(block.borderRadius, `${theme} ${selector} border-radius`)
            .toBe("4px")
        }
      }

      await open(page, theme)
      await goDark(page)
      await expandOperation(page, swaggerUi)
      // Before Try it out, which replaces the request example with an editor.
      await expectDark(EXAMPLES)

      await execute(page, swaggerUi)
      await expectDark(CURL)
      await expectDark(RESPONSE_BODY)
    })
  }

  test("idea is white in light mode, as before", async ({
    page,
    swaggerUi,
  }) => {
    await open(page, "idea")
    await expandOperation(page, swaggerUi)
    const blocks = await readBlocks(page, EXAMPLES)
    expect(blocks.length).toBeGreaterThan(0)
    for (const block of blocks) {
      expect.soft(block.background, "light background").toBe(WHITE)
    }
  })

  test("idea follows forced colours like the other blocks", async ({
    page,
    swaggerUi,
  }) => {
    await page.emulateMedia({ forcedColors: "active" })
    await open(page, "idea")
    await goDark(page)
    await expandOperation(page, swaggerUi)
    await execute(page, swaggerUi)
    const [example] = await readBlocks(page, EXAMPLES)
    const [requestUrl] = await readBlocks(page, REQUEST_URL)
    expect(example.background).toBe(requestUrl.background)
  })

  test("idea stays white while the toggle switches modes", async ({
    page,
    swaggerUi,
  }) => {
    await open(page, "idea", "&theme.defaultMode=dark")
    await expect(page.locator("#swagger-ui")).toHaveClass(/dark-mode/)
    await expandOperation(page, swaggerUi)

    const toggle = page.locator(".dark-mode-toggle button")
    const example = page.locator(EXAMPLES).first()
    const check = async (state: string, schemes: string[]) => {
      await expect(example, `${state} background`).toHaveCSS(
        "background-color",
        WHITE
      )
      const [block] = await readBlocks(page, EXAMPLES)
      expect
        .soft(schemes, `${state} color-scheme ${block.colorScheme}`)
        .toContain(block.colorScheme)
    }

    await check("dark, loaded", ["light"])
    await toggle.click()
    await expect(page.locator("#swagger-ui")).not.toHaveClass(/dark-mode/)
    await check("light, after click", ["light", "normal"])
    await toggle.click()
    await expect(page.locator("#swagger-ui")).toHaveClass(/dark-mode/)
    await check("dark, after click", ["light"])
  })
})
