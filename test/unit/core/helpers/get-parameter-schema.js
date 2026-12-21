/**
 * @prettier
 */

import { fromJS, Map } from "immutable"
import getParameterSchema from "../../../../src/core/utils/get-parameter-schema"

describe("getParameterSchema", () => {
  it("should return an empty Map when given no parameters", () => {
    const result = getParameterSchema()

    expect(result.schema.toJS()).toEqual({})
    expect(result.parameterContentMediaType).toEqual(null)
  })

  it("should return an empty Map when given an empty Map", () => {
    const result = getParameterSchema(fromJS({}))

    expect(result.schema.toJS()).toEqual({})
    expect(result.parameterContentMediaType).toEqual(null)
  })

  it("should return a schema for a Swagger 2.0 query parameter", () => {
    const result = getParameterSchema(
      fromJS({
        name: "id",
        in: "query",
        description: "ID of the object to fetch",
        required: false,
        type: "array",
        items: {
          type: "string",
        },
        collectionFormat: "multi",
      })
    )

    expect(result.schema.toJS()).toEqual({
      type: "array",
      items: {
        type: "string",
      },
    })
    expect(result.parameterContentMediaType).toEqual(null)
  })

  it("should return a schema for a Swagger 2.0 body parameter", () => {
    const result = getParameterSchema(
      fromJS({
        name: "user",
        in: "body",
        description: "user to add to the system",
        required: true,
        schema: {
          type: "array",
          items: {
            type: "string",
          },
        },
      })
    )

    expect(result.schema.toJS()).toEqual({
      type: "array",
      items: {
        type: "string",
      },
    })
    expect(result.parameterContentMediaType).toEqual(null)
  })

  it("should return a schema for an OpenAPI 3.0 query parameter", () => {
    const result = getParameterSchema(
      fromJS({
        name: "id",
        in: "query",
        description: "ID of the object to fetch",
        required: false,
        schema: {
          type: "array",
          items: {
            type: "string",
          },
        },
        style: "form",
        explode: true,
      }),
      {
        isOAS3: true,
      }
    )

    expect(result.schema.toJS()).toEqual({
      type: "array",
      items: {
        type: "string",
      },
    })
    expect(result.parameterContentMediaType).toEqual(null)
  })

  it("should return a schema for an OpenAPI 3.0 query parameter with `content`", () => {
    const result = getParameterSchema(
      fromJS({
        in: "query",
        name: "coordinates",
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["lat", "long"],
              properties: {
                lat: {
                  type: "number",
                },
                long: {
                  type: "number",
                },
              },
            },
            "should-ignore/the-second-media-type": {
              type: "string",
              default: "this shouldn't be returned",
            },
          },
        },
      }),
      {
        isOAS3: true,
      }
    )

    expect(result.schema.toJS()).toEqual({
      type: "object",
      required: ["lat", "long"],
      properties: {
        lat: {
          type: "number",
        },
        long: {
          type: "number",
        },
      },
    })
    expect(result.parameterContentMediaType).toEqual(`application/json`)
  })

  describe("OpenAPI 3.1 boolean schemas", () => {
    const param = (extra) => fromJS({ name: "anything", in: "query", ...extra })

    it.each([
      ["schema: true", { schema: true }, null],
      ["schema: false", { schema: false }, null],
      [
        "content schema: true",
        { content: { "application/json": { schema: true } } },
        "application/json",
      ],
      [
        "content schema: false",
        { content: { "application/json": { schema: false } } },
        "application/json",
      ],
    ])("should return an empty Map for %s", (_, extra, mediaType) => {
      const result = getParameterSchema(param(extra), { isOAS3: true })

      expect(Map.isMap(result.schema)).toBe(true)
      expect(result.schema.size).toBe(0)
      expect(result.parameterContentMediaType).toEqual(mediaType)
    })
  })
})
