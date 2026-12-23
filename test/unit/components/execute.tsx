/**
 * @prettier
 */
import React from "react"
import { mount, ReactWrapper } from "enzyme"
import Execute from "core/components/execute"

describe("<Execute/>", () => {
  let div: HTMLDivElement
  let wrapper: ReactWrapper

  const props = () => ({
    specActions: {
      validateParams: jest.fn(),
      clearValidateParams: jest.fn(),
      execute: jest.fn(),
    },
    specSelectors: {
      validateBeforeExecute: () => true,
      getOAS3RequiredRequestBodyContentType: () => null,
    },
    oas3Selectors: {
      validateBeforeExecute: () => true,
      requestBodyValue: () => undefined,
      requestContentType: () => undefined,
    },
    oas3Actions: { clearRequestBodyValidateError: jest.fn() },
    operation: {},
    path: "/p",
    method: "get",
  })

  const setup = (extra = {}) => {
    div = document.createElement("div")
    document.body.appendChild(div)
    wrapper = mount(<Execute {...props()} {...extra} />, { attachTo: div })
    const button = div.querySelector("button") as HTMLButtonElement
    button.focus()
    return button
  }

  // jsdom keeps focus on a disabled button; a browser drops it to <body>
  // blur() comes first: jsdom ignores it once the button is disabled
  const run = (button: HTMLButtonElement) => {
    button.blur()
    wrapper.setProps({ disabled: true })
    expect(document.activeElement).toBe(document.body)
  }

  afterEach(() => {
    wrapper.unmount()
    div.remove()
  })

  it("puts focus back on Execute after a keyboard press", () => {
    const button = setup()
    const focus = jest.spyOn(button, "focus")
    wrapper.find("button").simulate("keyDown")
    wrapper.find("button").simulate("click")
    run(button)
    wrapper.setProps({ disabled: false })
    expect(document.activeElement).toBe(button)
    expect(focus).toHaveBeenCalledTimes(1)
    expect(focus).toHaveBeenCalledWith({ focusVisible: true })
  })

  it("does not take focus back after a pointer click", () => {
    const button = setup()
    const focus = jest.spyOn(button, "focus")
    wrapper.find("button").simulate("pointerDown")
    wrapper.find("button").simulate("click")
    run(button)
    wrapper.setProps({ disabled: false })
    expect(focus).not.toHaveBeenCalled()
  })

  it("counts a click with no key or pointer event as keyboard", () => {
    const button = setup()
    wrapper.find("button").simulate("click")
    run(button)
    wrapper.setProps({ disabled: false })
    expect(document.activeElement).toBe(button)
  })

  it("counts a key press after a pointer press as keyboard", () => {
    const button = setup()
    wrapper.find("button").simulate("pointerDown")
    wrapper.find("button").simulate("keyDown")
    wrapper.find("button").simulate("click")
    run(button)
    wrapper.setProps({ disabled: false })
    expect(document.activeElement).toBe(button)
  })

  it("forgets an earlier pointer click", () => {
    const button = setup()
    wrapper.find("button").simulate("pointerDown")
    wrapper.find("button").simulate("click")
    wrapper.find("button").simulate("click")
    run(button)
    wrapper.setProps({ disabled: false })
    expect(document.activeElement).toBe(button)
  })

  it("leaves focus where the user moved it", () => {
    const button = setup()
    const other = document.createElement("input")
    document.body.appendChild(other)
    wrapper.find("button").simulate("keyDown")
    wrapper.find("button").simulate("click")
    run(button)
    other.focus()
    wrapper.setProps({ disabled: false })
    expect(document.activeElement).toBe(other)
    other.remove()
  })

  it("does not focus when the button becomes disabled", () => {
    const button = setup()
    const focus = jest.spyOn(button, "focus")
    wrapper.find("button").simulate("keyDown")
    wrapper.find("button").simulate("click")
    wrapper.setProps({ disabled: true })
    expect(focus).not.toHaveBeenCalled()
  })
})
