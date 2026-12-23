/**
 * @prettier
 */
import React from "react"
import { mount } from "enzyme"
import TopBar from "standalone/plugins/top-bar/components/TopBar"

// The selectors read the live store, as in Swagger UI: a re-render passes the same object.
const setup = () => {
  let url = "/a.yaml"
  let status: string | null = null
  const specSelectors = { url: () => url, loadingStatus: () => status }
  const components = {
    Button: (props: React.ComponentProps<"button">) => <button {...props} />,
    Link: ({ children }: React.PropsWithChildren) => <a>{children}</a>,
    Logo: () => <span />,
    DarkModeToggle: () => null,
  }
  const props = {
    specSelectors,
    specActions: { updateUrl: jest.fn(), download: jest.fn() },
    layoutActions: {},
    authActions: { restoreAuthorization: jest.fn() },
    getConfigs: () => ({}),
    getComponent: (name: keyof typeof components) => components[name],
  }
  const wrapper = mount(
    <TopBar {...(props as unknown as React.ComponentProps<typeof TopBar>)} />
  )
  return {
    wrapper,
    input: () => wrapper.find("input#download-url-input"),
    setUrl: (next: string) => {
      url = next
    },
    // one commit per step, as the store's updates re-render the top bar
    step: (next: string | null) => {
      status = next
      wrapper.setProps({})
    },
    header: () => wrapper.find("header"),
  }
}

describe("TopBar download URL input", () => {
  it("keeps what was typed when the store changes for another reason", () => {
    const { wrapper, input } = setup()
    input().simulate("change", { target: { value: "/typed.yaml" } })

    wrapper.setProps({})

    expect(input().prop("value")).toBe("/typed.yaml")
  })

  it("shows a new definition URL from the store", () => {
    const { wrapper, input, setUrl } = setup()
    input().simulate("change", { target: { value: "/typed.yaml" } })

    setUrl("/b.yaml")
    wrapper.setProps({})

    expect(input().prop("value")).toBe("/b.yaml")
  })
})

describe("TopBar focus after a load", () => {
  const added: HTMLElement[] = []
  afterEach(() => {
    added.forEach((el) => el.remove())
    added.length = 0
  })

  type TopBarApi = {
    onUrlSelect: (event: unknown) => void
    downloadUrl: (event: unknown) => void
  }

  const control = (tag = "input") => {
    const el = document.createElement(tag)
    document.body.appendChild(el)
    added.push(el)
    el.focus()
    return el
  }
  const pick = (t: ReturnType<typeof setup>, el: HTMLElement) =>
    (t.wrapper.instance() as unknown as TopBarApi).onUrlSelect({
      target: el,
      preventDefault: jest.fn(),
    })

  // Picks with `el` focused, then stands in for the browser moving focus
  // to <body> because the control got disabled.
  const pickAndBlur = (t: ReturnType<typeof setup>, el: HTMLElement) => {
    pick(t, el)
    el.blur()
    return jest.spyOn(el, "focus")
  }

  it.each(["success", "failed"])("restores focus after %s", (end) => {
    const t = setup()
    const el = control()
    const focus = pickAndBlur(t, el)

    t.step("loading")
    t.step(end)

    expect(focus).toHaveBeenCalledTimes(1)
    expect(focus).toHaveBeenCalledWith({ focusVisible: true })
    expect(document.activeElement).toBe(el)
  })

  it("does not focus before loading starts", () => {
    const t = setup()
    const el = control()
    const focus = pickAndBlur(t, el)

    t.step(null)

    expect(focus).not.toHaveBeenCalled()
  })

  it("does not focus while loading", () => {
    const t = setup()
    const el = control()
    const focus = pickAndBlur(t, el)

    t.step("loading")
    t.step("loading")

    expect(focus).not.toHaveBeenCalled()
  })

  it("does not refocus a second load it did not start", () => {
    const t = setup()
    const el = control()
    const focus = pickAndBlur(t, el)
    t.step("loading")
    t.step("success")
    el.blur()

    t.step("loading")
    t.step("success")

    expect(focus).toHaveBeenCalledTimes(1)
  })

  it("does not focus an element that was removed", () => {
    const t = setup()
    const el = control()
    const focus = pickAndBlur(t, el)
    el.remove()

    t.step("loading")
    t.step("success")

    expect(focus).not.toHaveBeenCalled()
  })

  it("does not take focus from another element", () => {
    const t = setup()
    const el = control()
    const focus = pickAndBlur(t, el)
    control("button")

    t.step("loading")
    t.step("success")

    expect(focus).not.toHaveBeenCalled()
  })

  it("focuses once when focus stayed on the control", () => {
    const t = setup()
    const el = control()
    pick(t, el)
    const focus = jest.spyOn(el, "focus")

    t.step("loading")
    t.step("success")

    expect(focus).toHaveBeenCalledTimes(1)
  })

  describe("last input in the top bar", () => {
    const key = (t: ReturnType<typeof setup>) =>
      t.header().prop("onKeyDownCapture")()
    const pointer = (t: ReturnType<typeof setup>) =>
      t.header().prop("onPointerDownCapture")()
    const loadAfter = (t: ReturnType<typeof setup>) => {
      const el = control()
      const focus = pickAndBlur(t, el)
      t.step("loading")
      t.step("success")
      return focus
    }

    it("remembers the control when no input was recorded", () => {
      expect(loadAfter(setup())).toHaveBeenCalledTimes(1)
    })

    it("remembers the control after a key press", () => {
      const t = setup()
      key(t)
      expect(loadAfter(t)).toHaveBeenCalledTimes(1)
    })

    it("does not remember it after a pointer press", () => {
      const t = setup()
      pointer(t)
      expect(loadAfter(t)).not.toHaveBeenCalled()
    })

    it("remembers it after a pointer press and then a key press", () => {
      const t = setup()
      pointer(t)
      key(t)
      expect(loadAfter(t)).toHaveBeenCalledTimes(1)
    })
  })

  it("remembers the URL box for Explore", () => {
    const t = setup()
    const el = control()
    ;(t.wrapper.instance() as unknown as TopBarApi).downloadUrl({
      preventDefault: jest.fn(),
    })
    el.blur()
    const focus = jest.spyOn(el, "focus")

    t.step("loading")
    t.step("failed")

    expect(focus).toHaveBeenCalledTimes(1)
  })
})
