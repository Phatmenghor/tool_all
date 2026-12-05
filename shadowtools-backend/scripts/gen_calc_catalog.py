#!/usr/bin/env python3
"""Generates shadowtools-backend/src/main/resources/catalog/calculator-tools.json (28 tools, en + kh).

Calculator Tools: maths (scientific, percentage, fractions, statistics, primes, quadratic), money (loans, mortgage, interest, ROI, margin, discount, tax, tips, salary),
dates and school (age, date gaps, durations, GPA) and health / everyday (BMI, calories, body fat, units, fuel, electricity, shapes, random numbers). Everything runs on the server
with the Python standard library only (ast, math, decimal, fractions, statistics, datetime, secrets): no network, no AI, no files.
Usage: python3 gen_calc_catalog.py <destination.json>"""
import json
import sys

BIG = 1_000_000_000_000_000


def sel(name, label, default, choices, help=None):
    o = {"name": name, "label": label, "type": "select", "default": default, "options": [{"value": v, "label": l} for v, l in choices]}
    if help:
        o["help"] = help
    return o


def num(name, label, default, lo=0, hi=BIG, required=False, help=None, placeholder=None):
    o = {"name": name, "label": label, "type": "number", "min": lo, "max": hi}
    if default is not None:
        o["default"] = default
    if required:
        o["required"] = True
    if placeholder:
        o["placeholder"] = placeholder
    if help:
        o["help"] = help
    return o


def boolean(name, label, default=False, help=None):
    o = {"name": name, "label": label, "type": "boolean", "default": default}
    if help:
        o["help"] = help
    return o


def text(name, label, required=False, default=None, placeholder=None, example=None, help=None):
    o = {"name": name, "label": label, "type": "text", "required": required}
    if default is not None:
        o["default"] = default
    if placeholder:
        o["placeholder"] = placeholder
    if example is not None:
        o["example"] = example
    if help:
        o["help"] = help
    return o


def area(name, label, placeholder, example, required=True, rows=6, help=None):
    o = {"name": name, "label": label, "type": "textarea", "required": required, "placeholder": placeholder, "example": example, "rows": rows}
    if help:
        o["help"] = help
    return o


def date_text(name, label, example, required=False, default=None, help=None):
    return text(name, label, required=required, default=default, placeholder="YYYY-MM-DD", example=example, help=help or "Write the date as year-month-day, for example 2026-12-31.")


TERM_UNIT = lambda: sel("termUnit", "Term is in", "years", [("years", "Years"), ("months", "Months")])
LIM = {
    "math": "Numbers up to 1,000,000,000,000,000 are accepted. Answers are exact for whole numbers and fractions; decimals are shown to about 12 digits. Letters, NaN and Infinity are refused with a clear message.",
    "money": "Money is worked out with exact decimal maths and rounded half-up to 2 places. Results are estimates for planning, not a bank offer or financial advice. Terms are limited to 100 years (1,200 payments).",
    "date": "Dates must be real calendar dates written as YYYY-MM-DD (years 1 to 9999). The calendar used is the Gregorian one. Results are for general use, not legal deadlines.",
    "health": "These results are estimates for general information. They are not medical advice, so ask a doctor or dietitian before you change your diet or training. Values outside human or physical ranges are refused.",
}
T = []


def add(slug, group, en, kh, den, dkh, options, limits=None):
    T.append(dict(slug=slug, group=group, en=en, kh=kh, den=den, dkh=dkh, options=options, limits=limits))


# ===================================================================================================== 1. maths (6)
add("scientific-calculator", "math", "Scientific Calculator", "ម៉ាស៊ីនគិតលេខវិទ្យាសាស្ត្រ",
    "Type a calculation such as (12 + 8) * 3 / 4 or sqrt(144) + 2^10 and get the answer. It knows sin, cos, tan, logs, powers, roots, factorials, pi and e.",
    "វាយប្រមាណវិធីដូចជា (12 + 8) * 3 / 4 ឬ sqrt(144) + 2^10 ហើយទទួលបានចម្លើយ។ វាស្គាល់ sin, cos, tan, លោការីត ស្វ័យគុណ ឬស ហ្វាក់តូរីយ៉ែល pi និង e។",
    [text("expression", "Calculation", required=True, default="(12 + 8) * 3 / 4", placeholder="(12 + 8) * 3 / 4", example="sqrt(144) + 2^10 / 4",
          help="Use + - * / ^ % and brackets. Functions: sin cos tan asin acos atan sinh cosh tanh sqrt cbrt exp ln log log10 log2 abs floor ceil round fact comb perm gcd lcm min max pow hypot. Constants: pi e tau."),
     sel("angle", "Angles are in", "deg", [("deg", "Degrees"), ("rad", "Radians")])],
    "Only numbers, the listed functions and the constants pi, e and tau are allowed. Nothing you type is ever run as code. Very large powers, long or deeply nested expressions are refused. A comma separates function arguments, so type 1000 and not 1,000.")
