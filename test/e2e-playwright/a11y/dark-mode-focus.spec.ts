/**
 * @prettier
 */
import { test, expect, schemaLocators } from "../support/fixtures"
import type { Locator, Page } from "@playwright/test"

const SPEC_URL = "/?url=/documents/features/petstore-only-pet.openapi.yaml"
const PAD = 10

const controls: Record<string, string> = {
  "operation row": ".opblock-summary-control",
  "Schemas heading": ".models-control",
  "individual schema": ".model-box-control",
  "Send empty value checkbox": ".parameter__empty_value_toggle input:enabled",
  "response media type dropdown": ".responses-wrapper select",
}

type Side = { pixels: number; contrast: number; along: number }

// Compares screenshots of the control with and without keyboard focus and
// reads, on each side outside the control, how many pixels changed and the
// best contrast between a changed pixel and what it replaced (the background
// the ring is drawn on). It stores no screenshots and names no colours, so it
// does not depend on the machine's fonts or on the method colour.
const outlineOnEachSide = async (page: Page, el: Locator, inset: number) => {
  await el.evaluate((e) => e.scrollIntoView({ block: "center" }))
  const b = (await el.boundingBox())!
  const x0 = Math.floor(b.x)
  const y0 = Math.floor(b.y)
  const clip = {
    x: x0 - PAD,
    y: y0 - PAD,
    width: Math.ceil(b.x + b.width) - x0 + 2 * PAD,
    height: Math.ceil(b.y + b.height) - y0 + 2 * PAD,
  }
  await el.evaluate((e: HTMLElement) => e.blur())
  // the box as the browser snaps it to pixels, in clip coordinates
  const box = [
    Math.round(b.x - x0) + PAD,
    Math.round(b.y - y0) + PAD,
    Math.round(b.x + b.width - x0) + PAD,
    Math.round(b.y + b.height - y0) + PAD,
  ]
  const off = await page.screenshot({ clip })
  await el.evaluate((e: HTMLElement) =>
    e.focus({ focusVisible: true, preventScroll: true } as FocusOptions)
  )
  const on = await page.screenshot({ clip })
  const sides = await page.evaluate(
    async ([offPng, onPng, w, h, pad, inset, box]) => {
      const pixels = async (png: string) => {
        const img = new Image()
        img.src = `data:image/png;base64,${png}`
        await img.decode()
        const canvas = document.createElement("canvas")
        canvas.width = img.width
        canvas.height = img.height
        const ctx = canvas.getContext("2d")!
        ctx.drawImage(img, 0, 0)
        return ctx.getImageData(0, 0, img.width, img.height).data
      }
      const luminance = (d: Uint8ClampedArray, i: number) => {
        const [r, g, bl] = [0, 1, 2].map((k) => {
          const v = d[i + k] / 255
          return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * r + 0.7152 * g + 0.0722 * bl
      }
      const [a, c] = [
        await pixels(offPng as string),
        await pixels(onPng as string),
      ]
      const width = (w as number) + 2 * (pad as number)
      const sides: Record<string, Side> = {
        top: { pixels: 0, contrast: 0, along: 0 },
        bottom: { pixels: 0, contrast: 0, along: 0 },
        left: { pixels: 0, contrast: 0, along: 0 },
        right: { pixels: 0, contrast: 0, along: 0 },
      }
      // Positions along each side, corners excluded, that changed in the
      // band where a 2px ring with a 2px offset is drawn (2 to 4px outside).
      const [L, T, R, B] = box as number[]
      const along: Record<string, Set<number>> = {
        top: new Set(),
        bottom: new Set(),
        left: new Set(),
        right: new Set(),
      }
      for (let y = 0; y < (h as number) + 2 * (pad as number); y++) {
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4
          if (![0, 1, 2].some((k) => Math.abs(a[i + k] - c[i + k]) > 12))
            continue
          const [hi, lo] = [luminance(a, i), luminance(c, i)].sort(
            (p, q) => q - p
          )
          const ratio = (hi + 0.05) / (lo + 0.05)
          const inX = x >= L && x < R
          const inY = y >= T && y < B
          if (inX && y >= T - 4 && y < T - 2) along.top.add(x)
          if (inX && y >= B + 2 && y < B + 4) along.bottom.add(x)
          if (inY && x >= L - 4 && x < L - 2) along.left.add(y)
          if (inY && x >= R + 2 && x < R + 4) along.right.add(y)
          const hit = [
            y < (pad as number) + (inset as number) && "top",
            y >= (h as number) + (pad as number) - (inset as number) &&
              "bottom",
            x < (pad as number) + (inset as number) && "left",
            x >= (w as number) + (pad as number) - (inset as number) && "right",
          ] as const
          for (const side of hit) {
            if (!side) continue
            sides[side].pixels++
            sides[side].contrast = Math.max(sides[side].contrast, ratio)
          }
        }
      }
      for (const side of Object.keys(sides))
        sides[side].along = along[side].size
      return sides
    },
    [
      off.toString("base64"),
      on.toString("base64"),
      clip.width - 2 * PAD,
      clip.height - 2 * PAD,
      PAD,
      inset,
      box,
    ]
  )
  return {
    sides,
    width: b.width,
    height: b.height,
    length: { w: box[2] - box[0], h: box[3] - box[1] },
  }
}

// Retried: the layout can still move for a moment after load.
//
// For the browser's own ring: it is drawn on the edge of the control and its
// corners are round, so `inset` counts the control's outermost pixel row as
// part of each side and `coverage` is the share of each side that must change
// (about 60% of the straight side of a 20px button).
//
// `bandCoverage` is for the 2px ring with a 2px offset in dark mode: the share
// of each side's length, corners excluded, that must change in the band where
// that ring is drawn. It catches a neighbour that paints over part of it.
const expectOutline = (
  page: Page,
  el: Locator,
  { minContrast = 3, coverage = 1, inset = 0, bandCoverage = 0 } = {}
) =>
  expect(async () => {
    const { sides, width, height, length } = await outlineOnEachSide(
      page,
      el,
      inset
    )
    // a 2px line along half of a side is enough to rule out clipping
    expect(sides.top.pixels).toBeGreaterThanOrEqual(width * coverage)
    expect(sides.bottom.pixels).toBeGreaterThanOrEqual(width * coverage)
    expect(sides.left.pixels).toBeGreaterThanOrEqual(height * coverage)
    expect(sides.right.pixels).toBeGreaterThanOrEqual(height * coverage)
    for (const side of Object.values(sides)) {
      expect(side.contrast).toBeGreaterThanOrEqual(minContrast)
    }
    expect(sides.top.along).toBeGreaterThanOrEqual(length.w * bandCoverage)
    expect(sides.bottom.along).toBeGreaterThanOrEqual(length.w * bandCoverage)
    expect(sides.left.along).toBeGreaterThanOrEqual(length.h * bandCoverage)
    expect(sides.right.along).toBeGreaterThanOrEqual(length.h * bandCoverage)
  }).toPass()

test.describe("Dark mode keyboard focus", () => {
  test.beforeEach(async ({ page, swaggerUi }) => {
    await page.setViewportSize({ width: 1280, height: 1000 })
    await page.goto(SPEC_URL)
    await swaggerUi.toggleOperation("#operations-pet-addPet")
    await swaggerUi.tryItOut()
    await page
      .locator(
        ".opblock-section-request-body .body-param-content-type > select"
      )
      .selectOption("application/x-www-form-urlencoded")
    // the checkbox is disabled until its value is empty
    await page
      .locator(
        ".opblock-section-request-body .parameters:nth-child(5) > .parameters-col_description .json-schema-form-item-remove"
      )
      .click()
    await page.addStyleTag({
      content: "*{transition:none!important;animation:none!important}",
    })
    await page.evaluate(() =>
      document.documentElement.classList.add("dark-mode")
    )
  })

  for (const [name, selector] of Object.entries(controls)) {
    test(`${name} shows a complete outline on all four sides`, async ({
      page,
    }) => {
      const el = page.locator(selector).first()
      await expect(el).toBeVisible()
      await expectOutline(page, el)
    })
  }

  test("a mouse click on an operation row shows no outline", async ({
    page,
  }) => {
    const row = page.locator(".opblock-summary-control").first()
    await row.click()
    await expect(row).toBeFocused()
    await expect(row).toHaveCSS("outline-style", "none")
  })
})

test.describe("Dark mode keyboard focus on every method colour", () => {
  const methods = ["get", "put", "post", "delete", "options", "head", "patch"]
  const operation = (extra = {}) => ({
    summary: "s",
    responses: { 200: { description: "ok" } },
    ...extra,
  })
  const doc = {
    openapi: "3.0.4",
    info: { title: "t", version: "1" },
    paths: {
      ...Object.fromEntries(
        methods.map((m) => [`/${m}`, { [m]: operation() }])
      ),
      "/trace": { trace: operation() },
      "/deprecated": {
        get: operation({
          deprecated: true,
          parameters: [
            {
              name: "q",
              in: "query",
              allowEmptyValue: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            200: {
              description: "ok",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Pet" },
                },
              },
            },
          },
        }),
      },
    },
    components: {
      schemas: {
        Pet: { type: "object", properties: { id: { type: "integer" } } },
      },
    },
  }

  test("every operation row and the controls in a deprecated operation show a 3:1 outline", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 1000 })
    await page.route(
      (url) => url.pathname === "/all-methods.json",
      (route) => route.fulfill({ json: doc })
    )
    await page.goto("/?url=/all-methods.json")
    await page.addStyleTag({
      content: "*{transition:none!important;animation:none!important}",
    })
    await page.evaluate(() =>
      document.documentElement.classList.add("dark-mode")
    )
    const rows = page.locator(".opblock-summary-control")
    await expect(rows).toHaveCount(methods.length + 2)
    for (let i = 0; i < methods.length + 2; i++) {
      await expectOutline(page, rows.nth(i))
    }

    const deprecated = page.locator(".opblock-deprecated")
    await deprecated.locator(".opblock-summary-control").click()
    await deprecated.locator(".try-out__btn").click()
    await deprecated
      .locator(".responses-wrapper")
      .getByRole("tab", { name: "Schema" })
      .click()
    for (const name of [
      "Send empty value checkbox",
      "response media type dropdown",
      "individual schema",
    ]) {
      await expectOutline(page, deprecated.locator(controls[name]).first())
    }
  })
})

