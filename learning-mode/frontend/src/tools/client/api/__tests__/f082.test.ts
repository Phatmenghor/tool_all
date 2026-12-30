import { expect, it } from "vitest";
import { API_ENGINES } from "..";
import type { TextOut } from "../../shared/report";

const schema = JSON.stringify({ type: "integer", minimum: 0 });
it.each(["-1", "0", "1"])("json-schema-validator minimum %s", async (payload) => {
  const validate = async () =>
    (await API_ENGINES["json-schema-validator"]({
      text: schema,
      options: { payload },
    })) as TextOut;
  const first = await validate();
  expect(first.meta).toMatchObject({ valid: payload !== "-1", problems: Number(payload === "-1") });
  expect((await validate()).text).toEqual(first.text);
});

it("json-schema-generator infers a string from a megabyte value", async () => {
  const text = JSON.stringify({ body: "x".repeat(1_000_000) });
  const result = (await API_ENGINES["json-schema-generator"]({ text, options: {} })) as TextOut;
  expect(JSON.parse(result.text)).toMatchObject({
    type: "object",
    properties: { body: { type: "string" } },
    required: ["body"],
  });
});
