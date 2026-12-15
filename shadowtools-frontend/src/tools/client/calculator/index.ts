/* Curated Calculator Tools (10): slug -> browser engine. */
import { hp } from "../shared/decimal";
import type { ReportEngine } from "../shared/report";
import { ageCalculator } from "./date-edu";
import {
  compoundInterestCalculator,
  discountCalculator,
  loanEmiCalculator,
  mortgageCalculator,
  salesTaxVatCalculator,
  tipBillSplitCalculator,
} from "./finance";
import { bmiCalculator } from "./health";
import { percentageCalculator, scientificCalculator } from "./math";

export const CALCULATOR_ENGINES: Record<string, ReportEngine> = {
  "scientific-calculator": scientificCalculator,
  "percentage-calculator": percentageCalculator,
  "loan-emi-calculator": hp(loanEmiCalculator),
  "mortgage-calculator": hp(mortgageCalculator),
  "compound-interest-calculator": compoundInterestCalculator,
  "discount-calculator": discountCalculator,
  "sales-tax-vat-calculator": salesTaxVatCalculator,
  "tip-bill-split-calculator": tipBillSplitCalculator,
  "age-calculator": ageCalculator,
  "bmi-calculator": hp(bmiCalculator),
};
