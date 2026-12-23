/**
 * @prettier
 */
import React from "react"
import { render } from "enzyme"
import { fromJSOrdered } from "core/utils"
import LiveResponse from "core/components/live-response"
import Markdown from "core/components/providers/markdown"

// A request that could not be built has no stored request, and its error
// message can carry text from the definition (an operation id or path).
describe("LiveResponse error message sanitization", function () {
  const html = (message: string) => {
    const components = { Markdown }
    const props = {
      response: fromJSOrdered({
        error: true,
        name: "OperationNotFoundError",
        message,
        headers: {},
      }),
      specSelectors: {
        mutatedRequestFor: () => null,
        requestFor: () => null,
      },
      path: "/one",
      method: "get",
      getComponent: (c: string) => components[c as keyof typeof components],
      displayRequestDuration: true,
      getConfigs: () => ({ showMutatedRequest: false }),
    }
    return render(<LiveResponse {...props} />).html()
  }

  it("sanitizes an <img> onerror handler", function () {
    const out = html("Operation <img src=x onerror=alert(1)> not found")
    expect(out).toContain("OperationNotFoundError: Operation")
    expect(out).not.toContain("onerror")
  })

  it("sanitizes <script> elements", function () {
    const out = html("Operation <script>alert(1)</script> not found")
    expect(out).not.toContain("<script")
  })

  it("does not link to a javascript: URL", function () {
    const out = html("[x](javascript:alert(1))")
    expect(out).not.toMatch(/href=["']?javascript:/i)
  })
})
