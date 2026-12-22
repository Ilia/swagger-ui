/**
 * @prettier
 */
import React from "react"
import { mount } from "enzyme"
import { act } from "react-dom/test-utils"
import { Map } from "immutable"
import DarkModeToggle from "standalone/plugins/top-bar/components/DarkModeToggle"
import { themeState, SET_DARK_MODE } from "core/plugins/theme/theme-state"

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
    const layout = document.createElement("section")
    layout.className = "swagger-ui swagger-container"
    mountNode.appendChild(layout)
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
    document.body.classList.remove("swagger-ui", "dark-mode")
    jest.restoreAllMocks()
    localStorage.clear()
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

  describe("where the class goes", () => {
    it("keeps the class on the mount element when the mount element has `.swagger-ui`", () => {
      mountNode.classList.add("swagger-ui")
      setOsDark(false)
      mountToggle(createProps())

      wrapper.find(".dark-mode-toggle button").simulate("click")
      wrapper.setProps({})

      expect(mountNode.classList.contains("dark-mode")).toBe(true)
      expect(document.body.classList.contains("dark-mode")).toBe(false)
    })

    it("never reaches <html> when <body> has `.swagger-ui`", () => {
      document.body.classList.add("swagger-ui")
      setOsDark(true)
      mountToggle(createProps())

      const expectMode = (dark) => {
        expect(document.documentElement.classList.contains("dark-mode")).toBe(
          false
        )
        expect(document.body.classList.contains("dark-mode")).toBe(false)
        expect(mountNode.classList.contains("dark-mode")).toBe(dark)
      }

      expectMode(true)
      wrapper.find(".dark-mode-toggle button").simulate("click")
      wrapper.setProps({})
      expectMode(false)
      wrapper.find(".dark-mode-toggle button").simulate("click")
      wrapper.setProps({})
      expectMode(true)
    })

    describe("when Swagger UI is mounted in <body>", () => {
      let layout

      afterEach(() => {
        layout?.remove()
        layout = undefined
      })

      for (const [name, makeProps, bare] of [
        ["with the theme props", () => createProps(), false],
        ["without the theme props", () => ({}), true],
      ]) {
        it(`puts the class on Swagger UI's own element, never on <body> or <html> ${name}`, () => {
          setOsDark(true)
          layout = document.createElement("section")
          layout.className = "swagger-ui swagger-container"
          document.body.appendChild(layout)
          const expectClasses = (dark) => {
            expect(layout.classList.contains("dark-mode")).toBe(dark)
            expect(document.body.classList.contains("dark-mode")).toBe(false)
            expect(
              document.documentElement.classList.contains("dark-mode")
            ).toBe(false)
          }

          wrapper = mount(<DarkModeToggle {...makeProps()} />, {
            attachTo: layout,
          })
          wrapper.setProps({})
          expectClasses(true)
          wrapper.find(".dark-mode-toggle button").simulate("click")
          wrapper.setProps({})
          expectClasses(false)
          wrapper.find(".dark-mode-toggle button").simulate("click")
          wrapper.setProps({})
          expectClasses(true)

          expect(() => wrapper.unmount()).not.toThrow()
          wrapper = undefined
          // A bare toggle gives the element back as it found it.
          if (bare) expect(layout.classList.contains("dark-mode")).toBe(false)
          expect(document.body.classList.contains("dark-mode")).toBe(false)
          expect(document.documentElement.classList.contains("dark-mode")).toBe(
            false
          )
        })
      }

      it("writes nothing anywhere when <body> itself is the .swagger-ui", () => {
        setOsDark(true)
        document.body.classList.add("swagger-ui")
        layout = document.createElement("div")
        document.body.appendChild(layout)
        const expectNoClass = () =>
          expect(document.querySelectorAll(".dark-mode").length).toBe(0)

        wrapper = mount(<DarkModeToggle />, { attachTo: layout })
        wrapper.setProps({})
        expectNoClass()
        wrapper.find(".dark-mode-toggle button").simulate("click")
        wrapper.setProps({})
        wrapper.find(".dark-mode-toggle button").simulate("click")
        wrapper.setProps({})
        expectNoClass()
      })
    })
  })

  describe("with a saved choice", () => {
    const click = () => {
      wrapper.find(".dark-mode-toggle button").simulate("click")
      wrapper.setProps({})
    }

    it("saved light wins over the setting and a dark OS", () => {
      setOsDark(true)
      localStorage.setItem("swagger-ui-theme", "light")
      mountToggle(createProps({ theme: { defaultMode: "dark" } }))

      expect(mountNode.classList.contains("dark-mode")).toBe(false)
      wrapper.setProps({})
      const button = wrapper.find(".dark-mode-toggle button")
      expect(button.prop("aria-pressed")).toBe(false)
      expect(button.prop("aria-label")).toBe("Switch to dark mode")
      expect(button.prop("title")).toBe("Switch to dark mode")
    })

    it("saved dark wins over the setting and a light OS", () => {
      setOsDark(false)
      localStorage.setItem("swagger-ui-theme", "dark")
      mountToggle(createProps({ theme: { defaultMode: "light" } }))

      expect(mountNode.classList.contains("dark-mode")).toBe(true)
      wrapper.setProps({})
      const button = wrapper.find(".dark-mode-toggle button")
      expect(button.prop("aria-pressed")).toBe(true)
      expect(button.prop("aria-label")).toBe("Switch to light mode")
    })

    it("ignores an invalid saved value and leaves it alone", () => {
      setOsDark(true)
      localStorage.setItem("swagger-ui-theme", "Dark")
      mountToggle(createProps({ theme: { defaultMode: "light" } }))

      expect(mountNode.classList.contains("dark-mode")).toBe(false)
      expect(localStorage.getItem("swagger-ui-theme")).toBe("Dark")
    })

    it("does not replace a mode already in the state", () => {
      setOsDark(false)
      localStorage.setItem("swagger-ui-theme", "light")
      const props = createProps()
      props.themeActions.setDarkMode(true)
      mountToggle(props)

      expect(mountNode.classList.contains("dark-mode")).toBe(true)
    })

    it("stores nothing on mount", () => {
      setOsDark(true)
      mountToggle(createProps({ theme: { defaultMode: "dark" } }))

      expect(localStorage.getItem("swagger-ui-theme")).toBeNull()
    })

    it("writes on every click", () => {
      setOsDark(false)
      mountToggle(createProps())

      click()
      expect(localStorage.getItem("swagger-ui-theme")).toBe("dark")
      click()
      expect(localStorage.getItem("swagger-ui-theme")).toBe("light")
    })

    it("still works when storage throws", () => {
      setOsDark(true)
      const proto = Object.getPrototypeOf(window.localStorage)
      jest.spyOn(proto, "getItem").mockImplementation(() => {
        throw new DOMException("blocked", "SecurityError")
      })
      jest.spyOn(proto, "setItem").mockImplementation(() => {
        throw new DOMException("full", "QuotaExceededError")
      })
      mountToggle(createProps())

      expect(mountNode.classList.contains("dark-mode")).toBe(true)
      click()
      expect(mountNode.classList.contains("dark-mode")).toBe(false)
      click()
      expect(mountNode.classList.contains("dark-mode")).toBe(true)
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

  describe("rendered without the theme props (custom top bar)", () => {
    const pressed = () =>
      wrapper.find(".dark-mode-toggle button").prop("aria-pressed")
    const label = () =>
      wrapper.find(".dark-mode-toggle button").prop("aria-label")
    const htmlIsDark = () =>
      document.documentElement.classList.contains("dark-mode")

    it("does not throw and starts dark when the OS is dark", () => {
      setOsDark(true)

      expect(() => mountToggle({})).not.toThrow()
      wrapper.update()

      expect(mountNode.classList.contains("dark-mode")).toBe(true)
      expect(htmlIsDark()).toBe(false)
      expect(pressed()).toBe(true)
      expect(label()).toBe("Switch to light mode")
    })

    it("starts from a saved choice, then saves clicks", () => {
      setOsDark(true)
      localStorage.setItem("swagger-ui-theme", "light")
      mountToggle({})
      wrapper.update()

      expect(mountNode.classList.contains("dark-mode")).toBe(false)
      expect(pressed()).toBe(false)

      wrapper.find(".dark-mode-toggle button").simulate("click")
      expect(localStorage.getItem("swagger-ui-theme")).toBe("dark")
    })

    it("starts light when the OS is light and flips on each click", () => {
      setOsDark(false)
      mountToggle({})

      expect(mountNode.classList.contains("dark-mode")).toBe(false)
      expect(pressed()).toBe(false)
      expect(label()).toBe("Switch to dark mode")

      wrapper.find(".dark-mode-toggle button").simulate("click")
      wrapper.update()
      expect(mountNode.classList.contains("dark-mode")).toBe(true)
      expect(pressed()).toBe(true)
      expect(label()).toBe("Switch to light mode")
      expect(htmlIsDark()).toBe(false)

      wrapper.find(".dark-mode-toggle button").simulate("click")
      wrapper.update()
      expect(mountNode.classList.contains("dark-mode")).toBe(false)
      expect(pressed()).toBe(false)
      expect(label()).toBe("Switch to dark mode")
      expect(htmlIsDark()).toBe(false)
    })

    it("leaves no class on the mount element after unmount", () => {
      setOsDark(true)
      mountToggle({})
      expect(mountNode.classList.contains("dark-mode")).toBe(true)

      wrapper.unmount()
      wrapper = undefined

      expect(mountNode.classList.contains("dark-mode")).toBe(false)
    })

    it("gives the host's own class back after unmount", () => {
      setOsDark(false)
      mountNode.classList.add("dark-mode")
      mountToggle({})
      expect(mountNode.classList.contains("dark-mode")).toBe(false)

      wrapper.unmount()
      wrapper = undefined

      expect(mountNode.classList.contains("dark-mode")).toBe(true)
    })

    it("removes its OS listener when the mount element is gone, without dispatching", () => {
      let handler
      const removeEventListener = jest.fn()
      Object.defineProperty(window, "matchMedia", {
        writable: true,
        value: jest.fn().mockImplementation((query) => ({
          matches: false,
          media: query,
          addEventListener: (_, h) => {
            handler = h
          },
          removeEventListener,
        })),
      })
      mountToggle({})
      wrapper.update()
      expect(handler).toBeDefined()

      mountNode.remove()
      act(() => handler({ matches: true }))

      expect(removeEventListener).toHaveBeenCalledWith("change", handler)
      expect(mountNode.classList.contains("dark-mode")).toBe(false)
    })
  })

  describe("the button shows the real mode", () => {
    let nodeB
    let wrapperB

    const shows = (w, mount, dark) => {
      const button = w.find(".dark-mode-toggle button")
      const text = dark ? "Switch to light mode" : "Switch to dark mode"
      expect(mount.classList.contains("dark-mode")).toBe(dark)
      expect(button.prop("aria-pressed")).toBe(dark)
      expect(button.prop("aria-label")).toBe(text)
      expect(button.prop("title")).toBe(text)
    }

    // A second instance: its own mount element and, with `createProps`, its own store.
    const mountSecond = (props) => {
      nodeB = document.createElement("div")
      const layout = document.createElement("section")
      layout.className = "swagger-ui swagger-container"
      nodeB.appendChild(layout)
      document.body.appendChild(nodeB)
      wrapperB = mount(<DarkModeToggle {...props} />, { attachTo: layout })
      wrapperB.setProps({})
      return wrapperB
    }

    afterEach(() => {
      wrapperB?.unmount()
      wrapperB = undefined
      nodeB?.remove()
      nodeB = undefined
    })

    it("starts dark from the config while the OS is light", () => {
      setOsDark(false)
      mountToggle(createProps({ theme: { defaultMode: "dark" } }))
      wrapper.setProps({})

      shows(wrapper, mountNode, true)
    })

    it("follows a change made through the system action", () => {
      setOsDark(false)
      const props = createProps({ theme: { defaultMode: "light" } })
      mountToggle(props)
      wrapper.setProps({})
      shows(wrapper, mountNode, false)

      props.themeActions.setDarkMode(true)
      wrapper.setProps({})
      shows(wrapper, mountNode, true)

      props.themeActions.setDarkMode(false)
      wrapper.setProps({})
      shows(wrapper, mountNode, false)

      wrapper.find(".dark-mode-toggle button").simulate("click")
      wrapper.setProps({})
      shows(wrapper, mountNode, true)
    })

    it("keeps two instances apart", () => {
      setOsDark(false)
      const propsA = createProps({ theme: { defaultMode: "dark" } })
      const propsB = createProps({ theme: { defaultMode: "light" } })
      mountToggle(propsA)
      wrapper.setProps({})
      mountSecond(propsB)
      shows(wrapper, mountNode, true)
      shows(wrapperB, nodeB, false)

      wrapperB.find(".dark-mode-toggle button").simulate("click")
      wrapper.setProps({})
      wrapperB.setProps({})
      shows(wrapper, mountNode, true)
      shows(wrapperB, nodeB, true)

      propsA.themeActions.setDarkMode(false)
      wrapper.setProps({})
      wrapperB.setProps({})
      shows(wrapper, mountNode, false)
      shows(wrapperB, nodeB, true)
    })
  })
})
