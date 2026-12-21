/**
 * @prettier
 */
import React from "react"
import { createRoot, Root } from "react-dom/client"
import { act } from "react-dom/test-utils"

import System from "core/system"
import ViewPlugin from "core/plugins/view"
import ThemePlugin from "core/plugins/theme"

type ThemeProps = {
  themeActions: { setDarkMode: (isDarkMode: boolean) => void }
}

const setOsDark = (matches: boolean) => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: jest.fn().mockImplementation((query) => ({ matches, media: query })),
  })
}

// Throws a pending promise while `pending` is set, as a lazy component does.
let pending: Promise<void> | undefined
const Suspender = () => {
  if (pending) throw pending
  return null
}

// A child that sets the theme state while mounting, as the standalone toggle does.
class DispatchingApp extends React.Component<ThemeProps> {
  componentDidMount() {
    this.props.themeActions.setDarkMode(true)
  }
  render() {
    return <div className="swagger-ui" />
  }
}

describe("theme plugin: ownership of the class on the mount element", () => {
  let host: HTMLElement
  let root: Root | undefined
  const realMatchMedia = window.matchMedia

  const getSystem = (
    theme: { defaultMode?: string },
    App: React.ComponentType = () => <div className="swagger-ui" />
  ) => {
    const system = new System({
      plugins: [ViewPlugin, ThemePlugin, () => ({ components: { App } })],
    })
    system.setConfigs({ theme })
    return system
  }
  const getApp = (...args: Parameters<typeof getSystem>) =>
    getSystem(...args)
      .getSystem()
      .getComponent("App", "root")
  const isDark = () => host.classList.contains("dark-mode")

  beforeAll(() => {
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true
  })

  beforeEach(() => {
    host = document.createElement("div")
    host.id = "host"
    document.body.appendChild(host)
    pending = undefined
  })

  afterEach(async () => {
    if (root) await act(async () => root!.unmount())
    root = undefined
    host.remove()
    window.matchMedia = realMatchMedia
  })

  const unmount = async () => {
    await act(async () => root!.unmount())
    root = undefined
  }

  describe("the reviewer's Suspense probe: hide and reveal under StrictMode", () => {
    for (const [mode, osDark] of [
      ["dark", false],
      ["system", true],
    ] as const) {
      it(`${mode} (OS ${osDark ? "dark" : "light"}) is dark after the reveal, and gone after unmount`, async () => {
        setOsDark(osDark)
        const App = getApp({ defaultMode: mode })
        root = createRoot(host)
        const tree = () => (
          <React.StrictMode>
            <React.Suspense fallback={<b />}>
              <App />
              <Suspender />
            </React.Suspense>
          </React.StrictMode>
        )
        await act(async () => root!.render(tree()))
        expect(isDark()).toBe(true)

        let resolve!: () => void
        pending = new Promise<void>((r) => (resolve = r))
        await act(async () => root!.render(tree()))
        expect(host.querySelector(".swagger-ui")).not.toBeNull()
        expect(host.querySelector("b")).not.toBeNull()
        expect(isDark()).toBe(false)

        pending = undefined
        await act(async () => {
          resolve()
          await Promise.resolve()
        })
        expect(host.querySelector("b")).toBeNull()
        expect(isDark()).toBe(true)

        await unmount()
        expect(isDark()).toBe(false)
      })
    }
  })

  it("gives a host's class back after a child dispatched dark, theme unset", async () => {
    host.classList.add("dark-mode")
    const App = getApp({}, DispatchingApp as React.ComponentType)
    root = createRoot(host)
    await act(async () =>
      root!.render(
        <React.StrictMode>
          <App />
        </React.StrictMode>
      )
    )
    expect(isDark()).toBe(true)

    await unmount()
    expect(isDark()).toBe(true)
  })

  it("turns a host's class off while light and gives it back on unmount", async () => {
    host.classList.add("dark-mode")
    const App = getApp({ defaultMode: "light" })
    root = createRoot(host)
    await act(async () => root!.render(<App />))
    expect(isDark()).toBe(false)

    await unmount()
    expect(isDark()).toBe(true)
  })

  it("shows a theme state changed while hidden", async () => {
    setOsDark(false)
    const system = getSystem({ defaultMode: "dark" })
    const App = system.getSystem().getComponent("App", "root")
    root = createRoot(host)
    const tree = () => (
      <React.StrictMode>
        <React.Suspense fallback={<b />}>
          <App />
          <Suspender />
        </React.Suspense>
      </React.StrictMode>
    )
    await act(async () => root!.render(tree()))
    expect(isDark()).toBe(true)

    let resolve!: () => void
    pending = new Promise<void>((r) => (resolve = r))
    await act(async () => root!.render(tree()))
    expect(host.querySelector("b")).not.toBeNull()
    await act(async () => system.getSystem().themeActions.setDarkMode(false))

    pending = undefined
    await act(async () => {
      resolve()
      await Promise.resolve()
    })
    expect(host.querySelector("b")).toBeNull()
    expect(isDark()).toBe(false)

    await unmount()
    expect(isDark()).toBe(false)
  })
})
