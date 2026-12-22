/**
 * @prettier
 */
import React, { forwardRef, useCallback } from "react"
import { Map } from "immutable"
import PropTypes from "prop-types"
import ImPropTypes from "react-immutable-proptypes"

const decodeRefName = (uri) => {
  const unescaped = uri.replace(/~1/g, "/").replace(/~0/g, "~")
  try {
    return decodeURIComponent(unescaped)
  } catch {
    return unescaped
  }
}
const getModelName = (uri) => {
  if (typeof uri === "string" && uri.includes("#/components/schemas/")) {
    return decodeRefName(uri.replace(/^.*#\/components\/schemas\//, ""))
  }
  return null
}

const Model = forwardRef(
  ({ schema, getComponent, onToggle = () => {}, specPath }, ref) => {
    const JSONSchema202012 = getComponent("JSONSchema202012")
    const name = Map.isMap(schema) ? getModelName(schema.get("$$ref")) : null

    const handleExpand = useCallback(
      (e, expanded) => {
        onToggle(name, expanded)
      },
      [name, onToggle]
    )

    return (
      <JSONSchema202012
        name={name}
        schema={Map.isMap(schema) ? schema.toJS() : schema}
        ref={ref}
        onExpand={handleExpand}
        identifier={specPath.toJS().join("_")}
      />
    )
  }
)

Model.propTypes = {
  schema: PropTypes.oneOfType([ImPropTypes.map, PropTypes.bool]).isRequired,
  getComponent: PropTypes.func.isRequired,
  onToggle: PropTypes.func,
  specPath: ImPropTypes.list.isRequired,
}

export default Model
