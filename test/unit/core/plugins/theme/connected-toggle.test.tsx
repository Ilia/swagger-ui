/**
 * @prettier
 */
import React from "react"
import { createRoot, Root } from "react-dom/client"
import { act } from "react-dom/test-utils"

import System from "core/system"
import ViewPlugin from "core/plugins/view"
import ThemePlugin from "core/plugins/theme"
import DarkModeToggle from "standalone/plugins/top-bar/components/DarkModeToggle"

const LIGHT = "Switch to light mode" // the name in dark mode
const DARK = "Switch to dark mode" // the name in light mode

jest.mock("standalone/plugins/top-bar/assets/lightbulb.svg", () => () => (
  <div>LightBulb</div>
))
jest.mock("standalone/plugins/top-bar/assets/lightbulb-off.svg", () => () => (
  <div>LightBulbOff</div>
))

type Props = {
  getComponent: (name: string, container?: boolean) => React.ComponentType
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

// As in the standalone top bar: the toggle is a container, so it reads and
// writes the theme state, and sets the class in its own componentDidMount,
// before the wrapper's layout effect runs.
const TestPlugin = () => ({
  components: {
    DarkModeToggle,
    Topbar: ({ getComponent }: Props) => {
      const Toggle = getComponent("DarkModeToggle", true)
      return <Toggle />
    },
    App: ({ getComponent }: Props) => {
      const Topbar = getComponent("Topbar", true)
      return (
        <div className="swagger-ui">
          <Topbar />
        </div>
      )
    },
  },
})

describe("theme plugin with the connected DarkModeToggle (standalone)", () => {
  let mountNode: HTMLElement
  let root: Root | undefined

  const render = async (osDark: boolean, theme: { defaultMode?: string }) => {
    setOsDark(osDark)
    const system = new System({
      plugins: [ViewPlugin, ThemePlugin, TestPlugin],
    })
    system.setConfigs({ theme })
    const App = system.getSystem().getComponent("App", "root")
    root = createRoot(mountNode)
    await act(async () => {
      root!.render(<App />)
    })
  }
  const isDark = () => mountNode.classList.contains("dark-mode")

  beforeAll(() => {
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true
  })

  beforeEach(() => {
    mountNode = document.createElement("div")
    mountNode.id = "swagger-ui"
    document.body.appendChild(mountNode)
    pending = undefined
  })

  afterEach(async () => {
    if (root) await act(async () => root!.unmount())
    root = undefined
    mountNode.remove()
    document.body.classList.remove("swagger-ui", "dark-mode")
    localStorage.clear()
  })

  for (const [theme, osDark] of [
    [{}, true],
    [{ defaultMode: "dark" }, false],
    [{ defaultMode: "system" }, true],
  ] as Array<[{ defaultMode?: string }, boolean]>) {
    it(`removes the class the toggle set when unmounted: ${JSON.stringify(theme)}, OS ${osDark ? "dark" : "light"}`, async () => {
      await render(osDark, theme)
      expect(isDark()).toBe(true)

      await act(async () => root!.unmount())
      root = undefined
      expect(isDark()).toBe(false)
    })
  }

  it("turns a host's class off while light, and gives it back on unmount", async () => {
    mountNode.classList.add("dark-mode")
    await render(false, { defaultMode: "light" })
    expect(isDark()).toBe(false)

    await act(async () => root!.unmount())
    root = undefined
    expect(isDark()).toBe(true)
  })

  it("leaves no class after the App is replaced in the same root", async () => {
    setOsDark(true)
    const system = new System({
      plugins: [ViewPlugin, ThemePlugin, TestPlugin],
    })
    system.setConfigs({ theme: {} })
    const App = system.getSystem().getComponent("App", "root")
    root = createRoot(mountNode)
    await act(async () => root!.render(<App key="a" />))
    await act(async () => root!.render(<App key="b" />))
    expect(isDark()).toBe(true)

    await act(async () => root!.unmount())
    root = undefined
    expect(isDark()).toBe(false)
  })

  it("writes only the mount element when <body> has swagger-ui", async () => {
    document.body.classList.add("swagger-ui")
    await render(false, { defaultMode: "dark" })
    expect(isDark()).toBe(true)
    expect(document.body.classList.contains("dark-mode")).toBe(false)
    expect(document.documentElement.classList.contains("dark-mode")).toBe(false)
  })

  it("keeps the saved choice over the core's resolved mode, and cleans up", async () => {
    localStorage.setItem("swagger-ui-theme", "light")
    await render(true, { defaultMode: "dark" })
    expect(isDark()).toBe(false)
    expect(mountNode.querySelector("button")!.getAttribute("aria-label")).toBe(
      DARK
    )
    await act(async () => root!.unmount())
    root = undefined

    localStorage.setItem("swagger-ui-theme", "dark")
    await render(false, { defaultMode: "light" })
    expect(isDark()).toBe(true)
    await act(async () => root!.unmount())
    root = undefined
    expect(isDark()).toBe(false)
  })

  describe("Suspense hide and reveal under StrictMode", () => {
    const hideAndReveal = async (whileHidden?: (system: System) => void) => {
      setOsDark(false)
      const system = new System({
        plugins: [ViewPlugin, ThemePlugin, TestPlugin],
      })
      system.setConfigs({ theme: { defaultMode: "dark" } })
      const App = system.getSystem().getComponent("App", "root")
      const tree = () => (
        <React.StrictMode>
          <React.Suspense fallback={<b />}>
            <App />
            <Suspender />
          </React.Suspense>
        </React.StrictMode>
      )
      const label = () =>
        mountNode.querySelector("button")!.getAttribute("aria-label")
      root = createRoot(mountNode)
      await act(async () => root!.render(tree()))
      expect(isDark()).toBe(true)
      expect(label()).toBe(LIGHT)

      let resolve!: () => void
      pending = new Promise<void>((r) => (resolve = r))
      await act(async () => root!.render(tree()))
      expect(mountNode.querySelector("b")).not.toBeNull()
      expect(isDark()).toBe(false)
      if (whileHidden) await act(async () => whileHidden(system))

      pending = undefined
      await act(async () => {
        resolve()
        await Promise.resolve()
      })
      expect(mountNode.querySelector("b")).toBeNull()
      return label
    }

    it("keeps the page and the button in step after a Suspense hide and reveal", async () => {
      const label = await hideAndReveal()
      expect(isDark()).toBe(true)
      expect(label()).toBe(LIGHT)

      await act(async () => root!.unmount())
      root = undefined
      expect(isDark()).toBe(false)
    })

    it("shows a theme state changed while hidden", async () => {
      const label = await hideAndReveal((system) =>
        system.getSystem().themeActions.setDarkMode(false)
      )
      expect(isDark()).toBe(false)
      expect(label()).toBe(DARK)

      await act(async () => root!.unmount())
      root = undefined
      expect(isDark()).toBe(false)
    })
  })
})
