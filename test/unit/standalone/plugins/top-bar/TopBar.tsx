/**
 * @prettier
 */
import React from "react"
import { mount } from "enzyme"
import TopBar from "standalone/plugins/top-bar/components/TopBar"

// The selectors read the live store, as in Swagger UI: a re-render passes the same object.
const setup = () => {
  let url = "/a.yaml"
  const specSelectors = { url: () => url, loadingStatus: () => "success" }
  const components = {
    Button: (props: React.ComponentProps<"button">) => <button {...props} />,
    Link: ({ children }: React.PropsWithChildren) => <a>{children}</a>,
    Logo: () => <span />,
    DarkModeToggle: () => null,
  }
  const props = {
    specSelectors,
    specActions: {},
    layoutActions: {},
    authActions: {},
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
