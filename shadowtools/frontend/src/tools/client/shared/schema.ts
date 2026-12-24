/* Configures the JSON Schema validators used by browser tool families. */
import Ajv from "ajv";
import Ajv2019 from "ajv/dist/2019";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";

export function createSchemaValidator(draft = "2020-12", allErrors = true) {
  const options = { allErrors, strict: false, ownProperties: true };
  const validator = draft === "draft-07" ? new Ajv(options) : draft === "2019-09" ? new Ajv2019(options) : new Ajv2020(options);
  addFormats(validator as never);
  return validator;
}