add("percentage-calculator", "math", "Percentage Calculator", "ម៉ាស៊ីនគិតភាគរយ",
    "Work out a percent of a number, what percent one number is of another, a percent change, or a price after a percent increase or decrease.",
    "គណនាភាគរយនៃចំនួនមួយ ចំនួនមួយជាប៉ុន្មានភាគរយនៃចំនួនមួយទៀត ការប្តូរភាគរយ ឬតម្លៃក្រោយបង្កើន ឬបន្ថយភាគរយ។",
    [sel("mode", "What do you want to know?", "percentOf", [("percentOf", "A % of a number (A% of B)"), ("whatPercent", "A is what % of B"), ("change", "% change from A to B"),
                                                           ("increase", "B increased by A%"), ("decrease", "B decreased by A%"), ("reverse", "A is B% of what number")]),
     num("valueA", "First number (A)", 15, -BIG, BIG, True), num("valueB", "Second number (B)", 200, -BIG, BIG, True)],
    "You cannot divide by 0: the second number cannot be 0 for 'what percent', and the first cannot be 0 for 'percent change'.")
add("fraction-ratio-calculator", "math", "Fraction & Ratio Calculator", "ម៉ាស៊ីនគិតប្រភាគ និងសមាមាត្រ",
    "Add, subtract, multiply and divide fractions, simplify them, switch between fractions and decimals, and simplify or split a ratio.",
    "បូក ដក គុណ ចែកប្រភាគ សម្រួលប្រភាគ ប្តូររវាងប្រភាគ និងទសភាគ ព្រមទាំងសម្រួល ឬបែងចែកតាមសមាមាត្រ។",
    [sel("mode", "What to do", "add", [("add", "Add two fractions"), ("subtract", "Subtract"), ("multiply", "Multiply"), ("divide", "Divide"), ("simplify", "Simplify a fraction"),
                                       ("toDecimal", "Fraction to decimal"), ("fromDecimal", "Decimal to fraction"), ("ratioSimplify", "Simplify a ratio"), ("ratioSplit", "Split a total by a ratio")]),
     text("fractionA", "First fraction", default="3/4", placeholder="3/4 or 1 1/2", help="Write 3/4, a mixed number such as 1 1/2, a whole number or a decimal."),
     text("fractionB", "Second fraction", default="1/2", placeholder="1/2"), text("decimal", "Decimal (for decimal to fraction)", default="0.125", placeholder="0.125"),
     text("ratio", "Ratio", default="12:18:30", placeholder="12:18:30", help="Two to ten numbers separated by a colon."),
     num("total", "Total to split (for a ratio)", 100, 0, BIG)],
    "A fraction can have up to 30 digits in each part. A denominator of 0 is refused. Repeating decimals are shown in brackets, for example 0.(3).")
add("average-statistics-calculator", "math", "Average & Statistics Calculator", "ម៉ាស៊ីនគិតមធ្យម និងស្ថិតិ",
    "Paste a list of numbers and get the mean, median, mode, range, standard deviation, variance, quartiles and a frequency table.",
    "បិទភ្ជាប់បញ្ជីលេខ ហើយទទួលបានមធ្យម មេដ្យាន ម៉ូដ ជួរ គម្លាតស្តង់ដារ វ៉ារ្យង់ កាទីល និងតារាងប្រេកង់។",
    [area("numbers", "Numbers", "12, 15, 15, 18, 22", "12, 15, 15, 18, 22, 25, 30, 30, 41", help="Separate numbers with commas, spaces or new lines. Up to 10,000 numbers.")],
    "Up to 10,000 numbers. The geometric and harmonic means need every number to be above 0. The sample statistics need at least 2 numbers.")
add("prime-gcd-lcm-calculator", "math", "Prime, GCD & LCM Calculator", "ម៉ាស៊ីនគិតចំនួនបឺម តួចែករួម និងពហុគុណរួម",
    "Check if a number is prime, split it into prime factors, find the greatest common divisor and least common multiple, list primes, or list all divisors.",
    "ពិនិត្យថាចំនួនមួយជាចំនួនបឺមឬអត់ ញែកជាកត្តាបឺម រកតួចែករួមធំបំផុត និងពហុគុណរួមតូចបំផុត រាយចំនួនបឺម ឬរាយតួចែកទាំងអស់។",
    [sel("mode", "What to do", "primeCheck", [("primeCheck", "Is it prime? (and the next prime)"), ("factorize", "Prime factors"), ("gcdLcm", "GCD and LCM of several numbers"),
                                              ("primesUpTo", "List the primes up to a number"), ("divisors", "All divisors")]),
     text("number", "Number", default="360", placeholder="360", help="A whole number. Prime checks and factors work up to 1,000,000,000,000,000,000; divisors up to 1,000,000,000,000; the prime list up to 1,000,000."),
     text("numbers", "Numbers for GCD and LCM", default="12 18 30", placeholder="12 18 30", help="Two to twenty whole numbers separated by spaces or commas.")],
    "Whole numbers only. Factoring is stopped after a few seconds for very hard numbers so the tool never hangs. The prime list shows the first 2,000 primes.")
