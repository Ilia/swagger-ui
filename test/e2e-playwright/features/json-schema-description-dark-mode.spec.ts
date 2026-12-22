/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
import type { Locator, Page } from "@playwright/test"

const MIN_CONTRAST = 4.5
const MUTED = "rgb(183, 188, 191)"
const MARKDOWN = "rgb(228, 230, 230)"
const LIGHT_DESCRIPTION = "rgb(107, 107, 107)"
const LIGHT_LABEL = "rgb(146, 146, 146)"

const PERSON = "/documents/json-schema-document/person.yaml"
const OPENAPI = [
  "/documents/features/json-schema-unified/keywords.openapi31.yaml",
  "/documents/features/json-schema-unified/keywords.openapi32.yaml",
]

// The text colour against the opaque background of its closest schema root.
const contrast = (el: Locator, root: string) =>
  el.evaluate((e, rootSelector) => {
    const luminance = (rgb: string) => {
      const [r, g, b] = rgb
        .match(/[\d.]+/g)!
        .map(Number)
        .slice(0, 3)
        .map((c) => {
          const s = c / 255
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
        })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const bg = getComputedStyle(e.closest(rootSelector)!).backgroundColor
    const fg = luminance(getComputedStyle(e).color)
    const bgL = luminance(bg)
    return {
      opaque: /^rgb\(/.test(bg),
      ratio: (Math.max(fg, bgL) + 0.05) / (Math.min(fg, bgL) + 0.05),
    }
  }, root)

const open = async (page: Page, url: string, dark: boolean) => {
  await page.goto(url)
  if (dark) {
    await page.evaluate(() =>
      document.documentElement.classList.add("dark-mode")
    )
  }
}

const expectReadable = async (el: Locator, root: string, color: string) => {
  await expect(el).toBeVisible()
  await expect(el).toHaveCSS("color", color)
  const { opaque, ratio } = await contrast(el, root)
  expect(opaque, "opaque background").toBe(true)
  expect(ratio).toBeGreaterThanOrEqual(MIN_CONTRAST)
}

const standalone = `/?url=${PERSON}&showExtensions=true`
const description = ".json-schema-2020-12-keyword--description"
const label = ".json-schema-2020-12-keyword__name--extension"

test.describe("JSON Schema descriptions and Extension Keywords label: dark mode", () => {
  test("dark: standalone description and label are light grey", async ({
    page,
  }) => {
    await open(page, standalone, true)
    const root = page.locator(".json-schema-document .json-schema-2020-12")
    await expectReadable(
      root.locator(description).first(),
      ".json-schema-2020-12",
      MUTED
    )
    await expectReadable(
      root.locator(label).first(),
      ".json-schema-2020-12",
      MUTED
    )
  })

  for (const url of OPENAPI) {
    const query = `/?url=${url}&showExtensions=true`

    test(`dark: classic Schemas section (${url.split(".").slice(-2, -1)})`, async ({
      page,
    }) => {
      await open(page, `${query}&defaultModelsExpandDepth=5`, true)
      const pet = page.locator(".models .json-schema-2020-12").first()
      await expect(
        pet.locator(".json-schema-2020-12__title").first()
      ).toHaveText("Pet")
      await expectReadable(
        pet.locator(label).first(),
        ".json-schema-2020-12",
        MUTED
      )
      // Markdown keeps its own, brighter, colour
      await expectReadable(
        pet.locator(`${description} p`).first(),
        ".json-schema-2020-12",
        MARKDOWN
      )
    })

    test(`dark: unified Schemas section (${url.split(".").slice(-2, -1)})`, async ({
      page,
    }) => {
      await open(page, `${query}&unifiedJSONSchemaEnabled=true`, true)
      const pet = page.locator(
        '[data-json-schema-unified-models] [data-json-schema-unified][data-json-schema-level="0"][data-schema-name="Pet"]'
      )
      await pet.locator(":scope > div > button[data-expanded]").click()
      await expectReadable(
        pet
          .locator('[data-keyword="extensionKeywords"]')
          .getByRole("button", { name: "Extension Keywords" })
          .locator("span")
          .first(),
        "[data-json-schema-unified]",
        MUTED
      )
    })
  }

  test("light: unchanged", async ({ page }) => {
    await open(page, standalone, false)
    const root = page.locator(".json-schema-document .json-schema-2020-12")
    await expect(root.locator(description).first()).toHaveCSS(
      "color",
      LIGHT_DESCRIPTION
    )
    await expect(root.locator(label).first()).toHaveCSS("color", LIGHT_LABEL)

    await open(
      page,
      `/?url=${OPENAPI[0]}&showExtensions=true&unifiedJSONSchemaEnabled=true`,
      false
    )
    const pet = page.locator(
      '[data-json-schema-unified-models] [data-json-schema-unified][data-json-schema-level="0"][data-schema-name="Pet"]'
    )
    await pet.locator(":scope > div > button[data-expanded]").click()
    await expect(
      pet
        .locator('[data-keyword="extensionKeywords"]')
        .getByRole("button", { name: "Extension Keywords" })
        .locator("span")
        .first()
    ).toHaveCSS("color", LIGHT_LABEL)
  })
})
