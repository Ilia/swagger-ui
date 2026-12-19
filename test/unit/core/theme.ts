/**
 * @prettier
 */
import { applyDefaultMode } from "core/utils/theme"

const isDark = () => document.documentElement.classList.contains("dark-mode")

describe("applyDefaultMode", () => {
  afterEach(() => {
    document.documentElement.classList.remove("dark-mode")
  })

  it("leaves the document untouched by default", () => {
    applyDefaultMode({ defaultMode: "light" })
    applyDefaultMode(undefined)
    expect(isDark()).toBe(false)
  })

  it("keeps a class set by the embedder when light", () => {
    document.documentElement.classList.add("dark-mode")
    applyDefaultMode({ defaultMode: "light" })
    expect(isDark()).toBe(true)
  })

  it("applies dark mode", () => {
    applyDefaultMode({ defaultMode: "dark" })
    expect(isDark()).toBe(true)
  })

  it("follows the OS for system", () => {
    window.matchMedia = jest.fn().mockReturnValue({ matches: true })
    applyDefaultMode({ defaultMode: "system" })
    expect(isDark()).toBe(true)
  })
})