add("quadratic-equation-solver", "math", "Quadratic Equation Solver", "ម៉ាស៊ីនដោះស្រាយសមីការដឺក្រេទី២",
    "Solve ax² + bx + c = 0. You get both roots (real or complex), the discriminant, the vertex and the axis of symmetry.",
    "ដោះស្រាយ ax² + bx + c = 0។ អ្នកទទួលបានឫសទាំងពីរ (ពិត ឬកុំផ្លិច) ឌីស្គ្រីមីណង់ ចំណុចកំពូល និងអ័ក្សស៊ីមេទ្រី។",
    [num("a", "a (the number with x²)", 1, -BIG, BIG, True, help="It cannot be 0."), num("b", "b (the number with x)", -3, -BIG, BIG), num("c", "c (the plain number)", 2, -BIG, BIG)],
    "a cannot be 0. Roots are shown to 10 decimal places. Complex roots are written like -1 + 2i.")

# ===================================================================================================== 2. money (10)
add("loan-emi-calculator", "money", "Loan EMI Calculator", "ម៉ាស៊ីនគិតការបង់ប្រាក់កម្ចីប្រចាំខែ (EMI)",
    "Find your monthly loan payment, the total interest and the full repayment schedule. Add an extra monthly payment to see how much interest and time you save.",
    "រកការបង់ប្រចាំខែនៃកម្ចី ការប្រាក់សរុប និងតារាងបង់សងពេញលេញ។ បន្ថែមការបង់បន្ថែមប្រចាំខែ ដើម្បីមើលថាសន្សំការប្រាក់ និងពេលវេលាបានប៉ុន្មាន។",
    [num("principal", "Loan amount", 100000, 0, BIG, True), num("annualRate", "Yearly interest rate (%)", 8.5, 0, 100, True), num("term", "Loan term", 5, 0, 1200, True), TERM_UNIT(),
     num("extraPayment", "Extra payment each month", 0, 0, BIG), sel("scheduleView", "Schedule", "yearly", [("yearly", "Year by year"), ("monthly", "Month by month")])],
    LIM["money"])
add("mortgage-calculator", "money", "Mortgage Calculator", "ម៉ាស៊ីនគិតកម្ចីទិញផ្ទះ",
    "Estimate your monthly home loan payment with down payment, property tax, insurance, HOA and PMI, plus the total interest and a yearly schedule.",
    "ប៉ាន់ស្មានការបង់ប្រចាំខែនៃកម្ចីទិញផ្ទះ រួមទាំងប្រាក់កក់ ពន្ធទ្រព្យសម្បត្តិ ធានារ៉ាប់រង HOA និង PMI ព្រមទាំងការប្រាក់សរុប និងតារាងប្រចាំឆ្នាំ។",
    [num("homePrice", "Home price", 400000, 0, BIG, True), sel("downPaymentType", "Down payment is a", "percent", [("percent", "Percent of the price"), ("amount", "Money amount")]),
     num("downPayment", "Down payment", 20, 0, BIG), num("annualRate", "Yearly interest rate (%)", 6.5, 0, 100, True), num("term", "Loan term (years)", 30, 0, 100, True),
     num("propertyTaxYearly", "Property tax each year", 0, 0, BIG), num("insuranceYearly", "Home insurance each year", 0, 0, BIG), num("hoaMonthly", "HOA fee each month", 0, 0, BIG),
     num("pmiRate", "PMI rate each year (%)", 0, 0, 10, help="Charged only when you borrow more than 80% of the price.")],
    LIM["money"])
add("compound-interest-calculator", "money", "Compound Interest Calculator", "ម៉ាស៊ីនគិតការប្រាក់ផ្សំ",
    "See how savings or an investment grow with compound interest, with optional monthly deposits. You get the final value, the interest earned and a year-by-year table.",
    "មើលពីរបៀបដែលប្រាក់សន្សំ ឬការវិនិយោគរីកចម្រើនដោយការប្រាក់ផ្សំ ជាមួយការដាក់ប្រចាំខែជាជម្រើស។ អ្នកទទួលបានតម្លៃចុងក្រោយ ការប្រាក់ដែលទទួលបាន និងតារាងប្រចាំឆ្នាំ។",
    [num("principal", "Starting amount", 10000, 0, BIG), num("monthlyContribution", "Deposit each month", 200, 0, BIG), num("annualRate", "Yearly interest rate (%)", 7, 0, 100, True),
     num("years", "Years", 10, 0, 100, True), sel("compounding", "Interest is added", "monthly", [("daily", "Daily"), ("weekly", "Weekly"), ("monthly", "Monthly"), ("quarterly", "Every 3 months"),
                                                                                              ("semiannually", "Twice a year"), ("annually", "Once a year")]),
     sel("contributionTiming", "Deposits are made", "end", [("end", "At the end of each month"), ("start", "At the start of each month")])],
    LIM["money"] + " Returns are not guaranteed.")
