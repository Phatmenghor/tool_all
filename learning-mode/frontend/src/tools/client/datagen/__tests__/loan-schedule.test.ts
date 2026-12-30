import { expect, it } from "vitest";
import { DG_ENGINES } from "..";

it("schedules monthly installments on the anchor day, clamped in shorter months", async () => {
  const output = await DG_ENGINES["loan-repayment-schedule-generator"]({
    text: "",
    options: { anchor: "2024-01-31", principal: 300, annualRate: 0, months: 3, format: "json" },
  });

  expect(JSON.parse((output as { text: string }).text)).toEqual([
    { installment: 1, dueDate: "2024-02-29", payment: 100, principal: 100, interest: 0, balance: 200 },
    { installment: 2, dueDate: "2024-03-31", payment: 100, principal: 100, interest: 0, balance: 100 },
    { installment: 3, dueDate: "2024-04-30", payment: 100, principal: 100, interest: 0, balance: 0 },
  ]);
});
