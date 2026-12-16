/**
 * @prettier
 */
import { fromJS } from "immutable"

import { selectSchemas } from "core/plugins/oas31/spec-extensions/selectors"

const run = (raw: unknown, resolved: unknown) =>
  selectSchemas(
    {},
    {
      specSelectors: {
        definitions: () => fromJS(raw),
        specResolvedSubtree: () =>
          resolved === undefined ? undefined : fromJS(resolved),
      },
    }
  )

describe("oas31 spec-extensions selectors - selectSchemas", () => {
  const raw = {
    On: true,
    Off: false,
    Pet: { $ref: "#/components/schemas/Dog" },
    Dog: { type: "object", properties: { name: { type: "string" } } },
  }

  it("keeps resolved boolean schemas and resolves the others", () => {
    const resolved = {
      On: true,
      Off: false,
      Pet: { type: "object", properties: { name: { type: "string" } } },
      Dog: { type: "object", properties: { name: { type: "string" } } },
    }

    expect(run(raw, resolved)).toEqual(resolved)
  })

  it("keeps false when the raw schema is a reference that resolved to it", () => {
    expect(
      run({ Off: { $ref: "#/components/schemas/Never" } }, { Off: false })
    ).toEqual({ Off: false })
  })

  it("falls back to the raw schema where nothing was resolved", () => {
    expect(run(raw, { Dog: { type: "object" } })).toEqual({
      ...raw,
      Dog: { type: "object" },
    })
  })

  it("returns the raw schemas, booleans included, before anything is resolved", () => {
    expect(run(raw, undefined)).toEqual(raw)
  })

  it("returns no schemas when the document has none", () => {
    expect(run(undefined, undefined)).toEqual({})
  })
})
