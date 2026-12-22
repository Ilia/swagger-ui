/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"

import type { Page } from "@playwright/test"

type Mode = "light" | "dark"

const classic = (mode: Mode) =>
  `/?layout=BaseLayout&theme.defaultMode=${mode}&docExpansion=full&url=/documents/petstore-expanded.openapi.yaml`
const unified = (mode: Mode) =>
  `/?layout=BaseLayout&theme.defaultMode=${mode}&unifiedJSONSchemaEnabled=true&url=/documents/features/json-schema-unified/keywords.openapi31.yaml`

const unifiedTitle = (page: Page) =>
  page
    .locator(
      '[data-json-schema-unified-models] [data-json-schema-unified][data-schema-name="Pet"]'
    )
    .first()
    .locator("[data-json-schema-title]")
    .first()

const pages = {
  classic: {
    url: classic,
    ready: async (page: Page) => {
      await expect(page.locator(".opblock-body")).toHaveCount(4)
      await expect(page.locator("section.models")).toBeVisible()
    },
  },
  unified: {
    url: unified,
    ready: async (page: Page) => {
      await expect(unifiedTitle(page)).toHaveText("Pet")
      await expect(
        page.locator("[data-json-schema-unified-models]")
      ).toBeVisible()
    },
  },
}

const paint = (page: Page) =>
  page.evaluate(() => {
    const props = [
      "color",
      "background-color",
      "background-image",
      "border-top-color",
      "border-right-color",
      "border-bottom-color",
      "border-left-color",
      "outline-color",
      "text-decoration-color",
      "fill",
      "stroke",
      "box-shadow",
      "opacity",
      "color-scheme",
    ]
    return [
      ...document.querySelectorAll("html, body, #swagger-ui, #swagger-ui *"),
    ].map((el) => {
      const style = getComputedStyle(el)
      return [
        el.tagName,
        ...props.map((prop) => style.getPropertyValue(prop)),
      ].join("|")
    })
  })

// The page keeps rendering after the waits in `ready` (spinners, examples):
// take the light reference once two reads in a row agree.
const settled = async (page: Page) => {
  let previous = await paint(page)
  await expect
    .poll(async () => {
      const current = await paint(page)
      const same = JSON.stringify(current) === JSON.stringify(previous)
      previous = current
      return same
    })
    .toBe(true)
  return previous
}

const load = async (
  page: Page,
  view: keyof typeof pages,
  mode: Mode
): Promise<void> => {
  await page.goto(pages[view].url(mode))
  await expect(page.locator("#swagger-ui")).toHaveClass(
    mode === "dark" ? /dark-mode/ : /^(?!.*dark-mode)/
  )
  await pages[view].ready(page)
  await page.addStyleTag({ path: "dist/index.css" })
}

test.describe("Dark mode printing", () => {
  for (const view of ["classic", "unified"] as const) {
    for (const forcedColors of ["none", "active"] as const) {
      test(`prints dark mode like light mode: ${view}, forced colors ${forcedColors}`, async ({
        page,
      }) => {
        await page.emulateMedia({
          colorScheme: "light",
          media: "print",
          forcedColors,
        })

        await load(page, view, "light")
        const light = await settled(page)

        await load(page, view, "dark")
        // Forced colors replace the page colors in light mode too.
        const forced = forcedColors === "active"
        await expect(page.locator("html")).toHaveCSS(
          "color-scheme",
          forced ? "light dark" : "normal"
        )
        await expect(page.locator("body")).toHaveCSS(
          "background-color",
          forced ? "rgb(255, 255, 255)" : "rgb(250, 250, 250)"
        )
        await expect.poll(() => paint(page)).toEqual(light)
      })
    }
  }

  test("keeps dark mode on screen", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light", media: "screen" })

    await load(page, "classic", "dark")
    await expect(page.locator(".swagger-ui").first()).toHaveCSS(
      "background-color",
      "rgb(28, 32, 34)"
    )
    await expect(page.locator(".swagger-ui").first()).toHaveCSS(
      "color-scheme",
      "dark"
    )
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark")
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      "rgb(28, 32, 34)"
    )

    await load(page, "unified", "light")
    const lightColor = await unifiedTitle(page).evaluate(
      (el) => getComputedStyle(el).color
    )
    await load(page, "unified", "dark")
    await expect
      .poll(() =>
        unifiedTitle(page).evaluate((el) => getComputedStyle(el).color)
      )
      .not.toBe(lightColor)
  })
})
