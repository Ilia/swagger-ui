/**
 * @prettier
 */
import SwaggerUI from "core/index"
import ThemePlugin from "core/plugins/theme"

// swagger-client/es is native ESM, which Jest does not transform
jest.mock("core/plugins/swagger-client", () => () => ({}))
jest.mock("swagger-client/es/helpers", () =>
  jest.requireActual("swagger-client/lib/helpers")
)

describe("theme plugin: public API", () => {
  it("is exported as SwaggerUI.plugins.Theme", () => {
    expect(SwaggerUI.plugins.Theme).toBe(ThemePlugin)
  })

  it("leaves the default theme option empty", () => {
    expect(SwaggerUI.config.defaults.theme).toStrictEqual({})
  })
})
