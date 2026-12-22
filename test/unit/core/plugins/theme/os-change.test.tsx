/**
 * @prettier
 */
import React from "react"
import { Map } from "immutable"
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
// `flat`: a bare toggle under a top bar that is not a container.
type Variant = "plain" | "connected" | "bare" | "flat"
type Change = { matches: boolean }

const realMatchMedia = window.matchMedia

// A fake OS. Every query instance keeps its own listeners, `set` changes
// `matches` without firing (a change nobody has been told about yet).
const createOs = (dark: boolean, listenable = true) => {
  const all: Array<Set<(e: Change) => void>> = []
  const os = {
    dark,
    count: () => all.reduce((n, listeners) => n + listeners.size, 0),
    set: (next: boolean) => {
      os.dark = next
    },
    fire: (next: boolean) => {
      os.dark = next
      for (const listeners of all)
        for (const l of [...listeners]) l({ matches: next })
    },
  }
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: jest.fn((media: string) => {
      const listeners = new Set<(e: Change) => void>()
      all.push(listeners)
      return {
        media,
        get matches() {
          return os.dark
        },
        ...(listenable && {
          addEventListener: (_: string, l: (e: Change) => void) =>
            listeners.add(l),
          removeEventListener: (_: string, l: (e: Change) => void) =>
            listeners.delete(l),
        }),
      }
    }),
  })
  return os
}

// Throws a pending promise while `pending` is set, as a lazy component does.
let pending: Promise<void> | undefined
const Suspender = () => {
  if (pending) throw pending
  return null
}

let variant: Variant
// Called on every render of the App (plain, connected) or of the toggle (bare).
let onRender: (() => void) | undefined

// Set when a toggle attached its own OS listener (a toggle with no theme state).
let toggleSubscribed = false

class SpyToggle extends DarkModeToggle {
  render() {
    onRender?.()
    return super.render()
  }

  syncSystemListener() {
    super.syncSystemListener()
    if (this.mql) toggleSubscribed = true
  }
}

const TestPlugin = () => ({
  statePlugins: {
    ping: {
      actions: { ping: () => ({ type: "ping" }) },
      reducers: {
        ping: (s: Map<string, number>) => s.set("n", (s.get("n") || 0) + 1),
      },
    },
  },
  components: {
    DarkModeToggle: SpyToggle,
    Topbar: ({ getComponent }: Props) => {
      const Toggle = getComponent("DarkModeToggle", variant === "connected")
      return <Toggle />
    },
    App: ({ getComponent }: Props) => {
      if (variant === "plain" || variant === "connected") onRender?.()
      const Topbar = getComponent("Topbar", variant !== "flat")
      return (
        <div className="swagger-ui">
          {variant === "plain" ? null : <Topbar getComponent={getComponent} />}
        </div>
      )
    },
  },
})

