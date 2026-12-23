/**
 * @prettier
 */
import React from "react"
import { mount, ReactWrapper } from "enzyme"
import Clear from "core/components/clear"

describe("<Clear/>", () => {
  let div: HTMLDivElement
  let wrapper: ReactWrapper
  let execute: HTMLButtonElement
  let active: Array<Element | null>
  let specActions: { clearResponse: jest.Mock; clearRequest: jest.Mock }

  const setup = ({
    withExecute = true,
    disabled = false,
    nested = false,
  } = {}) => {
    active = []
    specActions = {
      clearResponse: jest.fn(() => active.push(document.activeElement)),
      clearRequest: jest.fn(),
    }
    div = document.createElement("div")
    document.body.appendChild(div)
    const clear = <Clear specActions={specActions} path="/p" method="get" />
    wrapper = mount(
      <div className="opblock">
        {withExecute && (
          <button className="btn execute" disabled={disabled}>
            Execute
          </button>
        )}
        {nested ? <div>{clear}</div> : clear}
      </div>,
      { attachTo: div }
    )
    execute = div.querySelector(".btn.execute") as HTMLButtonElement
    return wrapper.find(".btn-clear")
  }

  const cleared = () => {
    expect(specActions.clearResponse).toHaveBeenCalledWith("/p", "get")
    expect(specActions.clearRequest).toHaveBeenCalledWith("/p", "get")
  }

  afterEach(() => {
    wrapper.unmount()
    div.remove()
  })

  it("focuses Execute before clearing after a keyboard press", () => {
    const clear = setup()
    clear.simulate("keyDown")
    clear.simulate("click")
    expect(document.activeElement).toBe(execute)
    expect(active).toEqual([execute])
    cleared()
  })

  it("leaves focus alone after a pointer click", () => {
    const clear = setup()
    clear.simulate("pointerDown")
    clear.simulate("click")
    expect(document.activeElement).not.toBe(execute)
    cleared()
  })

  it("counts a click with no earlier event as keyboard", () => {
    setup().simulate("click")
    expect(document.activeElement).toBe(execute)
  })

  it("counts a key press after a pointer press as keyboard", () => {
    const clear = setup()
    clear.simulate("pointerDown")
    clear.simulate("keyDown")
    clear.simulate("click")
    expect(document.activeElement).toBe(execute)
  })

  it("forgets the last input after each click", () => {
    const clear = setup()
    clear.simulate("pointerDown")
    clear.simulate("click")
    clear.simulate("click")
    expect(document.activeElement).toBe(execute)
  })

  it("does not focus a disabled Execute", () => {
    const clear = setup({ disabled: true })
    const focus = jest.spyOn(execute, "focus")
    clear.simulate("keyDown")
    clear.simulate("click")
    expect(focus).not.toHaveBeenCalled()
    cleared()
  })

  it("finds Execute when Clear is wrapped in other markup", () => {
    const clear = setup({ nested: true })
    clear.simulate("keyDown")
    clear.simulate("click")
    expect(document.activeElement).toBe(execute)
  })

  it("still clears when there is no Execute", () => {
    const clear = setup({ withExecute: false })
    clear.simulate("keyDown")
    expect(() => clear.simulate("click")).not.toThrow()
    cleared()
  })
})
