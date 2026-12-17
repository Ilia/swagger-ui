/**
 * @prettier
 */
import merge from "core/config/merge"
import defaultOptions from "core/config/defaults"

jest.mock("core/presets/apis", () => {})

describe("config merge: theme.defaultMode", () => {
  it("defaults to `system`", () => {
    expect(merge({}, defaultOptions, {}).theme).toStrictEqual({
      defaultMode: "system",
    })
  })

  it("takes a nested option (JavaScript or query string)", () => {
    const config = merge({}, defaultOptions, { theme: { defaultMode: "dark" } })

    expect(config.theme.defaultMode).toBe("dark")
  })

  it("takes the flat `theme.defaultMode` key (Docker)", () => {
    const config = merge({}, defaultOptions, { "theme.defaultMode": "light" })

    expect(config.theme).toStrictEqual({ defaultMode: "light" })
    expect(config).not.toHaveProperty(["theme.defaultMode"])
  })

  it("falls back to `system` for an unknown value", () => {
    const config = merge({}, defaultOptions, { "theme.defaultMode": "blue" })

    expect(config.theme.defaultMode).toBe("system")
  })

  it("lets a later source win", () => {
    const config = merge(
      {},
      defaultOptions,
      { theme: { defaultMode: "light" } },
      { "theme.defaultMode": "dark" }
    )

    expect(config.theme.defaultMode).toBe("dark")
  })
})