describe("theme: following OS changes while mounted", () => {
  let mountNode: HTMLElement
  let root: Root | undefined
  let system: System
  let os: ReturnType<typeof createOs>

  const actions = () => system.getSystem().themeActions
  const selectors = () => system.getSystem().themeSelectors
  const isDark = () => mountNode.classList.contains("dark-mode")
  const button = () => mountNode.querySelector("button") as HTMLButtonElement
  const label = () => button().getAttribute("aria-label")
  const nameFor = (dark: boolean) => (dark ? LIGHT : DARK)
  const flip = (dark: boolean) => act(async () => os.fire(dark))
  const click = () => act(async () => button().click())

  const tree = (opts: { strict?: boolean; suspense?: boolean }) => {
    const App = system.getSystem().getComponent("App", "root")
    const body = opts.suspense ? (
      <React.Suspense fallback={<b />}>
        <App />
        <Suspender />
      </React.Suspense>
    ) : (
      <App />
    )
    return opts.strict ? <React.StrictMode>{body}</React.StrictMode> : body
  }

  const render = async (
    v: Variant,
    config: { defaultMode?: string },
    osDark: boolean,
    opts: { strict?: boolean; suspense?: boolean; listenable?: boolean } = {}
  ) => {
    variant = v
    os = createOs(osDark, opts.listenable)
    system = new System({ plugins: [ViewPlugin, ThemePlugin, TestPlugin] })
    system.setConfigs({ theme: config })
    root = createRoot(mountNode)
    await act(async () => root!.render(tree(opts)))
    return tree(opts)
  }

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
    onRender = undefined
    toggleSubscribed = false
  })

  afterEach(async () => {
    if (root) await act(async () => root!.unmount())
    root = undefined
    mountNode.remove()
    window.matchMedia = realMatchMedia
  })

  describe("the App on its own (base layout)", () => {
    it("follows the OS under system, with one listener", async () => {
      await render("plain", { defaultMode: "system" }, false)
      expect(isDark()).toBe(false)
      expect(os.count()).toBe(1)

      await flip(true)
      expect(isDark()).toBe(true)
      await flip(false)
      expect(isDark()).toBe(false)
      await flip(true)
      expect(isDark()).toBe(true)
      expect(os.count()).toBe(1)
    })

    for (const mode of [undefined, "light", "dark"]) {
      it(`adds no listener and ignores the OS when the mode is ${mode ?? "unset"}`, async () => {
        await render("plain", { defaultMode: mode }, false)
        const before = isDark()
        expect(os.count()).toBe(0)

        await flip(true)
        await flip(false)
        expect(isDark()).toBe(before)
        expect(os.count()).toBe(0)
      })
    }

    it("stops following after setDarkMode", async () => {
      await render("plain", { defaultMode: "system" }, false)
      await act(async () => actions().setDarkMode(true))
      expect(os.count()).toBe(0)

      await flip(false)
      await flip(true)
      await flip(false)
      expect(isDark()).toBe(true)
      expect(selectors().followsSystem()).toBe(false)
    })

    it("keeps a choice when a change lands before the effects flush", async () => {
      await render("plain", { defaultMode: "system" }, false)
      await act(async () => {
        actions().setDarkMode(true)
        os.fire(false)
      })
      expect(isDark()).toBe(true)
      expect(selectors().followsSystem()).toBe(false)
      expect(os.count()).toBe(0)
    })

    for (const strict of [false, true]) {
      it(`removes its listener on unmount${strict ? " under StrictMode" : ""}`, async () => {
        await render("plain", { defaultMode: "system" }, false, { strict })
        expect(os.count()).toBe(1)

        await act(async () => root!.unmount())
        root = undefined
        expect(os.count()).toBe(0)
      })

      it(`shows an OS change made during a Suspense hide${strict ? ", StrictMode" : ""}`, async () => {
        const tree2 = await render("plain", { defaultMode: "system" }, false, {
          strict,
          suspense: true,
        })
        let resolve!: () => void
        pending = new Promise<void>((r) => (resolve = r))
        await act(async () => root!.render(tree2))
        expect(mountNode.querySelector("b")).not.toBeNull()

        await flip(true)
        pending = undefined
        await act(async () => {
          resolve()
          await Promise.resolve()
        })
        expect(mountNode.querySelector("b")).toBeNull()
        expect(isDark()).toBe(true)
        expect(os.count()).toBe(1)

        await flip(false)
        expect(isDark()).toBe(false)
      })
    }

    it("catches up a change made before the listener attaches", async () => {
      let flipped = false
      onRender = () => {
        if (!flipped && selectors()?.followsSystem()) {
          flipped = true
          os.set(true)
        }
      }
      await render("plain", { defaultMode: "system" }, false)
      expect(flipped).toBe(true)
      expect(isDark()).toBe(true)
      expect(os.count()).toBe(1)
    })

    it("does not throw without matchMedia", async () => {
      variant = "plain"
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: undefined,
      })
      system = new System({ plugins: [ViewPlugin, ThemePlugin, TestPlugin] })
      system.setConfigs({ theme: { defaultMode: "system" } })
      root = createRoot(mountNode)
      await act(async () => root!.render(tree({})))
      expect(isDark()).toBe(false)
    })

    it("does not throw when the query cannot be listened to", async () => {
      await render("plain", { defaultMode: "system" }, true, {
        listenable: false,
      })
      expect(isDark()).toBe(true)
      await act(async () => root!.unmount())
      root = undefined
    })
  })

  describe("the connected toggle (standalone)", () => {
    for (const config of [{}, { defaultMode: "system" }]) {
      it(`follows the OS, page and button together: ${JSON.stringify(config)}`, async () => {
        await render("connected", config, false)
        expect(os.count()).toBe(1)

        for (const dark of [true, false, true]) {
          await flip(dark)
          expect(isDark()).toBe(dark)
          expect(label()).toBe(nameFor(dark))
        }
        expect(localStorage.getItem("swagger-ui-theme")).toBeNull()
      })
    }

    it("stops following after a click, and the next click goes from the OS mode", async () => {
      await render("connected", {}, false)
      await flip(true)
      await click()
      expect(isDark()).toBe(false)
      expect(os.count()).toBe(0)

      await flip(true)
      await flip(false)
      await flip(true)
      expect(isDark()).toBe(false)
      expect(label()).toBe(nameFor(false))
    })

    it("keeps a click when the change lands in the same batch", async () => {
      await render("connected", {}, false)
      await act(async () => {
        button().click()
        os.fire(false)
      })
      expect(isDark()).toBe(true)
      expect(label()).toBe(nameFor(true))
      expect(selectors().followsSystem()).toBe(false)
    })

    it("keeps a saved choice", async () => {
      localStorage.setItem("swagger-ui-theme", "light")
      await render("connected", {}, true)
      expect(isDark()).toBe(false)
      expect(os.count()).toBe(0)

      await flip(false)
      await flip(true)
      expect(isDark()).toBe(false)
      expect(label()).toBe(nameFor(false))
    })

    for (const mode of ["light", "dark"]) {
      it(`ignores the OS under ${mode}`, async () => {
        await render("connected", { defaultMode: mode }, mode === "dark")
        expect(os.count()).toBe(0)
        await flip(mode !== "dark")
        expect(isDark()).toBe(mode === "dark")
        expect(label()).toBe(nameFor(mode === "dark"))
      })
    }

    it("keeps setDarkMode over a late change", async () => {
      await render("connected", {}, false)
      await act(async () => {
        actions().setDarkMode(true)
        os.fire(false)
      })
      expect(isDark()).toBe(true)
      expect(label()).toBe(nameFor(true))
      expect(os.count()).toBe(0)
    })

    for (const strict of [false, true]) {
      it(`follows an OS change made during a Suspense hide${strict ? ", StrictMode" : ""}`, async () => {
        const t = await render("connected", {}, false, {
          strict,
          suspense: true,
        })
        let resolve!: () => void
        pending = new Promise<void>((r) => (resolve = r))
        await act(async () => root!.render(t))
        await flip(true)
        pending = undefined
        await act(async () => {
          resolve()
          await Promise.resolve()
        })
        expect(isDark()).toBe(true)
        expect(label()).toBe(nameFor(true))
        expect(os.count()).toBe(1)

        await act(async () => root!.unmount())
        root = undefined
        expect(os.count()).toBe(0)
      })
    }
  })

  describe("the bare toggle (custom top bar)", () => {
    for (const [config, listeners] of [
      [{}, 1],
      [{ defaultMode: "system" }, 1],
      [{ defaultMode: "dark" }, 1],
      [{ defaultMode: "light" }, 1],
    ] as Array<[{ defaultMode?: string }, number]>) {
      it(`follows the OS until clicked: ${JSON.stringify(config)}`, async () => {
        await render("bare", config, false)
        expect(isDark()).toBe(false)
        expect(os.count()).toBe(listeners)

        for (const dark of [true, false, true]) {
          await flip(dark)
          expect(isDark()).toBe(dark)
          expect(label()).toBe(nameFor(dark))
        }
        expect(localStorage.getItem("swagger-ui-theme")).toBeNull()
      })
    }

    it("stops following after a click when the mode is not system", async () => {
      await render("bare", { defaultMode: "dark" }, false)
      await click()
      expect(isDark()).toBe(true)
      expect(os.count()).toBe(0)

      await flip(true)
      await flip(false)
      expect(isDark()).toBe(true)
      expect(label()).toBe(nameFor(true))
    })

    it("keeps a click when the change lands in the same batch", async () => {
      await render("bare", {}, false)
      await act(async () => {
        button().click()
        os.fire(false)
      })
      expect(isDark()).toBe(true)
      expect(label()).toBe(nameFor(true))
      expect(os.count()).toBe(0)
    })

    it("does not follow with a saved choice", async () => {
      localStorage.setItem("swagger-ui-theme", "dark")
      await render("bare", {}, false)
      expect(isDark()).toBe(true)
      expect(os.count()).toBe(0)
      await flip(true)
      await flip(false)
      expect(isDark()).toBe(true)
      expect(label()).toBe(nameFor(true))
    })

    it("catches up a change made before the listener attaches", async () => {
      let flipped = false
      let renders = 0
      // the second render is the one after the mount setState: no listener yet
      onRender = () => {
        renders += 1
        if (renders === 2) {
          flipped = true
          os.set(true)
        }
      }
      await render("bare", {}, false)
      expect(flipped).toBe(true)
      expect(isDark()).toBe(true)
      expect(label()).toBe(nameFor(true))
    })

    for (const strict of [false, true]) {
      it(`follows again after a Suspense hide and reveal, with a change during the hide${strict ? ", StrictMode" : ""}`, async () => {
        const t = await render("bare", {}, false, { strict, suspense: true })
        let resolve!: () => void
        pending = new Promise<void>((r) => (resolve = r))
        await act(async () => root!.render(t))
        expect(mountNode.querySelector("b")).not.toBeNull()
        // the App's listener stays through the hide; the toggle has none
        expect(os.count()).toBe(1)
        await flip(true)

        pending = undefined
        await act(async () => {
          resolve()
          await Promise.resolve()
        })
        expect(isDark()).toBe(true)
        expect(label()).toBe(nameFor(true))
        expect(os.count()).toBe(1)

        await flip(false)
        expect(isDark()).toBe(false)
        expect(label()).toBe(nameFor(false))

        expect(toggleSubscribed).toBe(false)

        await act(async () => root!.unmount())
        root = undefined
        expect(os.count()).toBe(0)
      })
    }

    it("removes its listener on unmount, under StrictMode too", async () => {
      await render("bare", { defaultMode: "system" }, false, { strict: true })
      expect(os.count()).toBe(1)
      await act(async () => root!.unmount())
      root = undefined
      expect(os.count()).toBe(0)
    })

    // The #13 limit is gone: the toggle shares the theme state, so a click holds.
    it("under system, keeps a click through OS changes and later store changes", async () => {
      await render("flat", { defaultMode: "system" }, false)
      await click()
      expect(isDark()).toBe(true)
      expect(os.count()).toBe(0)

      await flip(true)
      await flip(false)
      expect(isDark()).toBe(true)
      expect(label()).toBe(nameFor(true))

      await act(async () => system.getSystem().pingActions.ping())
      expect(isDark()).toBe(true)
      expect(label()).toBe(nameFor(true))
    })

    // react-redux notifies a container top bar after the App commits: the toggle
    // is re-rendered in the very next commit, so the page never stays flipped.
    it("under system, a container top bar puts the click's mode back at once", async () => {
      await render("bare", { defaultMode: "system" }, false)
      await click()
      await flip(true)
      await flip(false)
      expect(isDark()).toBe(true)
      expect(label()).toBe(nameFor(true))
    })
  })

  describe("after the mount element is removed without unmounting", () => {
    for (const [v, config] of [
      ["plain", { defaultMode: "system" }],
      ["connected", {}],
      ["bare", {}],
    ] as Array<[Variant, { defaultMode?: string }]>) {
      it(`leaves no listener and no change: ${v}`, async () => {
        await render(v, config, false)
        expect(os.count()).toBeGreaterThan(0)

        mountNode.remove()
        await flip(true)

        expect(os.count()).toBe(0)
        expect(selectors().isDarkMode()).toBe(false)
      })
    }
  })
})
