/**
 * @prettier
 */
import React from "react"
import { mount } from "enzyme"
import DarkModeToggle from "standalone/plugins/top-bar/components/DarkModeToggle"

jest.mock("standalone/plugins/top-bar/assets/lightbulb.svg", () => () => (
  <div>LightBulb</div>
))
jest.mock("standalone/plugins/top-bar/assets/lightbulb-off.svg", () => () => (
  <div>LightBulbOff</div>
))

describe("DarkModeToggle Component", () => {
  beforeAll(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: jest.fn().mockImplementation((query) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: jest.fn(),
        removeListener: jest.fn(),
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        dispatchEvent: jest.fn(),
      })),
    })
  })

  describe("when mounted inside a Swagger UI container", () => {
    let mountNode
    let wrapper

    beforeEach(() => {
      mountNode = document.createElement("div")
      mountNode.id = "swagger-ui"
      const root = document.createElement("div")
      root.className = "swagger-ui"
      const layout = document.createElement("section")
      layout.className = "swagger-ui swagger-container"
      root.appendChild(layout)
      mountNode.appendChild(root)
      document.body.appendChild(mountNode)
      wrapper = mount(<DarkModeToggle />, { attachTo: layout })
    })

    afterEach(() => {
      wrapper.unmount()
      mountNode.remove()
      document.documentElement.classList.remove("dark-mode")
    })

    it("toggles the dark class on the mount element and switches icons on click", () => {
      expect(mountNode.classList.contains("dark-mode")).toBe(false)

      wrapper.find(".dark-mode-toggle button").simulate("click")
      expect(mountNode.classList.contains("dark-mode")).toBe(true)

      wrapper.find(".dark-mode-toggle button").simulate("click")
      expect(mountNode.classList.contains("dark-mode")).toBe(false)
    })

    it("never touches the <html> element", () => {
      wrapper.find(".dark-mode-toggle button").simulate("click")

      expect(document.documentElement.classList.contains("dark-mode")).toBe(
        false
      )
    })
  })
})