add("simple-interest-calculator", "money", "Simple Interest Calculator", "ម៉ាស៊ីនគិតការប្រាក់សាមញ្ញ",
    "Work out simple interest and the total amount for any time in years, months or days, with a year-by-year table.",
    "គណនាការប្រាក់សាមញ្ញ និងចំនួនសរុបសម្រាប់រយៈពេលជាឆ្នាំ ខែ ឬថ្ងៃ ជាមួយតារាងប្រចាំឆ្នាំ។",
    [num("principal", "Amount", 5000, 0, BIG, True), num("annualRate", "Yearly interest rate (%)", 6, 0, 1000, True), num("time", "Time", 3, 0, 100000, True),
     sel("timeUnit", "Time is in", "years", [("years", "Years"), ("months", "Months"), ("days", "Days")])], LIM["money"])
add("roi-investment-calculator", "money", "ROI Investment Calculator", "ម៉ាស៊ីនគិតផលចំណេញពីការវិនិយោគ (ROI)",
    "Find the profit, return on investment (ROI) and yearly return of an investment from what you put in and what it is worth now.",
    "រកប្រាក់ចំណេញ ផលចំណេញពីការវិនិយោគ (ROI) និងផលចំណេញប្រចាំឆ្នាំ ពីអ្វីដែលអ្នកដាក់ចូល និងតម្លៃបច្ចុប្បន្ន។",
    [num("initialInvestment", "Amount invested", 10000, 0, BIG, True), num("extraCosts", "Extra costs (fees, repairs)", 0, 0, BIG), num("finalValue", "Final value", 15000, 0, BIG, True),
     num("years", "Years held (optional)", 3, 0, 200, help="Used to work out the return per year.")], LIM["money"] + " Past results do not promise future returns.")
add("profit-margin-markup-calculator", "money", "Profit Margin & Markup Calculator", "ម៉ាស៊ីនគិតរឹមចំណេញ និងការបូកតម្លៃ",
    "Work out profit, margin and markup from cost and price, or find the selling price or cost you need to reach a margin or markup.",
    "គណនាប្រាក់ចំណេញ រឹមចំណេញ និងការបូកតម្លៃ ពីតម្លៃដើម និងតម្លៃលក់ ឬរកតម្លៃលក់ ឬតម្លៃដើមដែលត្រូវការ ដើម្បីឈានដល់រឹម ឬការបូកតម្លៃដែលចង់បាន។",
    [sel("mode", "What do you know?", "fromCostPrice", [("fromCostPrice", "Cost and selling price"), ("fromCostMargin", "Cost and the margin I want"), ("fromCostMarkup", "Cost and the markup I want"),
                                                        ("fromPriceMargin", "Selling price and the margin I want")]),
     num("cost", "Cost", 60, 0, BIG), num("sellingPrice", "Selling price", 100, 0, BIG), num("marginPercent", "Profit margin (%)", 40, 0, 99.99), num("markupPercent", "Markup (%)", 50, 0, 100000)],
    LIM["money"] + " Margin is profit divided by the selling price; markup is profit divided by the cost.")
add("discount-calculator", "money", "Discount Calculator", "ម៉ាស៊ីនគិតការបញ្ចុះតម្លៃ",
    "Find the sale price and how much you save after a discount, with an optional second discount and tax.",
    "រកតម្លៃលក់ និងចំនួនទឹកប្រាក់ដែលសន្សំបានក្រោយការបញ្ចុះតម្លៃ ជាមួយការបញ្ចុះតម្លៃទីពីរ និងពន្ធតាមជម្រើស។",
    [num("originalPrice", "Original price", 200, 0, BIG, True), num("discountPercent", "Discount (%)", 25, 0, 100, True), num("extraDiscountPercent", "Extra discount on top (%)", 0, 0, 100),
     num("taxPercent", "Tax added after the discount (%)", 0, 0, 100)], LIM["money"])
add("sales-tax-vat-calculator", "money", "Sales Tax & VAT Calculator", "ម៉ាស៊ីនគិតពន្ធលក់ និងអាករលើតម្លៃបន្ថែម (VAT)",
    "Add sales tax or VAT to a price, or take it out of a price that already includes it, and see the tax amount.",
    "បន្ថែមពន្ធលក់ ឬ VAT លើតម្លៃ ឬដកវាចេញពីតម្លៃដែលរួមបញ្ចូលរួចហើយ ហើយមើលចំនួនពន្ធ។",
    [sel("mode", "What to do", "add", [("add", "Add tax to the price"), ("remove", "Take tax out of the price")]), num("amount", "Amount", 100, 0, BIG, True),
     num("ratePercent", "Tax rate (%)", 10, 0, 100, True)], LIM["money"] + " Check the tax rule for your country.")
