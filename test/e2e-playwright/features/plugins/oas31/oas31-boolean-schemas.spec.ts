/**
 * @prettier
 */
import { test, expect } from "../../../support/fixtures"

for (const version of ["31", "32"]) {
  for (const depth of [1, 2, 5]) {
    test(`OpenAPI 3.${version[1]} renders boolean schemas with defaultModelsExpandDepth=${depth}`, async ({
      page,
      schemaUi,
    }) => {
      await page.goto(
        `/?url=/documents/features/oas${version}-boolean-schemas.yaml&defaultModelsExpandDepth=${depth}`
      )

      await expect(page.getByText("Could not render")).toHaveCount(0)
      await expect(schemaUi.modelsSection()).toBeVisible()
      await expect(
        schemaUi.title().filter({ hasText: "Anything" })
      ).toBeVisible()
      await expect(
        schemaUi.title().filter({ hasText: "Nothing" })
      ).toBeVisible()

      // the other schemas of the document still resolve their $refs
      if (depth > 1) {
        // Owner and Pet, which is a $ref to Owner
        await expect(
          schemaUi.property().filter({ hasText: "email" })
        ).toHaveCount(2)
      }
    })
  }
}