const LINK = "rgb(81, 168, 255)"
const NEUTRAL_10 = "rgb(240, 241, 241)"

const schemaDoc = (openapi: string) => {
  const operation = (extra = {}) => ({
    summary: "s",
    ...extra,
    responses: {
      200: {
        description: "ok",
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/Pet" } },
        },
      },
    },
  })
  return {
    openapi,
    info: { title: "t", version: "1" },
    paths: {
      "/pets": { get: operation() },
      "/old": { get: operation({ deprecated: true }) },
    },
    components: {
      schemas: {
        Pet: {
          type: "object",
          properties: {
            id: { type: "integer" },
            owner: {
              type: "object",
              properties: { name: { type: "string" } },
            },
          },
        },
      },
    },
  }
}

const HEADING = "[data-json-schema-unified-models] > h4 > button"

for (const openapi of ["3.1.1", "3.2.0"]) {
  for (const unified of [false, true]) {
    test.describe(`Keyboard focus on schemas, OpenAPI ${openapi}, ${
      unified ? "unified" : "classic"
    } view`, () => {
      const open = async (
        page: Page,
        scheme: "dark" | "light",
        width = 1280
      ) => {
        await page.setViewportSize({ width, height: 1000 })
        await page.route(
          (url) => url.pathname === "/schema-focus.json",
          (route) => route.fulfill({ json: schemaDoc(openapi) })
        )
        await page.emulateMedia({ colorScheme: scheme })
        await page.goto(
          `/?url=/schema-focus.json${
            unified ? "&unifiedJSONSchemaEnabled=true" : ""
          }`
        )
        if (scheme === "dark")
          await expect(page.locator("#swagger-ui.dark-mode")).toHaveCount(1)
        await page.addStyleTag({
          content: "*{transition:none!important;animation:none!important}",
        })
        const ui = schemaLocators(page, unified)
        for (const op of ["", ".opblock-deprecated"]) {
          const block = page.locator(
            op ? ".opblock-deprecated" : ".opblock:not(.opblock-deprecated)"
          )
          await block.locator(".opblock-summary-control").click()
          await block
            .locator(".responses-wrapper")
            .getByRole("tab", { name: "Schema" })
            .click()
        }
        return ui
      }

      // [name, locator, colour in dark mode]
      const controls = (page: Page, ui: ReturnType<typeof schemaLocators>) => {
        const schemaButton = (scope: Locator) => ui.accordion(scope).first()
        const normal = page.locator(".opblock:not(.opblock-deprecated)")
        const deprecated = page.locator(".opblock-deprecated")
        const list: [string, Locator, string][] = [
          ["Schemas section", schemaButton(ui.modelsSection()), LINK],
          ["response Schema tab", schemaButton(normal), LINK],
          [
            "response Schema tab, deprecated",
            schemaButton(deprecated),
            NEUTRAL_10,
          ],
        ]
        if (unified) list.push(["Schemas heading", page.locator(HEADING), LINK])
        return list
      }

      const focusByKeyboard = (el: Locator) =>
        el.evaluate((e: HTMLElement) =>
          e.focus({ focusVisible: true } as FocusOptions)
        )

      const names = [
        "Schemas section",
        "response Schema tab",
        "response Schema tab, deprecated",
        ...(unified ? ["Schemas heading"] : []),
      ]
      const control = (
        page: Page,
        ui: ReturnType<typeof schemaLocators>,
        name: string
      ) => controls(page, ui).find(([n]) => n === name)!

      for (const name of names) {
        test(`dark: keyboard focus on the ${name} shows a 2px #51a8ff ring on all four sides`, async ({
          page,
        }) => {
          const ui = await open(page, "dark")
          const [, el, color] = control(page, ui, name)
          await expectOutline(page, el, { bandCoverage: 0.9 })
          await expect(el).toHaveCSS("outline-width", "2px")
          await expect(el).toHaveCSS("outline-offset", "2px")
          await expect(el).toHaveCSS("outline-color", color)
        })

        test(`light: keyboard focus on the ${name} shows the browser ring on all four sides`, async ({
          page,
        }) => {
          const ui = await open(page, "light")
          await expectOutline(page, control(page, ui, name)[1], {
            minContrast: 1,
            coverage: 0.5,
            inset: 1,
          })
        })
      }

      test("dark: a mouse click leaves no ring", async ({ page }) => {
        const ui = await open(page, "dark")
        for (const [, el] of controls(page, ui)) {
          await el.click()
          await expect(el).toBeFocused()
          await expect(el).toHaveCSS("outline-style", "none")
        }
      })

      test("light: a mouse click on a schema button leaves no ring", async ({
        page,
      }) => {
        const ui = await open(page, "light")
        for (const [name, el] of controls(page, ui)) {
          if (name === "Schemas heading") continue // keeps `outline: auto`
          await el.click()
          await expect(el).toBeFocused()
          await expect(el).toHaveCSS("outline-style", "none")
        }
      })

      test("dark: Shift+Tab onto a control shows the ring", async ({
        page,
      }) => {
        const ui = await open(page, "dark")
        const el = controls(page, ui)[0][1]
        await focusByKeyboard(el)
        await page.keyboard.press("Tab")
        await expect(el).not.toBeFocused()
        await page.keyboard.press("Shift+Tab")
        await expect(el).toBeFocused()
        await expect(el).toHaveCSS("outline-style", "solid")
      })

      test("dark: Enter toggles the schema and the ring stays", async ({
        page,
      }) => {
        const ui = await open(page, "dark")
        const el = controls(page, ui)[0][1]
        await focusByKeyboard(el)
        const before = await el.getAttribute("aria-expanded")
        await page.keyboard.press("Enter")
        await expect(el).toHaveAttribute(
          "aria-expanded",
          before === "true" ? "false" : "true"
        )
        await expect(el).toBeFocused()
        await expect(el).toHaveCSS("outline-style", "solid")
        await expectOutline(page, el, { bandCoverage: 0.9 })
      })

      test("moving focus moves nothing", async ({ page }) => {
        const ui = await open(page, "dark")
        for (const [name, el] of controls(page, ui)) {
          if (name !== "Schemas section" && name !== "Schemas heading") continue
          await el.evaluate((e: HTMLElement) => e.blur())
          const blurred = await el.boundingBox()
          await focusByKeyboard(el)
          expect(await el.boundingBox()).toEqual(blurred)
        }
      })

      test("switching the theme while focused swaps the ring", async ({
        page,
      }) => {
        const ui = await open(page, "dark")
        const el = controls(page, ui)[0][1]
        await focusByKeyboard(el)
        await expect(el).toHaveCSS("outline-color", LINK)
        await page.evaluate(() =>
          (
            window as unknown as {
              ui: { themeActions: { setDarkMode: (dark: boolean) => void } }
            }
          ).ui.themeActions.setDarkMode(false)
        )
        await expect(page.locator("#swagger-ui.dark-mode")).toHaveCount(0)
        await expect(el).toBeFocused()
        await expect(el).not.toHaveCSS("outline-color", LINK)
        await expect(el).not.toHaveCSS("outline-style", "none")
      })

      test("forced colours: keyboard focus still shows a ring", async ({
        page,
      }) => {
        const ui = await open(page, "dark")
        await page.emulateMedia({ forcedColors: "active" })
        await expectOutline(page, controls(page, ui)[0][1], {
          minContrast: 1,
          bandCoverage: 0.9,
        })
      })

      test("375px wide: the ring is not clipped", async ({ page }) => {
        const ui = await open(page, "dark", 375)
        for (const [name, el] of controls(page, ui)) {
          if (name !== "Schemas section" && name !== "Schemas heading") continue
          await expectOutline(page, el, { bandCoverage: 0.9 })
        }
      })
    })
  }
}