add("tip-bill-split-calculator", "money", "Tip & Bill Split Calculator", "ម៉ាស៊ីនគិតប្រាក់ថែម និងបែងចែកវិក្កយបត្រ",
    "Add a tip to a bill and split the total between friends. You can round each share up to a whole amount.",
    "បន្ថែមប្រាក់ថែមលើវិក្កយបត្រ ហើយបែងចែកចំនួនសរុបរវាងមិត្តភក្តិ។ អ្នកអាចបង្គត់ចំណែកនីមួយៗឡើងទៅជាចំនួនគត់។",
    [num("bill", "Bill amount", 120, 0, BIG, True), num("tipPercent", "Tip (%)", 15, 0, 100), num("people", "Number of people", 4, 1, 1000),
     sel("roundPerPerson", "Round each share", "none", [("none", "Do not round"), ("up", "Up to the next whole amount"), ("nearest", "To the nearest whole amount")])], LIM["money"])
add("salary-hourly-converter", "money", "Salary & Hourly Pay Converter", "ម៉ាស៊ីនបម្លែងប្រាក់ខែ និងប្រាក់ម៉ោង",
    "Convert pay between hourly, daily, weekly, every two weeks, monthly and yearly, using your own working hours.",
    "បម្លែងប្រាក់ឈ្នួលរវាងម៉ោង ថ្ងៃ សប្តាហ៍ រៀងរាល់ពីរសប្តាហ៍ ខែ និងឆ្នាំ ដោយប្រើម៉ោងធ្វើការរបស់អ្នក។",
    [num("amount", "Pay amount", 25, 0, BIG, True), sel("from", "That amount is paid", "hourly", [("hourly", "Per hour"), ("daily", "Per day"), ("weekly", "Per week"), ("monthly", "Per month"), ("yearly", "Per year")]),
     num("hoursPerWeek", "Hours worked each week", 40, 1, 168), num("daysPerWeek", "Days worked each week", 5, 1, 7), num("weeksPerYear", "Paid weeks each year", 52, 1, 52)],
    LIM["money"] + " Amounts are before tax.")

# ===================================================================================================== 3. dates and school (4)
add("age-calculator", "date", "Age Calculator", "ម៉ាស៊ីនគិតអាយុ",
    "Find an exact age in years, months and days, the total days lived, the weekday you were born and the days until the next birthday.",
    "រកអាយុពិតប្រាកដជាឆ្នាំ ខែ ថ្ងៃ ចំនួនថ្ងៃសរុបដែលបានរស់ ថ្ងៃនៃសប្តាហ៍ដែលកើត និងចំនួនថ្ងៃរហូតដល់ថ្ងៃកំណើតបន្ទាប់។",
    [date_text("birthDate", "Date of birth", "1995-08-20", True, "1995-08-20"), date_text("onDate", "Age on this date (empty means today)", "2026-12-31", help="Leave empty to use today.")], LIM["date"])
add("date-difference-calculator", "date", "Date Difference Calculator", "ម៉ាស៊ីនគិតចម្ងាយរវាងកាលបរិច្ឆេទ",
    "Count the years, months, days and working days between two dates, or add or subtract time from a date to find a new date.",
    "រាប់ឆ្នាំ ខែ ថ្ងៃ និងថ្ងៃធ្វើការរវាងកាលបរិច្ឆេទពីរ ឬបូក ឬដកពេលវេលាពីកាលបរិច្ឆេទ ដើម្បីរកកាលបរិច្ឆេទថ្មី។",
    [sel("mode", "What to do", "difference", [("difference", "Time between two dates"), ("add", "Add time to a date"), ("subtract", "Subtract time from a date")]),
     date_text("startDate", "Start date", "2026-01-01", True, "2026-01-01"), date_text("endDate", "End date (for the time between)", "2026-12-31", default="2026-12-31"),
     num("years", "Years (to add or subtract)", 0, 0, 9999), num("months", "Months", 0, 0, 99999), num("weeks", "Weeks", 0, 0, 999999), num("days", "Days", 0, 0, 9999999)],
    LIM["date"] + " Working days count Monday to Friday and do not know public holidays.")
add("time-duration-calculator", "date", "Time Duration Calculator", "ម៉ាស៊ីនគិតរយៈពេល",
    "Find the hours between a start and end time (even past midnight, with a break), or add up a list of durations such as 1:30 and 2h 15m.",
    "រកម៉ោងរវាងពេលចាប់ផ្តើម និងពេលបញ្ចប់ (សូម្បីតែហួសពាក់កណ្តាលអធ្រាត្រ ជាមួយការសម្រាក) ឬបូករយៈពេលជាបញ្ជី ដូចជា 1:30 និង 2h 15m។",
    [sel("mode", "What to do", "between", [("between", "Time between two clock times"), ("sum", "Add up a list of durations")]),
     text("startTime", "Start time", default="09:00", placeholder="09:00", help="24-hour like 17:45, or 5:45 PM."), text("endTime", "End time", default="17:30", placeholder="17:30"),
     num("breakMinutes", "Break (minutes)", 30, 0, 1440), area("durations", "Durations (one per line)", "1:30\n2h 15m\n45m", "1:30\n2h 15m\n45m\n30s", False, 5, help="Use 1:30, 2:15:30, 1h 30m, 90m or 45s. Up to 500 lines.")],
    "Times are on a 24-hour clock. If the end is earlier than the start, it is taken as the next day. Up to 500 durations can be added at once.")
