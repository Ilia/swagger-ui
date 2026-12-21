/**
 * @prettier
 */
import React from "react"
import { mount } from "enzyme"
import { Map } from "immutable"
import DarkModeToggle from "standalone/plugins/top-bar/components/DarkModeToggle"
import {
  themeState,
  SET_DARK_MODE,
} from "standalone/plugins/top-bar/theme-state"

jest.mock("standalone/plugins/top-bar/assets/lightbulb.svg", () => () => (
  <div>LightBulb</div>
))
jest.mock("standalone/plugins/top-bar/assets/lightbulb-off.svg", () => () => (
  <div>LightBulbOff</div>
))

const setOsDark = (matches) => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: jest.fn().mockImplementation((query) => ({
      matches,
      media: query,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    })),
  })
}

// A tiny store behind the real action creator, reducer and selector.
const createProps = (config = {}) => {
  let state = Map()
  const props = {
    getConfigs: () => config,
    themeSelectors: {
      isDarkMode: () => themeState.selectors.isDarkMode(state),
    },
    themeActions: {
      setDarkMode: (value) => {
        state = themeState.reducers[SET_DARK_MODE](
          state,
          themeState.actions.setDarkMode(value)
        )
      },
    },
  }
  return props
}

describe("DarkModeToggle Component", () => {
  let mountNode
  let wrapper

  const mountToggle = (props) => {
    const root = document.createElement("div")
    root.className = "swagger-ui"
    const layout = document.createElement("section")
    layout.className = "swagger-ui swagger-container"
    root.appendChild(layout)
    mountNode.appendChild(root)
    wrapper = mount(<DarkModeToggle {...props} />, { attachTo: layout })
    return wrapper
  }

  beforeEach(() => {
    mountNode = document.createElement("div")
    mountNode.id = "swagger-ui"
    document.body.appendChild(mountNode)
  })

  afterEach(() => {
    wrapper?.unmount()
    mountNode.remove()
    document.documentElement.classList.remove("dark-mode")
  })

  describe("with the default mode `system`", () => {
    it("is light when the OS is light", () => {
      setOsDark(false)
      mountToggle(createProps())

      expect(mountNode.classList.contains("dark-mode")).toBe(false)
    })

    it("is dark when the OS is dark", () => {
      setOsDark(true)
      mountToggle(createProps({ theme: { defaultMode: "system" } }))

      expect(mountNode.classList.contains("dark-mode")).toBe(true)
    })

    it("toggles the class on the mount element and switches icons on click", () => {
      setOsDark(false)
      const props = createProps()
      mountToggle(props)

      wrapper.find(".dark-mode-toggle button").simulate("click")
      wrapper.setProps({})
      expect(mountNode.classList.contains("dark-mode")).toBe(true)
      expect(wrapper.text()).toContain("LightBulb")
      expect(
        wrapper.find(".dark-mode-toggle button").prop("aria-pressed")
      ).toBe(true)

      wrapper.find(".dark-mode-toggle button").simulate("click")
      wrapper.setProps({})
      expect(mountNode.classList.contains("dark-mode")).toBe(false)
    })

    it("never touches the <html> element", () => {
      setOsDark(true)
      mountToggle(createProps())
      wrapper.find(".dark-mode-toggle button").simulate("click")

      expect(document.documentElement.classList.contains("dark-mode")).toBe(
        false
      )
    })
  })

  describe("with an explicit default mode", () => {
    it("stays light with `light` while the OS is dark", () => {
      setOsDark(true)
      mountToggle(createProps({ theme: { defaultMode: "light" } }))

      expect(mountNode.classList.contains("dark-mode")).toBe(false)
    })

    it("stays dark with `dark` while the OS is light", () => {
      setOsDark(false)
      mountToggle(createProps({ theme: { defaultMode: "dark" } }))

      expect(mountNode.classList.contains("dark-mode")).toBe(true)
    })

    it("does not overwrite a mode that is already in the state", () => {
      setOsDark(false)
      const props = createProps({ theme: { defaultMode: "light" } })
      props.themeActions.setDarkMode(true)
      mountToggle(props)

      expect(mountNode.classList.contains("dark-mode")).toBe(true)
    })
  })
})
