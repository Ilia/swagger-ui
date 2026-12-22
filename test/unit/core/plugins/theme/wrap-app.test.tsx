/**
 * @prettier
 */
import React from "react"
import { mount } from "enzyme"
import { createRoot } from "react-dom/client"
import { act } from "react-dom/test-utils"
import { Map } from "immutable"

import wrapApp from "core/plugins/theme/wrap-components/app"
import { themeState, SET_DARK_MODE } from "core/plugins/theme/theme-state"

const realMatchMedia = window.matchMedia

const setOsDark = (matches: boolean) => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: jest.fn().mockImplementation((query) => ({
      matches,
      media: query,
    })),
  })
}

// A tiny store behind the real action creator, reducer and selector. It does
// not re-render, so tests call `wrapper.setProps({})` after a later change.
const createProps = (config: Record<string, unknown> = {}) => {
  let state = Map<string, unknown>()
  const setDarkMode = jest.fn((value) => {
    state = themeState.reducers[SET_DARK_MODE](
      state,
      themeState.actions.setDarkMode(value)
    )
  })
  return {
    getConfigs: () => config,
    themeSelectors: {
      isDarkMode: () => themeState.selectors.isDarkMode(state),
    },
    themeActions: { setDarkMode },
  }
}

const Plain = () => <div className="swagger-ui" />

