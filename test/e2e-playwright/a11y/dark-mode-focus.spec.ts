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

  // Next to Clear, the ring (#f0f1f1) lies over Clear's top and bottom 2px
  // borders (#e4e6e6), which differ by no more than the helper's threshold, so
  // 4 of the 30 rows on Execute's right side cannot count as changed.
  const GROUP_COVERAGE = 0.8
  const BAND = "rgb(8, 10, 11) 0px 0px 0px 2px"
  const RING = "rgb(240, 241, 241)"
  const LIGHT_BAND = "rgb(255, 255, 255) 0px 0px 0px 2px"
  const LIGHT_RING = "rgb(0, 0, 0)"
  const GLOW = "rgba(0, 0, 0, 0.3) 0px 0px 5px 0px"
  const BASE_SHADOW = "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px"
  const open = async (page: Page, scheme: "dark" | "light", width = 1280) => {
    await page.setViewportSize({ width, height: 1000 })
    await page.route(
      (url) => url.pathname === "/all-methods.json",
      (route) => route.fulfill({ json: doc })
    )
    await page.route(
      (url) => url.pathname === "/get",
      (route) => route.fulfill({ json: {} })
    )
    await page.emulateMedia({ colorScheme: scheme })
    await page.goto("/?url=/all-methods.json")
    await expect(page.locator("#swagger-ui.dark-mode")).toHaveCount(
      scheme === "dark" ? 1 : 0
    )
    await page.addStyleTag({
      content: "*{transition:none!important;animation:none!important}",
    })
  }
  const get = (page: Page) =>
    page.locator(".opblock-get:not(.opblock-deprecated)").first()
  const tryOut = async (op: Locator) => {
    await op.locator(".opblock-summary-control").click()
    await op.locator(".try-out__btn").click()
  }
  const focus = (el: Locator) =>
    el.evaluate((e) => e.focus({ focusVisible: true } as FocusOptions))
  const bounds = (...els: Locator[]) =>
    Promise.all(els.map((el) => el.boundingBox()))
  // the pixel 1px outside Execute's right edge, at its vertical centre
  const pixelAt = async (page: Page, el: Locator) => {
    const box = (await el.boundingBox())!
    const png = await page.screenshot({
      clip: {
        x: Math.floor(box.x + box.width) + 1,
        y: Math.round(box.y + box.height / 2),
        width: 1,
        height: 1,
      },
    })
    return page.evaluate(async (b64) => {
      const img = new Image()
      img.src = `data:image/png;base64,${b64}`
      await img.decode()
      const canvas = document.createElement("canvas")
      canvas.width = canvas.height = 1
      const ctx = canvas.getContext("2d")!
      ctx.drawImage(img, 0, 0)
      return Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3))
    }, png.toString("base64"))
  }
  // runs GET and leaves Execute next to Clear, focused by keyboard
  const executed = async (page: Page) => {
    const execute = get(page).locator(".btn.execute")
    await execute.click()
    const inGroup = get(page).locator(".btn-group .btn.execute")
    await expect(inGroup).toBeEnabled()
    await inGroup.evaluate((e: HTMLElement) => e.blur())
    await focus(inGroup)
    return inGroup
  }

  test("Execute focused by keyboard shows a light ring and a dark gap on every method", async ({
    page,
  }) => {
    await open(page, "dark")
    const ops = page.locator(".opblock")
    await expect(ops).toHaveCount(methods.length + 2)
    for (let i = 0; i < methods.length + 2; i++) {
      await tryOut(ops.nth(i))
      const execute = ops.nth(i).locator(".btn.execute")
      await focus(execute)
      await expect(execute).toHaveCSS("outline-style", "solid")
      await expect(execute).toHaveCSS("outline-width", "2px")
      await expect(execute).toHaveCSS("outline-color", RING)
      await expect(execute).toHaveCSS("outline-offset", "2px")
      await expect(execute).toHaveCSS("box-shadow", BAND)
      await expect(execute).toHaveCSS("background-color", "rgb(81, 168, 255)")
      await expect(execute).toHaveCSS("color", "rgb(8, 10, 11)")
      await expectOutline(page, execute, { bandCoverage: 0.9 })
    }
  })

  test("next to Clear the ring is not cut by Clear's border", async ({
    page,
  }) => {
    await open(page, "dark")
    await tryOut(get(page))
    const idle = await bounds(get(page).locator(".btn.execute"))
    await get(page)
      .locator(".btn.execute")
      .evaluate((e) => e.blur())
    expect(await bounds(get(page).locator(".btn.execute"))).toEqual(idle)
    await focus(get(page).locator(".btn.execute"))
    expect(await bounds(get(page).locator(".btn.execute"))).toEqual(idle)

    const execute = await executed(page)
    const clear = get(page).locator(".btn-group .btn-clear")
    await expect(execute).toHaveCSS("z-index", "1")
    for (const c of await pixelAt(page, execute))
      expect(c).toBeLessThanOrEqual(40)
    await expectOutline(page, execute, { bandCoverage: GROUP_COVERAGE })

    // moving focus moves nothing
    const focused = await bounds(execute, clear)
    await execute.evaluate((e: HTMLElement) => e.blur())
    expect(await bounds(execute, clear)).toEqual(focused)
    await focus(execute)

    await page.keyboard.press("Tab")
    await expect(clear).toBeFocused()
    await expect(execute).toHaveCSS("outline-style", "none")
    await expect(execute).not.toHaveCSS("box-shadow", BAND)
    await page.keyboard.press("Shift+Tab")
    await expect(execute).toBeFocused()
    await expect(execute).toHaveCSS("outline-color", RING)
    await expect(execute).toHaveCSS("box-shadow", BAND)

    await execute.evaluate((e: HTMLElement) => e.blur())
    for (const c of await pixelAt(page, execute))
      expect(c).toBeGreaterThanOrEqual(200)
  })

  test("light: after a keyboard restore next to Clear the ring is not cut by Clear's border", async ({
    page,
  }) => {
    await open(page, "light")
    await tryOut(get(page))
    const first = get(page).locator(".btn.execute")
    await focus(first)
    await page.keyboard.press("Enter")
    const execute = get(page).locator(".btn-group .btn.execute")
    const clear = get(page).locator(".btn-group .btn-clear")
    await expect(execute).toBeEnabled()
    await expect(execute).toBeFocused()
    await expect(execute).toHaveCSS("position", "relative")
    await expect(execute).toHaveCSS("z-index", "1")
    await expect(execute).toHaveCSS("outline-color", LIGHT_RING)
    await expect(execute).toHaveCSS("box-shadow", LIGHT_BAND)
    await expectOutline(page, execute, { bandCoverage: 0.9 })

    // moving focus moves nothing
    const focused = await bounds(execute, clear)
    await execute.evaluate((e: HTMLElement) => e.blur())
    expect(await bounds(execute, clear)).toEqual(focused)
    await focus(execute)
    expect(await bounds(execute, clear)).toEqual(focused)

    await page.keyboard.press("Tab")
    await expect(clear).toBeFocused()
    await expect(execute).toHaveCSS("z-index", "auto")
    await expect(clear).toHaveCSS("outline-style", "auto")
    await expect(clear).toHaveCSS("box-shadow", BASE_SHADOW)
  })

  for (const scheme of ["dark", "light"] as const) {
    test(`${scheme}: a mouse press on Execute shows no ring`, async ({
      page,
    }) => {
      await open(page, scheme)
      await tryOut(get(page))
      const execute = get(page).locator(".btn.execute")
      const box = (await execute.boundingBox())!
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await page.mouse.down()
      await expect(execute).toBeFocused()
      await expect(execute).toHaveCSS("outline-style", "none")
      await expect(execute).not.toHaveCSS(
        "box-shadow",
        scheme === "dark" ? BAND : LIGHT_BAND
      )
      // off the button before release, so nothing is executed
      await page.mouse.move(box.x - 20, box.y - 20)
      await page.mouse.up()
      await expect(get(page).locator(".btn-group")).toHaveCount(0)
    })
  }

  test("Tab and Shift+Tab turn the ring on and off", async ({ page }) => {
    await open(page, "dark")
    await tryOut(get(page))
    const execute = get(page).locator(".btn.execute")
    const before = get(page).locator(".try-out__btn")
    await focus(before)
    await page.keyboard.press("Tab")
    await expect(execute).toBeFocused()
    await expect(execute).toHaveCSS("outline-color", RING)
    await page.keyboard.press("Shift+Tab")
    await expect(before).toBeFocused()
    await expect(execute).toHaveCSS("outline-style", "none")
  })

  for (const scheme of ["dark", "light"] as const) {
    test(`${scheme}: hovering keeps the glow unfocused and the two tones focused`, async ({
      page,
    }) => {
      await open(page, scheme)
      await tryOut(get(page))
      const execute = get(page).locator(".btn.execute")
      await execute.hover()
      await expect(execute).toHaveCSS("box-shadow", GLOW)
      await expect(execute).toHaveCSS("cursor", "pointer")
      await focus(execute)
      await expect(execute).toHaveCSS(
        "box-shadow",
        scheme === "dark" ? BAND : LIGHT_BAND
      )
      await expect(execute).toHaveCSS(
        "outline-color",
        scheme === "dark" ? RING : LIGHT_RING
      )
      await expect(execute).toHaveCSS("cursor", "pointer")
    })
  }

  const expectLightRing = async (execute: Locator) => {
    await expect(execute).toHaveCSS("outline-style", "solid")
    await expect(execute).toHaveCSS("outline-width", "2px")
    await expect(execute).toHaveCSS("outline-color", LIGHT_RING)
    await expect(execute).toHaveCSS("outline-offset", "2px")
    await expect(execute).toHaveCSS("box-shadow", LIGHT_BAND)
    await expect(execute).toHaveCSS("position", "relative")
    await expect(execute).toHaveCSS("z-index", "1")
  }

  test("in light mode Execute shows a dark ring and a white gap on every method", async ({
    page,
  }) => {
    await open(page, "light")
    const ops = page.locator(".opblock")
    await expect(ops).toHaveCount(methods.length + 2)
    for (let i = 0; i < methods.length + 2; i++) {
      await tryOut(ops.nth(i))
      const execute = ops.nth(i).locator(".btn.execute")
      await focus(execute)
      await expectLightRing(execute)
      await expect(execute).toHaveAccessibleName("Execute")
      await expectOutline(page, execute, { bandCoverage: 0.9 })
    }

    const inGroup = await executed(page)
    await expectLightRing(inGroup)
    for (const c of await pixelAt(page, inGroup))
      expect(c).toBeGreaterThanOrEqual(240)
    await expectOutline(page, inGroup, { bandCoverage: 0.9 })
    await inGroup.evaluate((e: HTMLElement) => e.blur())
    for (const c of await pixelAt(page, inGroup))
      expect(c).toBeLessThanOrEqual(150)
  })

  test("switching the theme while Execute is focused swaps the ring", async ({
    page,
  }) => {
    await open(page, "dark")
    await tryOut(get(page))
    const execute = get(page).locator(".btn.execute")
    await focus(execute)
    await expect(execute).toHaveCSS("outline-color", RING)
    await expect(execute).toHaveCSS("box-shadow", BAND)
    const first = (await execute.boundingBox())!
    // theme changes swap colours only: same ring shape, same box
    const sameShape = async () => {
      await expect(execute).toBeFocused()
      await expect(execute).toHaveCSS("outline-width", "2px")
      await expect(execute).toHaveCSS("outline-offset", "2px")
      const box = (await execute.boundingBox())!
      expect([box.width, box.height]).toEqual([first.width, first.height])
    }
    const setDarkMode = (dark: boolean) =>
      page.evaluate(
        (d) =>
          (
            window as unknown as {
              ui: { themeActions: { setDarkMode: (dark: boolean) => void } }
            }
          ).ui.themeActions.setDarkMode(d),
        dark
      )
    await setDarkMode(false)
    await expect(page.locator("#swagger-ui.dark-mode")).toHaveCount(0)
    await expect(execute).toBeFocused()
    await expect(execute).not.toHaveCSS("outline-style", "none")
    await expect(execute).not.toHaveCSS("outline-color", RING)
    await expect(execute).not.toHaveCSS("box-shadow", BAND)
    await expect(execute).toHaveCSS("outline-color", LIGHT_RING)
    await expect(execute).toHaveCSS("box-shadow", LIGHT_BAND)
    await sameShape()
    await setDarkMode(true)
    await expect(page.locator("#swagger-ui.dark-mode")).toHaveCount(1)
    await expect(execute).toHaveCSS("outline-color", RING)
    await expect(execute).toHaveCSS("box-shadow", BAND)
    await sameShape()
  })

  for (const scheme of ["dark", "light"] as const) {
    test(`${scheme}: forced colours: Execute still shows a ring`, async ({
      page,
    }) => {
      await open(page, scheme)
      await tryOut(get(page))
      await page.emulateMedia({ forcedColors: "active" })
      const execute = get(page).locator(".btn.execute")
      await focus(execute)
      await expect(execute).toHaveCSS("outline-style", "solid")
      await expect(execute).toHaveCSS("outline-width", "2px")
      await expectOutline(page, execute, {
        minContrast: 1,
        bandCoverage: 0.9,
      })
    })

    test(`${scheme}: printing leaves an unfocused Execute as it was`, async ({
      page,
    }) => {
      await open(page, scheme)
      await tryOut(get(page))
      await page.emulateMedia({ media: "print" })
      const execute = get(page).locator(".btn.execute")
      await expect(execute).not.toBeFocused()
      await expect(execute).toHaveCSS("outline-style", "none")
      await expect(execute).toHaveCSS("box-shadow", BASE_SHADOW)
    })

    test(`${scheme}: 375px wide: the ring is not clipped and nothing scrolls`, async ({
      page,
    }) => {
      await open(page, scheme, 375)
      await tryOut(get(page))
      const scrollWidth = () =>
        page.evaluate(() => document.documentElement.scrollWidth)
      for (const group of [false, true]) {
        const execute = group
          ? await executed(page)
          : get(page).locator(".btn.execute")
        await execute.evaluate((e: HTMLElement) => e.blur())
        const blurred = await scrollWidth()
        await focus(execute)
        expect(await scrollWidth()).toBe(blurred)
        await expectOutline(page, execute, {
          bandCoverage: group && scheme === "dark" ? GROUP_COVERAGE : 0.9,
        })
      }
    })
  }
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

    // Geometry and computed style, not pixels: a screenshot of the button
    // differs on focus by 8 to 12 pixels on macOS and by 457 on the Linux CI
    // runner (not reproduced in Linux containers), so no tolerance held.
    test(`${scheme}: focusing the URL box leaves the Explore button as it was`, async ({
      page,
    }) => {
      const el = await openUrlBox(page, scheme)
      const button = page.locator(".download-url-button")
      const look = () =>
        button.evaluate((e) => {
          const s = getComputedStyle(e)
          const { x, y, width, height } = e.getBoundingClientRect()
          return {
            box: [x, y, width, height],
            outline: [s.outlineStyle, s.outlineWidth, s.outlineOffset],
            boxShadow: s.boxShadow,
            background: s.background,
            border: s.border,
          }
        })
      // where the URL box's ring is drawn, as its distance past the box's
      // right edge (it is none, so 0, until the box is focused)
      const ringPastRightEdge = () =>
        el.evaluate((e) => {
          const s = getComputedStyle(e)
          return s.outlineStyle === "none"
            ? 0
            : parseFloat(s.outlineOffset) + parseFloat(s.outlineWidth)
        })

      const blurred = await look()
      await focusByKeyboard(el)
      await expect(el).toBeFocused()

      expect(await look()).toEqual(blurred)
      const [x] = blurred.box
      const input = (await el.boundingBox())!
      expect(
        input.x + input.width + (await ringPastRightEdge())
      ).toBeLessThanOrEqual(x)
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
