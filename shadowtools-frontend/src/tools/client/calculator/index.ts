/* Calculator Tools (28): every slug -> its browser engine. Loaded lazily, only on a calculator page. */
import { hp } from "../shared/decimal";
import type { ReportEngine } from "../shared/report";
import { ageCalculator, dateDifferenceCalculator, gpaGradeCalculator, timeDurationCalculator } from "./date-edu";
import {
  compoundInterestCalculator,
  discountCalculator,
  loanEmiCalculator,
  mortgageCalculator,
  profitMarginMarkupCalculator,
  roiInvestmentCalculator,
  salaryHourlyConverter,
  salesTaxVatCalculator,
  simpleInterestCalculator,
  tipBillSplitCalculator,
} from "./finance";
import {
  bmiCalculator,
  bmrCalorieCalculator,
  bodyFatCalculator,
  electricityCostCalculator,
  fuelTripCostCalculator,
  geometryAreaVolumeCalculator,
  randomNumberGenerator,
  unitConverter,
} from "./health";
import {
  averageStatisticsCalculator,
  fractionRatioCalculator,
  percentageCalculator,
  primeGcdLcmCalculator,
  quadraticEquationSolver,
  scientificCalculator,
} from "./math";

/* hp(...) = the worker's 40-digit `@cc.hp` / `localcontext(prec=40)`; the others use the 28-digit default context. */
export const CALCULATOR_ENGINES: Record<string, ReportEngine> = {
  "scientific-calculator": scientificCalculator,
  "percentage-calculator": percentageCalculator,
  "fraction-ratio-calculator": fractionRatioCalculator,
  "average-statistics-calculator": hp(averageStatisticsCalculator),
  "prime-gcd-lcm-calculator": primeGcdLcmCalculator,
  "quadratic-equation-solver": quadraticEquationSolver,
  "loan-emi-calculator": hp(loanEmiCalculator),
  "mortgage-calculator": hp(mortgageCalculator),
  "compound-interest-calculator": hp(compoundInterestCalculator),
  "simple-interest-calculator": hp(simpleInterestCalculator),
  "roi-investment-calculator": hp(roiInvestmentCalculator),
  "profit-margin-markup-calculator": hp(profitMarginMarkupCalculator),
  "discount-calculator": hp(discountCalculator),
  "sales-tax-vat-calculator": hp(salesTaxVatCalculator),
  "tip-bill-split-calculator": hp(tipBillSplitCalculator),
  "salary-hourly-converter": hp(salaryHourlyConverter),
  "age-calculator": ageCalculator,
  "date-difference-calculator": dateDifferenceCalculator,
  "time-duration-calculator": timeDurationCalculator,
  "gpa-grade-calculator": gpaGradeCalculator,
  "bmi-calculator": hp(bmiCalculator),
  "bmr-calorie-calculator": hp(bmrCalorieCalculator),
  "body-fat-calculator": hp(bodyFatCalculator),
  "unit-converter": unitConverter,
  "fuel-trip-cost-calculator": hp(fuelTripCostCalculator),
  "electricity-cost-calculator": hp(electricityCostCalculator),
  "geometry-area-volume-calculator": geometryAreaVolumeCalculator,
  "random-number-generator": randomNumberGenerator,
};
