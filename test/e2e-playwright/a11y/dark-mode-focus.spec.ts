/**
 * @prettier
 */
import { test, expect } from "../support/fixtures"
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

type Side = { pixels: number; contrast: number }

// Compares screenshots of the control with and without keyboard focus and
// reads, on each side outside the control, how many pixels changed and the
// best contrast between a changed pixel and what it replaced (the background
// the ring is drawn on). It stores no screenshots and names no colours, so it
// does not depend on the machine's fonts or on the method colour.
const outlineOnEachSide = async (page: Page, el: Locator) => {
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
  const off = await page.screenshot({ clip })
  await el.evaluate((e: HTMLElement) =>
    e.focus({ focusVisible: true, preventScroll: true } as FocusOptions)
  )
  const on = await page.screenshot({ clip })
  const sides = await page.evaluate(
    async ([offPng, onPng, w, h, pad]) => {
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
        top: { pixels: 0, contrast: 0 },
        bottom: { pixels: 0, contrast: 0 },
        left: { pixels: 0, contrast: 0 },
        right: { pixels: 0, contrast: 0 },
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
          const hit = [
            y < (pad as number) && "top",
            y >= (h as number) + (pad as number) && "bottom",
            x < (pad as number) && "left",
            x >= (w as number) + (pad as number) && "right",
          ] as const
          for (const side of hit) {
            if (!side) continue
            sides[side].pixels++
            sides[side].contrast = Math.max(sides[side].contrast, ratio)
          }
        }
      }
      return sides
    },
    [
      off.toString("base64"),
      on.toString("base64"),
      clip.width - 2 * PAD,
      clip.height - 2 * PAD,
      PAD,
    ]
  )
  return { sides, width: b.width, height: b.height }
}

// retried: the layout can still move for a moment after load
const expectOutline = (page: Page, el: Locator) =>
  expect(async () => {
    const { sides, width, height } = await outlineOnEachSide(page, el)
    // a 2px line along half of a side is enough to rule out clipping
    expect(sides.top.pixels).toBeGreaterThanOrEqual(width)
    expect(sides.bottom.pixels).toBeGreaterThanOrEqual(width)
    expect(sides.left.pixels).toBeGreaterThanOrEqual(height)
    expect(sides.right.pixels).toBeGreaterThanOrEqual(height)
    for (const side of Object.values(sides)) {
      expect(side.contrast).toBeGreaterThanOrEqual(3)
    }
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
