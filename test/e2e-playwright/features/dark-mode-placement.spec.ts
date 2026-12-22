/**
 * @prettier
 */
import { test, expect, schemaLocators } from "../support/fixtures"
import type { ElementHandle, Page } from "@playwright/test"

type Placement = "html" | "body" | "wrapper" | "mount" | "self"

// BaseLayout has no top bar, so no DarkModeToggle rewrites the class: the host page owns it.
const url = (unified: boolean) =>
  `/?url=/documents/petstore-expanded.openapi.yaml&layout=BaseLayout&unifiedJSONSchemaEnabled=${unified}`

async function loadWithClassOn(
  page: Page,
  unified: boolean,
  placement: Placement
) {
  await page.goto(url(unified))
  await expect(schemaLocators(page, unified).model("Pet")).toBeVisible()
  await page.evaluate((where) => {
    const mount = document.getElementById("swagger-ui")!
    let target: Element = mount
    if (where === "html") target = document.documentElement
    if (where === "body") target = document.body
    if (where === "self") target = mount.querySelector(".swagger-ui")!
    if (where === "wrapper") {
      target = document.createElement("div")
      mount.before(target)
      target.append(mount)
    }
    target.classList.add("dark-mode")
  }, placement)
}

// Finishes the CSS transitions (the classic schemas have `transition: all 0.5s`),
// then reads the final computed colours, all in one call.
async function readStyles(page: Page, unified: boolean) {
  const s = schemaLocators(page, unified)
  const handles = await Promise.all(
    [
      page.locator(".swagger-ui").first(),
      s.modelsSection().first(),
      s.modelsHeading().locator("span").first(),
      s.model("Pet").first(),
    ].map((locator) => locator.elementHandle())
  )
  return page.evaluate((els) => {
    document
      .getAnimations()
      .filter((a) => a instanceof CSSTransition)
      .forEach((a) => a.finish())
    const read = (el: Element, props: string[]) =>
      Object.fromEntries(
        props.map((p) => [p, getComputedStyle(el).getPropertyValue(p)])
      )
    const colours = ["color", "background-color"]
    return {
      root: read(els[0], [...colours, "color-scheme"]),
      schemas: read(els[1], colours),
      heading: read(els[2], colours),
      pet: read(els[3], colours),
    }
  }, handles as ElementHandle<Element>[])
}

test.describe("Dark mode class placement", () => {
  for (const unified of [false, true]) {
    for (const placement of ["body", "wrapper", "mount", "self"] as const) {
      test(`${placement} gives the same colours as <html> (unified JSON Schema ${unified ? "on" : "off"})`, async ({
        page,
      }) => {
        await loadWithClassOn(page, unified, "html")
        const reference = await readStyles(page, unified)
        // The reference must really be dark, or every placement could pass by staying light.
        expect(reference.root["background-color"]).toBe("rgb(28, 32, 34)")

        await loadWithClassOn(page, unified, placement)
        expect(await readStyles(page, unified)).toEqual(reference)
      })
    }
  }
})
