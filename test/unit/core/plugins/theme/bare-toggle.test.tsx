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
// theme props, so the theme plugin's wrapper gives the toggle the theme state.
// The Topbar is a container, so it re-renders on every store change, as in a
// real custom top bar.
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

  describe("when its click suspends a sibling", () => {
    // [defaultMode, OS dark]: the bare toggle starts from the OS, so a click
    // always chooses the opposite.
    for (const [mode, osDark] of [
      ["dark", false],
      ["light", true],
      ["system", false],
    ] as Array<[string, boolean]>) {
      for (const strict of [false, true]) {
        it(`keeps the click's choice after the reveal: mode ${mode}, OS ${osDark ? "dark" : "light"}${strict ? ", StrictMode" : ""}`, async () => {
          setOsDark(osDark)
          const system = new System({
            plugins: [ViewPlugin, ThemePlugin, TestPlugin],
          })
          system.setConfigs({ theme: { defaultMode: mode } })
          const App = system.getSystem().getComponent("App", "root")
          let resolve!: () => void
          const Host = () => {
            const [suspend, setSuspend] = React.useState(false)
            return (
              <div
                onClick={() => {
                  pending = new Promise<void>((r) => (resolve = r))
                  setSuspend(true)
                }}
              >
                <React.Suspense fallback={<b />}>
                  <App />
                  {suspend && <Suspender />}
                </React.Suspense>
              </div>
            )
          }
          root = createRoot(mountNode)
          await act(async () =>
            root!.render(
              strict ? (
                <React.StrictMode>
                  <Host />
                </React.StrictMode>
              ) : (
                <Host />
              )
            )
          )
          // the class lands on the span's parent, the host div
          const host = mountNode.firstElementChild as HTMLElement
          expect(host.classList.contains("dark-mode")).toBe(osDark)

          await act(async () => button().click())
          expect(mountNode.querySelector("b")).not.toBeNull()

          pending = undefined
          await act(async () => {
            resolve()
            await Promise.resolve()
          })
          expect(mountNode.querySelector("b")).toBeNull()
          expect(host.classList.contains("dark-mode")).toBe(!osDark)
          expect(button().getAttribute("aria-pressed")).toBe(String(!osDark))
        })
      }
    }
  })

  describe("with theme unset and a dark OS", () => {
    for (const strict of [false, true]) {
      it(`leaves no class behind the hide or the unmount${strict ? ", StrictMode" : ""}`, async () => {
        setOsDark(true)
        const system = new System({
          plugins: [ViewPlugin, ThemePlugin, TestPlugin],
        })
        system.setConfigs({ theme: {} })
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
        expect(isDark()).toBe(true)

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
        expect(isDark()).toBe(true)

        await act(async () => root!.unmount())
        root = undefined
        expect(isDark()).toBe(false)
      })
    }
  })

  describe("sharing the theme state", () => {
    it("writes the store on a click and follows an outside setDarkMode", async () => {
      setOsDark(false)
      const system = new System({
        plugins: [ViewPlugin, ThemePlugin, TestPlugin],
      })
      system.setConfigs({ theme: { defaultMode: "dark" } })
      const App = system.getSystem().getComponent("App", "root")
      root = createRoot(mountNode)
      await act(async () => root!.render(<App />))
      const { themeSelectors, themeActions } = system.getSystem()

      await act(async () => button().click())
      expect(themeSelectors.isDarkMode()).toBe(true)

      await act(async () => themeActions.setDarkMode(false))
      expect(isDark()).toBe(false)
      expect(button().getAttribute("aria-pressed")).toBe("false")
      await act(async () => themeActions.setDarkMode(true))
      expect(isDark()).toBe(true)
      expect(button().getAttribute("aria-pressed")).toBe("true")
    })

    it("re-renders a memoized, non-container top bar's toggle", async () => {
      setOsDark(true)
      const MemoPlugin = (sys: { getSystem: () => System }) => ({
        components: {
          Topbar: React.memo(() => {
            const Toggle = sys.getSystem().getComponent("DarkModeToggle")
            return <Toggle />
          }),
          App: () => {
            const Topbar = sys.getSystem().getComponent("Topbar") // not a container
            return (
              <div className="swagger-ui">
                <Topbar />
              </div>
            )
          },
        },
      })
      const system = new System({
        plugins: [ViewPlugin, ThemePlugin, TestPlugin, MemoPlugin],
      })
      system.setConfigs({ theme: { defaultMode: "dark" } })
      const App = system.getSystem().getComponent("App", "root")
      root = createRoot(mountNode)
      await act(async () => root!.render(<App />))
      expect(button().getAttribute("aria-pressed")).toBe("true")
      for (let i = 0; i < 2; i++) {
        await act(async () => button().click())
        expect(button().getAttribute("aria-pressed")).toBe(String(isDark()))
      }
    })
  })

  describe("outside any App", () => {
    it("keeps its own state through the wrapper", async () => {
      setOsDark(false)
      const system = new System({
        plugins: [ViewPlugin, ThemePlugin, TestPlugin],
      })
      const Toggle = system.getSystem().getComponent("DarkModeToggle")
      root = createRoot(mountNode)
      await act(async () =>
        root!.render(
          <div className="swagger-ui">
            <Toggle />
          </div>
        )
      )
      expect(isDark()).toBe(false)
      await act(async () => button().click())
      expect(isDark()).toBe(true)
      expect(button().getAttribute("aria-pressed")).toBe("true")
      expect(system.getSystem().themeSelectors.isDarkMode()).toBeUndefined()
    })
  })

  // A host that passes the preset in `plugins`: the top bar renders the imported
  // class, so the wrapper that binds a bare toggle to the theme state does not apply.
  describe("an own-state toggle inside an App (not wrapped)", () => {
    const RawPlugin = () => ({
      components: {
        Topbar: () => <DarkModeToggle />,
        App: ({ getComponent }: Props) => {
          const Topbar = getComponent("Topbar")
          return (
            <div className="swagger-ui">
              <Topbar />
            </div>
          )
        },
      },
    })
    const makeApp = (osDark: boolean, theme: { defaultMode?: string }) => {
      setOsDark(osDark)
      const system = new System({
        plugins: [ViewPlugin, ThemePlugin, RawPlugin],
      })
      system.setConfigs({ theme })
      return system.getSystem().getComponent("App", "root")
    }

    it("leaves no class behind after unmount, OS dark", async () => {
      const App = makeApp(true, {})
      root = createRoot(mountNode)
      await act(async () => root!.render(<App />))
      expect(isDark()).toBe(true)

      await act(async () => root!.unmount())
      root = undefined
      expect(isDark()).toBe(false)
    })

    it("gives the host's own class back after unmount, OS light", async () => {
      mountNode.classList.add("dark-mode")
      const App = makeApp(false, {})
      root = createRoot(mountNode)
      await act(async () => root!.render(<App />))
      expect(isDark()).toBe(false)

      await act(async () => root!.unmount())
      root = undefined
      expect(isDark()).toBe(true)
    })

    for (const strict of [false, true]) {
      it(`leaves no class behind the hide or the unmount${strict ? ", StrictMode" : ""}`, async () => {
        const App = makeApp(true, {})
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
        expect(isDark()).toBe(true)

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
        expect(isDark()).toBe(true)

        await act(async () => root!.unmount())
        root = undefined
        expect(isDark()).toBe(false)
      })
    }

    // [defaultMode, OS dark, clicks before the hide, shown before the hide]
    for (const [mode, osDark, clicks, before] of [
      ["dark", false, 0, false],
      ["light", true, 0, true],
      ["system", false, 1, true],
    ] as Array<[string, boolean, number, boolean]>) {
      for (const strict of [false, true]) {
        it(`shows what it showed before the hide: mode ${mode}, OS ${osDark ? "dark" : "light"}, ${clicks} click${strict ? ", StrictMode" : ""}`, async () => {
          const App = makeApp(osDark, { defaultMode: mode })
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

  describe("a wrapped bare toggle inside an App", () => {
    it("gives the host's own class back after unmount, OS light", async () => {
      mountNode.classList.add("dark-mode")
      setOsDark(false)
      const system = new System({
        plugins: [ViewPlugin, ThemePlugin, TestPlugin],
      })
      system.setConfigs({ theme: {} })
      const App = system.getSystem().getComponent("App", "root")
      root = createRoot(mountNode)
      await act(async () => root!.render(<App />))
      expect(isDark()).toBe(false)

      await act(async () => root!.unmount())
      root = undefined
      expect(isDark()).toBe(true)
    })
  })
})