add("gpa-grade-calculator", "date", "GPA & Grade Calculator", "ម៉ាស៊ីនគិតពិន្ទុ GPA និងនិទ្ទេស",
    "Work out your semester GPA from courses, grades and credits, and your running GPA with your earlier results.",
    "គណនា GPA ឆមាសរបស់អ្នកពីមុខវិជ្ជា និទ្ទេស និងក្រេឌីត និង GPA បន្តរបស់អ្នកជាមួយលទ្ធផលមុនៗ។",
    [sel("scale", "Grade scale", "4.0plusminus", [("4.0plusminus", "4.0 scale with + and -"), ("4.0plain", "4.0 scale, letters only"), ("5.0", "5.0 scale (A to F)"), ("percent", "Percent scores (0 to 100)")]),
     area("courses", "Courses (one per line)", "Math, A, 3", "Math, A, 3\nEnglish, B+, 4\nArt, C, 2\nScience, A-, 3", True, 6, help="Write Name, Grade, Credits on each line. With percent scores write the number, for example Math, 91, 3."),
     num("previousGpa", "Your GPA so far (optional)", None, 0, 5), num("previousCredits", "Credits so far (optional)", None, 0, 10000)],
    "Up to 200 courses. Each line needs a name, a grade and the credits. Schools use different scales, so check yours before you rely on the result.")

# ===================================================================================================== 4. health, everyday, units, shapes (8)
UNITS = lambda: sel("units", "Units", "metric", [("metric", "Metric (kg, cm)"), ("imperial", "Imperial (lb, feet and inches)")])
HEIGHT = lambda: [num("height", "Height (cm, for metric)", 175, 0, 300), num("heightFeet", "Height: feet (for imperial)", 5, 0, 9), num("heightInches", "Height: inches (for imperial)", 9, 0, 120)]
add("bmi-calculator", "health", "BMI Calculator", "ម៉ាស៊ីនគិតសន្ទស្សន៍ម៉ាសរាងកាយ (BMI)",
    "Work out your body mass index from weight and height, see the category, your healthy weight range and how far you are from it.",
    "គណនាសន្ទស្សន៍ម៉ាសរាងកាយរបស់អ្នកពីទម្ងន់ និងកម្ពស់ មើលប្រភេទ ជួរទម្ងន់ដែលមានសុខភាពល្អ និងចម្ងាយពីវា។",
    [UNITS(), num("weight", "Weight (kg, or lb for imperial)", 70, 0, 1500, True)] + HEIGHT() + [sel("standard", "Categories", "who", [("who", "WHO (international)"), ("asian", "Asian-Pacific (lower limits)")])], LIM["health"])
add("bmr-calorie-calculator", "health", "BMR & Calorie Calculator", "ម៉ាស៊ីនគិត BMR និងកាឡូរីប្រចាំថ្ងៃ",
    "Estimate the calories your body burns at rest (BMR) and the calories you need each day to lose, keep or gain weight.",
    "ប៉ាន់ស្មានកាឡូរីដែលរាងកាយដុតនៅពេលសម្រាក (BMR) និងកាឡូរីដែលអ្នកត្រូវការរាល់ថ្ងៃ ដើម្បីបន្ថយ រក្សា ឬបង្កើនទម្ងន់។",
    [UNITS(), sel("sex", "Sex used in the formula", "male", [("male", "Male"), ("female", "Female")]), num("age", "Age (years)", 30, 15, 100, True),
     num("weight", "Weight (kg, or lb for imperial)", 70, 0, 1500, True)] + HEIGHT() + [sel("formula", "Formula", "mifflin", [("mifflin", "Mifflin-St Jeor (recommended)"), ("harris", "Revised Harris-Benedict")]),
     sel("activity", "How active are you?", "light", [("sedentary", "Little or no exercise"), ("light", "Light exercise 1-3 days a week"), ("moderate", "Moderate exercise 3-5 days a week"),
                                                      ("active", "Hard exercise 6-7 days a week"), ("veryActive", "Very hard exercise or a physical job")])], LIM["health"])