describe("theme plugin: App wrapper", () => {
  let mountNode: HTMLElement
  let wrapper: ReturnType<typeof mount> | undefined

  const mountApp = (
    props: ReturnType<typeof createProps>,
    Original: React.ComponentType<Record<string, unknown>> = Plain,
    attachTo: HTMLElement = mountNode
  ) => {
    const Wrapped = wrapApp(Original)
    wrapper = mount(<Wrapped {...props} />, { attachTo })
    return wrapper
  }
  const isDark = (el: Element = mountNode) => el.classList.contains("dark-mode")

  beforeEach(() => {
    mountNode = document.createElement("div")
    mountNode.id = "swagger-ui"
    document.body.appendChild(mountNode)
  })

  afterEach(() => {
    if (wrapper?.exists()) wrapper.unmount()
    wrapper = undefined
    mountNode.remove()
    for (const el of [document.documentElement, document.body]) {
      el.classList.remove("swagger-ui", "dark-mode")
    }
    window.matchMedia = realMatchMedia
  })

  it("renders the original App and a hidden empty span before it", () => {
    mountApp(createProps())

    expect(mountNode.lastElementChild?.className).toBe("swagger-ui")
    const span = mountNode.firstElementChild as HTMLElement
    expect(span.tagName).toBe("SPAN")
    expect(span.hidden).toBe(true)
    expect(span.textContent).toBe("")
    expect(span.hasAttribute("tabindex")).toBe(false)
    expect(span.hasAttribute("role")).toBe(false)
  })

  it("names itself after the wrapped component", () => {
    expect(wrapApp(Plain).displayName).toBe("ThemeApp(Plain)")
  })

  describe("resolves the configured mode on mount", () => {
    const cases: Array<[string, boolean, boolean]> = [
      ["dark", true, true],
      ["dark", false, true],
      ["light", true, false],
      ["light", false, false],
      ["system", true, true],
      ["system", false, false],
    ]
    for (const [mode, osDark, expected] of cases) {
      it(`${mode} with the OS ${osDark ? "dark" : "light"} is ${expected ? "dark" : "light"}`, () => {
        setOsDark(osDark)
        const props = createProps({ theme: { defaultMode: mode } })
        mountApp(props)

        // no setProps: resolved, dispatched and written in the same commit
        expect(isDark()).toBe(expected)
        expect(props.themeSelectors.isDarkMode()).toBe(expected)
        expect(props.themeActions.setDarkMode).toHaveBeenCalledWith(expected)
      })
    }
  })

  it("does nothing when no mode is set, even under a dark OS", () => {
    setOsDark(true)
    const props = createProps({ theme: {} })
    mountApp(props)

    expect(props.themeActions.setDarkMode).not.toHaveBeenCalled()
    expect(isDark()).toBe(false)
  })

  it("does nothing when there is no theme config at all", () => {
    setOsDark(true)
    const props = createProps()
    mountApp(props)

    expect(props.themeActions.setDarkMode).not.toHaveBeenCalled()
    expect(isDark()).toBe(false)
  })

  it("follows a later change of the state", () => {
    setOsDark(false)
    const props = createProps({ theme: { defaultMode: "dark" } })
    mountApp(props)
    expect(isDark()).toBe(true)

    props.themeActions.setDarkMode(false)
    wrapper!.setProps({})
    expect(isDark()).toBe(false)

    props.themeActions.setDarkMode(true)
    wrapper!.setProps({})
    expect(isDark()).toBe(true)
  })

  it("does not overwrite a mode a child set while mounting", () => {
    setOsDark(false)
    class Toggle extends React.Component<ReturnType<typeof createProps>> {
      componentDidMount() {
        this.props.themeActions.setDarkMode(true)
      }
      render() {
        return <div className="swagger-ui" />
      }
    }
    const props = createProps({ theme: { defaultMode: "light" } })
    mountApp(props, Toggle)

    expect(props.themeSelectors.isDarkMode()).toBe(true)
    expect(isDark()).toBe(true)
  })

  it("treats `window.matchMedia` missing as light for `system`", () => {
    window.matchMedia = undefined as unknown as typeof window.matchMedia
    const props = createProps({ theme: { defaultMode: "system" } })

    expect(() => mountApp(props)).not.toThrow()
    expect(props.themeSelectors.isDarkMode()).toBe(false)
    expect(isDark()).toBe(false)
  })

  it("puts the class only on the mount element when it has `swagger-ui`", () => {
    mountNode.classList.add("swagger-ui")
    mountApp(createProps({ theme: { defaultMode: "dark" } }))

    expect(isDark()).toBe(true)
    expect(isDark(document.body)).toBe(false)
    expect(isDark(document.documentElement)).toBe(false)
  })

  it("puts the class only on the mount element when `<body>` has `swagger-ui`", () => {
    document.body.classList.add("swagger-ui")
    mountApp(createProps({ theme: { defaultMode: "dark" } }))

    expect(isDark()).toBe(true)
    expect(isDark(document.body)).toBe(false)
    expect(isDark(document.documentElement)).toBe(false)
  })

  it("removes the class when unmounted", () => {
    mountApp(createProps({ theme: { defaultMode: "dark" } }))
    expect(isDark()).toBe(true)

    wrapper!.unmount()
    expect(isDark()).toBe(false)
  })

  describe("when the wrapper's parent is <body>", () => {
    it("leaves the host's own `dark-mode` on body alone for `light`", () => {
      document.body.classList.add("dark-mode")
      setOsDark(true)
      const props = createProps({ theme: { defaultMode: "light" } })
      mountApp(props, Plain, document.body)

      expect(props.themeSelectors.isDarkMode()).toBe(false)
      expect(isDark(document.body)).toBe(true)
      expect(isDark(document.body.querySelector(".swagger-ui")!)).toBe(false)

      wrapper!.unmount()
      expect(isDark(document.body)).toBe(true)
    })

    it("puts the class on Swagger UI's own element for `dark`, never on body or html", () => {
      document.body.classList.add("dark-mode")
      mountApp(
        createProps({ theme: { defaultMode: "dark" } }),
        Plain,
        document.body
      )
      const ui = document.body.querySelector(".swagger-ui")!

      expect(isDark(ui)).toBe(true)
      expect(isDark(document.documentElement)).toBe(false)

      wrapper!.unmount()
      expect(isDark(ui)).toBe(false)
      expect(isDark(document.body)).toBe(true)
      expect(isDark(document.documentElement)).toBe(false)
    })
  })

  describe("a class the host already put on the mount element", () => {
    it("is kept on unmount when the mode is unset", () => {
      mountNode.classList.add("dark-mode")
      mountApp(createProps({ theme: {} }))
      expect(isDark()).toBe(true)

      wrapper!.unmount()
      expect(isDark()).toBe(true)
    })

    it("is kept under StrictMode effect replay when the mode is unset", async () => {
      ;(
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = true
      mountNode.classList.add("dark-mode")
      const Wrapped = wrapApp(Plain)
      const root = createRoot(mountNode)
      await act(async () => {
        root.render(
          <React.StrictMode>
            <Wrapped {...createProps({ theme: {} })} />
          </React.StrictMode>
        )
      })
      expect(isDark()).toBe(true)

      await act(async () => root.unmount())
      expect(isDark()).toBe(true)
    })

    it("is not removed on unmount when the wrapper did not add it", () => {
      mountNode.classList.add("dark-mode")
      mountApp(createProps({ theme: { defaultMode: "dark" } }))
      wrapper!.unmount()

      expect(isDark()).toBe(true)
    })

    it("gets the class back under StrictMode when the wrapper added it", async () => {
      ;(
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = true
      const Wrapped = wrapApp(Plain)
      const root = createRoot(mountNode)
      await act(async () => {
        root.render(
          <React.StrictMode>
            <Wrapped {...createProps({ theme: { defaultMode: "dark" } })} />
          </React.StrictMode>
        )
      })
      expect(isDark()).toBe(true)

      await act(async () => root.unmount())
      expect(isDark()).toBe(false)
    })
  })

  describe("a class a child set while mounting (the standalone toggle)", () => {
    class Toggle extends React.Component<ReturnType<typeof createProps>> {
      componentDidMount() {
        this.props.themeActions.setDarkMode(true)
        document.getElementById("swagger-ui")!.classList.add("dark-mode")
      }
      render() {
        return <div className="swagger-ui" />
      }
    }

    it("is removed on unmount", () => {
      mountApp(createProps({ theme: {} }), Toggle)
      expect(isDark()).toBe(true)

      wrapper!.unmount()
      expect(isDark()).toBe(false)
    })
  })

  describe("replacing the App in the same host", () => {
    it("leaves the replacement dark", async () => {
      ;(
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = true
      const Wrapped = wrapApp(Plain)
      const props = createProps({ theme: { defaultMode: "dark" } })
      const root = createRoot(mountNode)
      await act(async () => {
        root.render(<Wrapped key="a" {...props} />)
      })
      expect(isDark()).toBe(true)

      await act(async () => {
        root.render(<Wrapped key="b" {...props} />)
      })
      expect(props.themeSelectors.isDarkMode()).toBe(true)
      expect(isDark()).toBe(true)

      await act(async () => root.unmount())
      expect(isDark()).toBe(false)
    })
  })

  describe("in another document (same-origin iframe)", () => {
    let iframe: HTMLIFrameElement

    beforeEach(() => {
      iframe = document.createElement("iframe")
      document.body.appendChild(iframe)
    })
    afterEach(() => {
      if (wrapper?.exists()) wrapper.unmount()
      wrapper = undefined
      iframe.remove()
    })

    for (const root of ["body", "documentElement"] as const) {
      it(`writes no class on the iframe's <${root === "body" ? "body" : "html"}>`, () => {
        const doc = iframe.contentDocument!
        const el = doc[root]
        el.classList.add("dark-mode")
        const props = createProps({ theme: { defaultMode: "light" } })
        mountApp(props, Plain, el)
        expect(isDark(el)).toBe(true)

        wrapper!.unmount()
        expect(isDark(el)).toBe(true)
      })

      it(`writes no class on the iframe's <${root === "body" ? "body" : "html"}> for dark`, () => {
        const el = iframe.contentDocument![root]
        mountApp(createProps({ theme: { defaultMode: "dark" } }), Plain, el)
        expect(isDark(el)).toBe(false)
      })
    }

    it("still writes on a mount element inside the iframe", () => {
      const doc = iframe.contentDocument!
      const node = doc.createElement("div")
      doc.body.appendChild(node)
      mountApp(createProps({ theme: { defaultMode: "dark" } }), Plain, node)

      expect(isDark(node)).toBe(true)
      expect(isDark(doc.body)).toBe(false)
    })
  })

  describe("without the theme bindings (an unconnected App)", () => {
    it("renders the original App from its own props", () => {
      const Wrapped = wrapApp(
        ({ getComponent }: { getComponent: (name: string) => string }) => (
          <div className="swagger-ui">{getComponent("Child")}</div>
        )
      )
      const props = { getComponent: () => "child", layoutSelectors: {} }

      expect(() => {
        wrapper = mount(<Wrapped {...props} />, { attachTo: mountNode })
      }).not.toThrow()
      expect(mountNode.textContent).toBe("child")
      expect(isDark()).toBe(false)
    })
  })
})