test.describe("Keyboard focus in the top bar", () => {
  const URL_BOX = '.download-url-wrapper input[type="text"]'
  const DROPDOWN = ".download-url-wrapper .select-label select"
  const BLUE = "rgb(19, 145, 255)"

  const open = async (
    page: Page,
    scheme: "dark" | "light",
    path: string,
    selector: string
  ) => {
    await page.setViewportSize({ width: 1280, height: 1000 })
    await page.emulateMedia({ colorScheme: scheme })
    await page.goto(path)
    if (scheme === "dark")
      await expect(page.locator("#swagger-ui.dark-mode")).toHaveCount(1)
    await page.addStyleTag({
      content: "*{transition:none!important;animation:none!important}",
    })
    const el = page.locator(selector)
    await expect(el).toBeEnabled()
    return el
  }

  const openUrlBox = (page: Page, scheme: "dark" | "light") =>
    open(page, scheme, SPEC_URL, URL_BOX)
  const openDropdown = (page: Page, scheme: "dark" | "light") =>
    open(page, scheme, "/?configUrl=/configs/urls.yaml", DROPDOWN)

  const focusByKeyboard = (el: Locator) =>
    el.evaluate((e: HTMLElement) =>
      e.focus({ focusVisible: true } as FocusOptions)
    )

  for (const scheme of ["light", "dark"] as const) {
    test(`${scheme}: keyboard focus on the URL box shows a complete outline`, async ({
      page,
    }) => {
      const el = await openUrlBox(page, scheme)
      await focusByKeyboard(el)
      await expectOutline(page, el, { inset: 8 })
      await expect(el).toHaveCSS("outline-style", "solid")
      await expect(el).toHaveCSS("outline-width", "2px")
      await expect(el).toHaveCSS("outline-color", BLUE)
      await expect(el).toHaveCSS("outline-offset", "-6px")
    })

    test(`${scheme}: keyboard focus on the definition dropdown shows a complete outline`, async ({
      page,
    }) => {
      const el = await openDropdown(page, scheme)
      await focusByKeyboard(el)
      await expectOutline(page, el, { bandCoverage: 0.9 })
      await expect(el).toHaveCSS("outline-style", "solid")
      await expect(el).toHaveCSS("outline-width", "2px")
      await expect(el).toHaveCSS("outline-color", BLUE)
      await expect(el).toHaveCSS("outline-offset", "2px")
    })

    test(`${scheme}: focusing the URL box leaves the Explore button as it was`, async ({
      page,
    }) => {
      const el = await openUrlBox(page, scheme)
      const button = page.locator(".download-url-button")
      const blurred = await button.screenshot()
      await focusByKeyboard(el)
      await expect(el).toBeFocused()
      // Chromium repaints the button's rounded corners by 1 level of a channel
      // when the page repaints (8 to 12 pixels on main). Allow that and
      // nothing more: no pixel off by over 1, and only a few off by 1.
      const diff = await page.evaluate(
        async ([before, after]) => {
          const pixels = async (png: string) => {
            const img = new Image()
            img.src = `data:image/png;base64,${png}`
            await img.decode()
            const canvas = document.createElement("canvas")
            canvas.width = img.width
            canvas.height = img.height
            const ctx = canvas.getContext("2d")!
            ctx.drawImage(img, 0, 0)
            return {
              size: [img.width, img.height],
              data: ctx.getImageData(0, 0, img.width, img.height).data,
            }
          }
          const [a, b] = [await pixels(before), await pixels(after)]
          let over = 0
          let off = 0
          if (a.size.join() === b.size.join())
            for (let i = 0; i < a.data.length; i += 4) {
              const d = Math.max(
                ...[0, 1, 2, 3].map((k) =>
                  Math.abs(a.data[i + k] - b.data[i + k])
                )
              )
              if (d > 1) over++
              else if (d === 1) off++
            }
          return { before: a.size, after: b.size, over, off }
        },
        [
          blurred.toString("base64"),
          (await button.screenshot()).toString("base64"),
        ]
      )
      expect(diff.after).toEqual(diff.before)
      expect(diff.over).toBe(0)
      expect(diff.off).toBeLessThanOrEqual(32)
    })

    test(`${scheme}: without focus neither control shows an outline`, async ({
      page,
    }) => {
      const urlBox = await openUrlBox(page, scheme)
      await focusByKeyboard(urlBox)
      await urlBox.evaluate((e: HTMLElement) => e.blur())
      await expect(urlBox).toHaveCSS("outline-style", "none")

      const dropdown = await openDropdown(page, scheme)
      await focusByKeyboard(dropdown)
      await dropdown.evaluate((e: HTMLElement) => e.blur())
      await expect(dropdown).toHaveCSS("outline-style", "none")
    })
  }
})
