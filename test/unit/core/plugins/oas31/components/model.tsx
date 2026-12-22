/**
 * @prettier
 */
import React from "react"
import { mount } from "enzyme"
import { List, fromJS } from "immutable"
import Model from "core/plugins/oas31/components/model/model"

describe("<Model/> (oas31)", function () {
  const specPath = List([
    "paths",
    "/true",
    "post",
    "requestBody",
    "content",
    "application/json",
    "schema",
  ])
  let received: Record<string, unknown>[]

  const JSONSchema202012 = React.forwardRef<
    HTMLDivElement,
    Record<string, unknown>
  >((props, ref) => {
    received.push(props)
    return <div className="stub" ref={ref} />
  })

  const requiredProps = {
    getComponent: () => JSONSchema202012,
    specPath,
  }

  beforeEach(() => {
    received = []
  })

  for (const schema of [true, false]) {
    it(`passes schema: ${schema} through`, () => {
      mount(<Model {...requiredProps} schema={schema as never} />)

      expect(received).toHaveLength(1)
      expect(received[0].schema).toBe(schema)
      expect(received[0].name).toBeNull()
    })
  }

  it("gives the name and plain schema of a Map with a $$ref", () => {
    mount(
      <Model
        {...requiredProps}
        schema={fromJS({ $$ref: "#/components/schemas/Pet", type: "object" })}
      />
    )

    expect(received[0].name).toBe("Pet")
    expect(received[0].schema).toEqual({
      $$ref: "#/components/schemas/Pet",
      type: "object",
    })
  })
})
