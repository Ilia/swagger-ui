/**
 * @prettier
 */
import {
  SAVED_MODE_KEY,
  readSavedMode,
  saveMode,
} from "standalone/plugins/top-bar/saved-mode"

const storageProto = Object.getPrototypeOf(window.localStorage)

describe("saved-mode", () => {
  let errorSpy: jest.SpyInstance
  let warnSpy: jest.SpyInstance

  beforeEach(() => {
    errorSpy = jest.spyOn(console, "error").mockImplementation(() => {})
    warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {})
  })

  afterEach(() => {
    jest.restoreAllMocks()
    localStorage.clear()
  })

  const expectSilent = () => {
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
  }

  it("uses the key swagger-ui-theme", () => {
    expect(SAVED_MODE_KEY).toBe("swagger-ui-theme")
  })

  it.each(["light", "dark"])("reads %s as stored", (value) => {
    localStorage.setItem(SAVED_MODE_KEY, value)
    expect(readSavedMode()).toBe(value)
  })

  it.each(["system", "Dark", "true", "", '"dark"', "blue"])(
    "ignores the stored value %j",
    (value) => {
      localStorage.setItem(SAVED_MODE_KEY, value)
      expect(readSavedMode()).toBeUndefined()
      expect(localStorage.getItem(SAVED_MODE_KEY)).toBe(value)
    }
  )

  it("returns undefined when nothing is stored", () => {
    expect(readSavedMode()).toBeUndefined()
  })

  it("stores dark and light", () => {
    saveMode(true)
    expect(localStorage.getItem(SAVED_MODE_KEY)).toBe("dark")
    saveMode(false)
    expect(localStorage.getItem(SAVED_MODE_KEY)).toBe("light")
    expect(localStorage).toHaveLength(1)
  })

  it("survives getItem throwing", () => {
    jest.spyOn(storageProto, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError")
    })
    expect(readSavedMode()).toBeUndefined()
    expectSilent()
  })

  it("survives setItem throwing", () => {
    jest.spyOn(storageProto, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError")
    })
    expect(() => saveMode(true)).not.toThrow()
    expectSilent()
  })

  it("drops the previous choice when a save fails", () => {
    saveMode(true)
    jest.spyOn(storageProto, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError")
    })
    saveMode(false)
    expect(readSavedMode()).toBeUndefined()
    expectSilent()
  })

  it("stays silent when the save and the cleanup both fail", () => {
    saveMode(true)
    jest.spyOn(storageProto, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError")
    })
    jest.spyOn(storageProto, "removeItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError")
    })
    expect(() => saveMode(false)).not.toThrow()
    expectSilent()
  })

  it("survives window.localStorage itself throwing", () => {
    jest.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError")
    })
    expect(readSavedMode()).toBeUndefined()
    expect(() => saveMode(false)).not.toThrow()
    expectSilent()
  })
})
