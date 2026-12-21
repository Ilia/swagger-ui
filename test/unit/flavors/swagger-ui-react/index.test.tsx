/**
 * @prettier
 */
import React from "react"
import { mount } from "enzyme"

jest.mock("core/presets/apis", () => {})
jest.mock(
  "#swagger-ui",
  () => {
    const defaults = jest.requireActual("core/config/defaults").default
    const system = {
      getComponent: () => () => null,
      specSelectors: { url: () => "", specStr: () => "" },
      specActions: {
        updateSpec: jest.fn(),
        updateUrl: jest.fn(),
        download: jest.fn(),
      },
    }
    const constructor = Object.assign(
      jest.fn(() => system),
      {
        config: { defaults },
        presets: { apis: () => [] },
        plugins: {},
        System: class {},
      }
    )
    return { __esModule: true, default: constructor }
  },
  { virtual: true }
)

// eslint-disable-next-line import/first
import SwaggerUIConstructor from "#swagger-ui"
// eslint-disable-next-line import/first
import SwaggerUI from "../../../../flavors/swagger-ui-react/index"

describe("swagger-ui-react: theme prop", () => {
  beforeEach(() => {
    ;(SwaggerUIConstructor as unknown as jest.Mock).mockClear()
  })

  it("passes the theme to the core constructor", () => {
    mount(<SwaggerUI theme={{ defaultMode: "dark" }} />)

    const options = (SwaggerUIConstructor as unknown as jest.Mock).mock
      .calls[0][0]
    expect(options.theme).toStrictEqual({ defaultMode: "dark" })
  })

  it("passes the empty default theme without the prop", () => {
    mount(<SwaggerUI />)

    const options = (SwaggerUIConstructor as unknown as jest.Mock).mock
      .calls[0][0]
    expect(options.theme).toStrictEqual({})
  })
})