add("body-fat-calculator", "health", "Body Fat Calculator", "ម៉ាស៊ីនគិតអត្រាខ្លាញ់ក្នុងរាងកាយ",
    "Estimate your body fat percentage from tape measurements (US Navy method) or from your BMI, with fat mass and lean mass.",
    "ប៉ាន់ស្មានភាគរយខ្លាញ់ក្នុងរាងកាយពីការវាស់ដោយខ្សែ (វិធីសាស្ត្រកងទ័ពជើងទឹកអាមេរិក) ឬពី BMI ព្រមទាំងម៉ាសខ្លាញ់ និងម៉ាសសាច់។",
    [sel("method", "Method", "navy", [("navy", "US Navy tape measure"), ("bmi", "From BMI and age")]), sel("sex", "Sex used in the formula", "male", [("male", "Male"), ("female", "Female")]),
     sel("units", "Units", "metric", [("metric", "Metric (cm, kg)"), ("imperial", "Imperial (inches, lb)")]),
     num("height", "Height (cm, or inches)", 175, 0, 300, True), num("neck", "Neck (cm, or inches)", 38, 0, 300), num("waist", "Waist at the navel (cm, or inches)", 85, 0, 300),
     num("hip", "Hips at the widest (cm, or inches; women)", 95, 0, 300), num("weight", "Weight (kg, or lb)", 70, 0, 1500, help="Optional with the tape method; needed for fat and lean mass."),
     num("age", "Age (for the BMI method)", 30, 15, 100)], LIM["health"] + " The BMI method is rougher than the tape method.")
add("unit-converter", "health", "Unit Converter", "ម៉ាស៊ីនបម្លែងឯកតា",
    "Convert length, mass, volume, area, speed, time, data, energy, pressure and temperature, and see the answer in every unit of that kind.",
    "បម្លែងប្រវែង ម៉ាស មាឌ ក្រឡាផ្ទៃ ល្បឿន ពេលវេលា ទិន្នន័យ ថាមពល សម្ពាធ និងសីតុណ្ហភាព ហើយមើលចម្លើយក្នុងឯកតាទាំងអស់នៃប្រភេទនោះ។",
    [sel("category", "Kind of unit", "length", [("length", "Length"), ("mass", "Mass / weight"), ("volume", "Volume"), ("area", "Area"), ("speed", "Speed"), ("time", "Time"), ("data", "Data size"),
                                                ("energy", "Energy"), ("pressure", "Pressure"), ("temperature", "Temperature")]),
     num("value", "Value", 1, -BIG, BIG, True), text("fromUnit", "From unit", placeholder="km", help="Length: mm cm m km in ft yd mi. Mass: mg g kg t oz lb st. Volume: ml l m3 tsp tbsp floz cup pt qt gal. Area: m2 ha km2 ft2 acre. Speed: mps kph mph knot. Time: ms s min h day week month year. Data: bit B KB MB GB TB KiB MiB GiB. Energy: J kJ cal kcal Wh kWh BTU. Pressure: Pa kPa bar psi atm mmHg. Temperature: C F K. Full names such as miles or kilograms work too. Leave empty to use a common pair."),
     text("toUnit", "To unit", placeholder="mi")],
    "Time uses an average month (30.44 days) and year (365.24 days). Data uses 1 KB = 1,000 bytes and 1 KiB = 1,024 bytes. Temperatures below absolute zero are refused. Answers are shown to about 10 decimals.")
add("fuel-trip-cost-calculator", "health", "Fuel & Trip Cost Calculator", "ម៉ាស៊ីនគិតថ្លៃប្រេងសម្រាប់ដំណើរ",
    "Work out how much fuel and money a trip needs from the distance, your car's fuel use and the fuel price, and split it between passengers.",
    "គណនាថាដំណើរមួយត្រូវការប្រេង និងលុយប៉ុន្មាន ពីចម្ងាយ ការប្រើប្រេងរបស់ឡាន និងតម្លៃប្រេង ហើយបែងចែករវាងអ្នកដំណើរ។",
    [num("distance", "Distance", 300, 0, 1000000, True), sel("distanceUnit", "Distance is in", "km", [("km", "Kilometers"), ("mi", "Miles")]),
     num("efficiency", "Fuel use of the car", 7.5, 0, 1000, True), sel("efficiencyUnit", "Fuel use is given as", "l100km", [("l100km", "Liters per 100 km"), ("kmpl", "Kilometers per liter"), ("mpg", "Miles per US gallon")]),
     num("fuelPrice", "Fuel price", 1.5, 0, BIG, True), sel("priceUnit", "Price is per", "liter", [("liter", "Liter"), ("gallon", "US gallon")]),
     boolean("roundTrip", "Count the way back too"), num("passengers", "People sharing the cost", 1, 1, 100)], LIM["money"] + " Real fuel use changes with speed, load and traffic.")
add("electricity-cost-calculator", "health", "Electricity Cost Calculator", "ម៉ាស៊ីនគិតថ្លៃអគ្គិសនី",
    "Find out what an appliance costs to run per hour, day, month and year from its power, hours of use and your price per kWh.",
    "ដឹងថាឧបករណ៍មួយអស់ប៉ុន្មានក្នុងមួយម៉ោង ថ្ងៃ ខែ និងឆ្នាំ ពីថាមពល ម៉ោងប្រើប្រាស់ និងតម្លៃក្នុងមួយ kWh របស់អ្នក។",
    [num("power", "Power", 1500, 0, 10000000, True), sel("powerUnit", "Power is in", "W", [("W", "Watts"), ("kW", "Kilowatts")]), num("hoursPerDay", "Hours used each day", 2, 0, 24, True),
     num("daysPerMonth", "Days used each month", 30, 1, 31), num("pricePerKwh", "Price per kWh", 0.15, 0, BIG, True), num("quantity", "Number of devices", 1, 1, 100000)],
    LIM["money"] + " Real use varies, for example a fridge or air conditioner does not run all the time.")
