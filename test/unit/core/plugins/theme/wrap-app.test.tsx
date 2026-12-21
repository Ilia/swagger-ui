/**
 * @prettier
 */
import React from "react"
import { mount } from "enzyme"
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

  it("renders the original App and a hidden empty span after it", () => {
    mountApp(createProps())

    expect(mountNode.firstElementChild?.className).toBe("swagger-ui")
    const span = mountNode.lastElementChild as HTMLElement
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
    it("writes no class and leaves the host's own `dark-mode` alone", () => {
      document.body.classList.add("dark-mode")
      setOsDark(true)
      const props = createProps({ theme: { defaultMode: "light" } })
      mountApp(props, Plain, document.body)

      expect(props.themeSelectors.isDarkMode()).toBe(false)
      expect(isDark(document.body)).toBe(true)

      wrapper!.unmount()
      expect(isDark(document.body)).toBe(true)
    })

    it("writes no class for `dark` either", () => {
      mountApp(
        createProps({ theme: { defaultMode: "dark" } }),
        Plain,
        document.body
      )

      expect(isDark(document.body)).toBe(false)
      expect(isDark(document.documentElement)).toBe(false)
    })
  })
})
