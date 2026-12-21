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

// A custom top bar that renders the bare `getComponent("DarkModeToggle")`: no
// theme props, so the toggle keeps its own state. The Topbar is a container, so
// it re-renders on every store change, as in a real custom top bar.
const TestPlugin = () => ({
  components: {
    DarkModeToggle,
    Topbar: ({ getComponent }: Props) => {
      const Toggle = getComponent("DarkModeToggle")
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

describe("theme plugin with a bare DarkModeToggle (custom top bar)", () => {
  let mountNode: HTMLElement
  let root: Root | undefined

  const render = async (osDark: boolean, mode: string) => {
    setOsDark(osDark)
    const system = new System({
      plugins: [ViewPlugin, ThemePlugin, TestPlugin],
    })
    system.setConfigs({ theme: { defaultMode: mode } })
    const App = system.getSystem().getComponent("App", "root")
    root = createRoot(mountNode)
    await act(async () => {
      root!.render(<App />)
    })
  }
  const button = () => mountNode.querySelector("button") as HTMLButtonElement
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
    localStorage.clear()
    pending = undefined
  })

  afterEach(async () => {
    if (root) await act(async () => root!.unmount())
    root = undefined
    mountNode.remove()
  })

  for (const [mode, osDark] of [
    ["dark", false],
    ["light", true],
  ] as Array<[string, boolean]>) {
    it(`settles with the button matching the page: mode ${mode}, OS ${osDark ? "dark" : "light"}`, async () => {
      await render(osDark, mode)

      // the bare toggle ignores the setting and follows the OS, as on main
      expect(isDark()).toBe(osDark)
      expect(button().getAttribute("aria-pressed")).toBe(String(isDark()))

      await act(async () => button().click())
      expect(isDark()).toBe(!osDark)
      expect(button().getAttribute("aria-pressed")).toBe(String(isDark()))
    })
  }

  describe("after a Suspense hide and reveal", () => {
    // [defaultMode, OS dark, clicks before the hide, shown before the hide]
    for (const [mode, osDark, clicks, before] of [
      ["dark", false, 0, false],
      ["light", true, 0, true],
      ["system", false, 1, true],
    ] as Array<[string, boolean, number, boolean]>) {
      for (const strict of [false, true]) {
        it(`shows what it showed before the hide: mode ${mode}, OS ${osDark ? "dark" : "light"}, ${clicks} click${strict ? ", StrictMode" : ""}`, async () => {
          setOsDark(osDark)
          const system = new System({
            plugins: [ViewPlugin, ThemePlugin, TestPlugin],
          })
          system.setConfigs({ theme: { defaultMode: mode } })
          const App = system.getSystem().getComponent("App", "root")
          const tree = () => {
            const suspense = (
              <React.Suspense fallback={<b />}>
                <App />
                <Suspender />
              </React.Suspense>
            )
            return strict ? (
              <React.StrictMode>{suspense}</React.StrictMode>
            ) : (
              suspense
            )
          }
          root = createRoot(mountNode)
          await act(async () => root!.render(tree()))
          for (let i = 0; i < clicks; i++)
            await act(async () => button().click())
          expect(isDark()).toBe(before)
          expect(button().getAttribute("aria-pressed")).toBe(String(before))

          let resolve!: () => void
          pending = new Promise<void>((r) => (resolve = r))
          await act(async () => root!.render(tree()))
          expect(mountNode.querySelector("b")).not.toBeNull()
          expect(isDark()).toBe(false)

          pending = undefined
          await act(async () => {
            resolve()
            await Promise.resolve()
          })
          expect(mountNode.querySelector("b")).toBeNull()
          expect(isDark()).toBe(before)
          expect(button().getAttribute("aria-pressed")).toBe(String(before))

          await act(async () => root!.unmount())
          root = undefined
          expect(isDark()).toBe(false)
        })
      }
    }
  })
})