add("geometry-area-volume-calculator", "health", "Geometry Area & Volume Calculator", "ម៉ាស៊ីនគិតក្រឡាផ្ទៃ និងមាឌធរណីមាត្រ",
    "Pick a shape and enter its sizes to get the area, perimeter, surface area and volume. It covers circles, triangles, boxes, cylinders, cones, spheres and more.",
    "ជ្រើសរើសរូបរាង ហើយបញ្ចូលទំហំរបស់វា ដើម្បីទទួលបានក្រឡាផ្ទៃ បរិមាត្រ ក្រឡាផ្ទៃសរុប និងមាឌ។ វាគ្របដណ្តប់រង្វង់ ត្រីកោណ ប្រអប់ ស៊ីឡាំង កោន ស្វែរ និងច្រើនទៀត។",
    [sel("shape", "Shape", "circle", [("circle", "Circle"), ("ellipse", "Ellipse"), ("rectangle", "Rectangle"), ("square", "Square"), ("triangle", "Triangle (base and height)"),
                                      ("triangleSides", "Triangle (three sides)"), ("trapezoid", "Trapezoid"), ("parallelogram", "Parallelogram"), ("regularPolygon", "Regular polygon"),
                                      ("sphere", "Sphere"), ("cube", "Cube"), ("cuboid", "Box (cuboid)"), ("cylinder", "Cylinder"), ("cone", "Cone"), ("pyramid", "Square pyramid")]),
     num("radius", "Radius", 5, 0, BIG, help="Circle, ellipse, sphere, cylinder, cone."), num("radius2", "Second radius", 3, 0, BIG, help="Ellipse only."),
     num("length", "Length", 10, 0, BIG, help="Rectangle, box."), num("width", "Width", 6, 0, BIG, help="Rectangle, box."), num("height", "Height", 8, 0, BIG, help="Triangle, trapezoid, parallelogram, box, cylinder, cone, pyramid."),
     num("side", "Side", 4, 0, BIG, help="Square, cube, regular polygon, side a of a triangle, slanted side of a parallelogram."), num("side2", "Side b", 5, 0, BIG, help="Triangle with three sides."),
     num("side3", "Side c", 6, 0, BIG, help="Triangle with three sides."), num("base", "Base", 6, 0, BIG, help="Triangle, trapezoid, parallelogram, pyramid (side of the square base)."),
     num("base2", "Second base", 8, 0, BIG, help="Trapezoid."), num("sides", "Number of sides", 6, 3, 1000, help="Regular polygon.")],
    "Only the sizes your shape needs are used. All sizes must be above 0, in the same unit. Areas are in square units and volumes in cubic units of that unit. Answers use pi to about 6 decimals.")
add("random-number-generator", "health", "Random Number Generator", "កម្មវិធីបង្កើតលេខចៃដន្យ",
    "Pick random whole numbers or decimals in a range. Choose how many, avoid repeats, sort them, or use a seed to get the same numbers again.",
    "ជ្រើសរើសលេខចៃដន្យជាចំនួនគត់ ឬទសភាគក្នុងចន្លោះមួយ។ ជ្រើសរើសចំនួន ជៀសវាងការស្ទួន តម្រៀប ឬប្រើ seed ដើម្បីទទួលបានលេខដដែលម្តងទៀត។",
    [num("min", "Smallest number", 1, -BIG, BIG), num("max", "Largest number", 100, -BIG, BIG), num("count", "How many numbers", 5, 1, 1000), num("decimals", "Decimal places", 0, 0, 8),
     boolean("unique", "No repeats"), boolean("sorted", "Sort from smallest to largest"), text("seed", "Seed (optional)", placeholder="my-seed", help="Same seed and same settings give the same numbers. Leave empty for secure random numbers.")],
    "Up to 1,000 numbers at a time. Without a seed the numbers come from the operating system's secure random source. A seed makes them repeatable, so do not use a seed for passwords, codes or draws that must be fair and unpredictable.")

assert len(T) == 28 and len({t["slug"] for t in T}) == 28, len(T)
out = []
for i, t in enumerate(T, 1):
    out.append({
        "code": f"calc_{i:03d}", "slug": t["slug"], "categoryCode": "cat_calc", "name": t["en"], "khName": t["kh"], "shortDescription": t["den"], "khShortDesc": t["dkh"],
        "limitations": t["limits"] or LIM[t["group"]], "group": t["group"], "strategy": "SERVER_PYTHON", "engineCode": t["slug"], "status": "READY", "sortOrder": i,
        "definition": {"files": None, "options": t["options"], "output": "json"},
    })
dest = sys.argv[1]
with open(dest, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
    f.write("\n")
print("wrote", len(out), dest)
