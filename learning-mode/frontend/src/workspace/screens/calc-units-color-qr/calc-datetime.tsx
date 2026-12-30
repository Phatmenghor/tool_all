"use client";

/* Result cards for the calculators and the date/time tools: one big answer, the key numbers as tiles, then any table. */
import { engineText } from "@/components/tools/report-text";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { LayoutProps } from "../../lib/types";
import { compact, type ReportCtx } from "./ctx";
import { DataTable, HeroCard, Note, SplitBar, StatGrid, formatValue, type Column, type Rec } from "./kit";

type Render = (c: ReportCtx, p: LayoutProps) => ReactNode;

const rows = (v: unknown): Rec[] => (Array.isArray(v) ? (v as Rec[]).filter((r) => r && typeof r === "object") : []);
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const moneyFmt = (c: ReportCtx) => (n: number) => formatValue(n.toFixed(2), "money", c.intl);

/** Schedule columns: the first column is the year or the month, whichever the engine returned. */
function scheduleColumns(c: ReportCtx, first: Rec | undefined, keys: string[]): Column[] {
  const lead = first && "month" in first ? "month" : "year";
  return [lead, ...keys].map((k) => ({
    key: k,
    label: c.m.label(k),
    align: "right" as const,
    render: (r: Rec) => (k === lead ? String(r[k]) : formatValue(r[k], "money", c.intl)),
  }));
}

const loan: Render = (c) => {
  const principal = num(c.d.loanAmount);
  const interest = num(c.d.totalInterest);
  const schedule = rows(c.d.schedule);
  c.used.add("schedule");
  return (
    <>
      <HeroCard
        label={c.m("h.monthlyPayment")}
        value={c.v("monthlyPayment", "money")}
        copyText={c.raw("monthlyPayment")}
        sub={c.m("h.loanSub", { amount: formatValue(c.d.loanAmount, "money", c.intl), time: c.span(c.d.payoffTime) })}
      />
      <SplitBar
        title={c.m("h.whereMoneyGoes")}
        fmtValue={moneyFmt(c)}
        parts={[
          { label: c.m("k.loanAmount"), value: principal, className: "bg-primary" },
          { label: c.m("k.totalInterest"), value: interest, className: "bg-chart-2" },
        ]}
      />
      <StatGrid
        items={compact([
          c.stat("totalInterest", "money"),
          c.stat("totalPayment", "money"),
          c.stat("interestShare", "pct"),
          c.stat("monthsToPay"),
          c.d.extraPayment !== undefined ? c.stat("extraPayment", "money") : null,
          c.d.interestSaved !== undefined ? c.stat("interestSaved", "money") : null,
          c.d.monthsSaved !== undefined ? c.stat("monthsSaved") : null,
        ])}
      />
      {schedule.length > 0 && (
        <DataTable
          testId="schedule"
          title={c.m("h.schedule")}
          rows={schedule}
          columns={scheduleColumns(c, schedule[0], ["payment", "principal", "interest", "balance"])}
        />
      )}
    </>
  );
};

const mortgage: Render = (c) => {
  const schedule = rows(c.d.schedule);
  c.used.add("schedule");
  const parts = [
    { label: c.m("k.principalAndInterest"), value: num(c.d.principalAndInterest), className: "bg-primary" },
    { label: c.m("k.propertyTaxMonthly"), value: num(c.d.propertyTaxMonthly), className: "bg-chart-2" },
    { label: c.m("k.insuranceMonthly"), value: num(c.d.insuranceMonthly), className: "bg-chart-4" },
    { label: c.m("k.hoaMonthly"), value: num(c.d.hoaMonthly), className: "bg-chart-1" },
    { label: c.m("k.pmiMonthly"), value: num(c.d.pmiMonthly), className: "bg-chart-3" },
  ];
  return (
    <>
      <HeroCard
        label={c.m("h.totalMonthly")}
        value={c.v("totalMonthlyPayment", "money")}
        copyText={c.raw("totalMonthlyPayment")}
        sub={c.m("h.mortgageSub", { loan: formatValue(c.d.loanAmount, "money", c.intl), time: c.span(c.d.payoffTime) })}
      />
      <SplitBar
        title={c.m("h.monthlyBreakdown")}
        fmtValue={moneyFmt(c)}
        parts={parts.filter((p) => p.value > 0 || p.label === parts[0].label)}
      />
      <StatGrid
        items={compact([
          c.stat("homePrice", "money"),
          c.stat("downPayment", "money"),
          c.stat("downPaymentPercent", "pct"),
          c.stat("loanAmount", "money"),
          c.stat("loanToValuePercent", "pct"),
          c.stat("totalInterest", "money"),
          c.stat("totalOfPayments", "money"),
        ])}
      />
      {["principalAndInterest", "propertyTaxMonthly", "insuranceMonthly", "hoaMonthly", "pmiMonthly"].forEach((k) => c.used.add(k))}
      {schedule.length > 0 && (
        <DataTable
          testId="schedule"
          title={c.m("h.schedule")}
          rows={schedule}
          columns={scheduleColumns(c, schedule[0], ["payment", "principal", "interest", "balance"])}
        />
      )}
    </>
  );
};

const compound: Render = (c) => {
  const start = num(c.d.startingAmount);
  const contrib = num(c.d.totalContributions);
  const interest = num(c.d.totalInterest);
  const years = rows(c.d.yearByYear);
  c.used.add("yearByYear");
  const growthOfContrib = start + contrib;
  return (
    <>
      <HeroCard
        label={c.m("h.futureValue")}
        value={c.v("futureValue", "money")}
        copyText={c.raw("futureValue")}
        sub={c.m("h.compoundSub", {
          interest: formatValue(c.d.totalInterest, "money", c.intl),
          pct: growthOfContrib > 0 ? formatValue(((interest / growthOfContrib) * 100).toFixed(1), "num", c.intl) : "0",
        })}
        tone="good"
      />
      <SplitBar
        title={c.m("h.whereGrowthComes")}
        fmtValue={moneyFmt(c)}
        parts={[
          { label: c.m("k.startingAmount"), value: start, className: "bg-primary" },
          { label: c.m("k.totalContributions"), value: contrib, className: "bg-chart-1" },
          { label: c.m("k.totalInterest"), value: interest, className: "bg-chart-4" },
        ]}
      />
      <StatGrid
        items={compact([
          c.stat("startingAmount", "money"),
          c.stat("totalContributions", "money"),
          c.stat("totalInterest", "money"),
          c.stat("effectiveAnnualRatePercent", "pct"),
          c.stat("months"),
        ])}
      />
      {years.length > 0 && (
        <DataTable
          testId="schedule"
          title={c.m("h.yearByYear")}
          rows={years}
          columns={["year", "startBalance", "contributions", "interest", "endBalance"].map((k) => ({
            key: k,
            label: c.m.label(k),
            align: "right" as const,
            render: (r: Rec) => (k === "year" ? String(r[k]) : formatValue(r[k], "money", c.intl)),
          }))}
        />
      )}
    </>
  );
};

const discount: Render = (c) => {
  const hasTax = c.d.finalPriceWithTax !== undefined;
  return (
    <>
      <HeroCard
        label={hasTax ? c.m("h.finalPrice") : c.m("h.priceAfterDiscount")}
        value={c.v(hasTax ? "finalPriceWithTax" : "priceAfterDiscount", "money")}
        copyText={c.raw(hasTax ? "finalPriceWithTax" : "priceAfterDiscount")}
        tone="good"
        sub={c.m("h.youSaveSub", {
          amount: formatValue(c.d.youSave, "money", c.intl),
          pct: formatValue(c.d.totalDiscountPercent, "num", c.intl),
        })}
      />
      <StatGrid
        items={compact([
          c.stat("originalPrice", "money"),
          c.stat("youSave", "money"),
          c.stat("totalDiscountPercent", "pct"),
          c.stat("priceAfterDiscount", "money"),
          hasTax ? c.stat("taxAmount", "money") : null,
        ])}
      />
    </>
  );
};

const salesTax: Render = (c) => {
  const removed = String(c.d.mode ?? "").includes("out");
  return (
    <>
      <HeroCard
        label={removed ? c.m("h.priceBeforeTax") : c.m("h.priceWithTax")}
        value={c.v(removed ? "priceBeforeTax" : "priceWithTax", "money")}
        copyText={c.raw(removed ? "priceBeforeTax" : "priceWithTax")}
        sub={c.m("h.taxSub", { tax: formatValue(c.d.taxAmount, "money", c.intl), rate: formatValue(c.d.ratePercent, "num", c.intl) })}
      />
      <StatGrid
        items={compact([
          c.stat("priceBeforeTax", "money"),
          c.stat("taxAmount", "money"),
          c.stat("priceWithTax", "money"),
          c.stat("ratePercent", "pct"),
        ])}
      />
      {c.used.add("mode") && null}
    </>
  );
};

const tip: Render = (c) => (
  <>
    <HeroCard
      label={c.m("h.eachPays")}
      value={c.v("eachPersonPays", "money")}
      copyText={c.raw("eachPersonPays")}
      sub={c.m("h.tipSub", { people: formatValue(c.d.people, "num", c.intl), total: formatValue(c.d.totalWithTip, "money", c.intl) })}
    />
    <StatGrid
      items={compact([
        c.stat("bill", "money"),
        c.stat("tipPercent", "pct"),
        c.stat("tipAmount", "money"),
        c.stat("totalWithTip", "money"),
        c.stat("tipPerPerson", "money"),
        c.stat("totalPaidAfterRounding", "money"),
        num(c.d.extraTipFromRounding) !== 0 ? c.stat("extraTipFromRounding", "money") : null,
      ])}
    />
    {c.used.add("extraTipFromRounding") && null}
  </>
);

const age: Render = (c) => {
  const match = String(c.d.age ?? "").match(/(\d+) years?, (\d+) months?, (\d+) days?/);
  const text = match ? c.m("h.ageText", { y: match[1], mo: match[2], d: match[3] }) : c.raw("age");
  c.used.add("age");
  return (
    <>
      <HeroCard
        label={c.m("h.yourAge")}
        value={text}
        copyText={text}
        sub={c.m("h.ageSub", { weekday: c.m.val(String(c.d.bornOnA)), date: c.raw("birthDate") })}
      />
      <StatGrid
        items={compact([c.stat("years"), c.stat("months"), c.stat("weeks"), c.stat("days"), c.stat("hours"), c.stat("minutes")])}
        cols={3}
      />
      <HeroCard
        testId="next-birthday"
        label={c.m("h.nextBirthday")}
        value={c.raw("nextBirthday")}
        sub={c.m("h.nextBirthdaySub", {
          days: formatValue(c.d.daysUntilNextBirthday, "num", c.intl),
          weekday: c.m.val(String(c.d.nextBirthdayWeekday)),
        })}
        tone="warn"
      />
      {["daysUntilNextBirthday", "nextBirthdayWeekday", "bornOnA", "birthDate"].forEach((k) => c.used.add(k))}
    </>
  );
};

const BMI_TONE: Record<number, string> = {
  0: "bg-info",
  1: "bg-success",
  2: "bg-pending",
  3: "bg-warning",
  4: "bg-error",
  5: "bg-destructive",
};

const bmi: Render = (c) => {
  const value = num(c.d.bmi);
  const ranges = rows(c.d.ranges);
  c.used.add("ranges");
  const idx = ranges.findIndex((r) => String(r.category) === String(c.d.category));
  const lo = 12;
  const hi = 45;
  const pos = Math.min(100, Math.max(0, ((value - lo) / (hi - lo)) * 100));
  const bounds = ranges.map((r, i) => {
    const from = i === 0 ? lo : Math.max(lo, num(r.bmiFrom));
    const to = r.bmiTo === "above" ? hi : Math.min(hi, num(r.bmiTo));
    return { i, w: Math.max(0, ((to - from) / (hi - lo)) * 100), name: String(r.category) };
  });
  const tone = idx === 1 ? "good" : idx === 0 || idx === 2 ? "warn" : "bad";
  return (
    <>
      <HeroCard
        label={c.m("h.yourBmi")}
        value={c.v("bmi")}
        sub={c.m.val(String(c.d.category))}
        copyText={c.raw("bmi")}
        tone={tone}
        testId="bmi-hero"
      >
        <div className="mt-4" data-testid="bmi-gauge">
          <div className="relative">
            <div className="flex h-3 w-full overflow-hidden rounded-full" role="img" aria-label={`${c.m("h.yourBmi")} ${value}`}>
              {bounds.map((b) => (
                <div
                  key={b.i}
                  className={cn(BMI_TONE[b.i] ?? "bg-muted", b.i === idx ? "opacity-100" : "opacity-40")}
                  style={{ width: `${b.w}%` }}
                  title={c.m.val(b.name)}
                />
              ))}
            </div>
            <span
              className="absolute -top-1 h-5 w-1 -translate-x-1/2 rounded bg-foreground"
              style={{ left: `${pos}%` }}
              aria-hidden="true"
            />
          </div>
          <div className="mt-1 flex justify-between text-xs tabular-nums text-muted-foreground">
            <span>{lo}</span>
            <span>18.5</span>
            <span>25</span>
            <span>30</span>
            <span>40</span>
          </div>
        </div>
      </HeroCard>
      <StatGrid
        items={compact([
          c.stat("healthyWeightRange", "text"),
          c.stat("healthyBmiRange", "text"),
          c.stat("standard", "text"),
          c.stat("toReachHealthy", "text"),
        ])}
      />
      {ranges.length > 0 && (
        <DataTable
          testId="bmi-ranges"
          title={c.m("h.bmiCategories")}
          rows={ranges}
          rowClass={(_, i) => (i === idx ? "bg-primary/10 font-medium" : undefined)}
          columns={[
            { key: "category", label: c.m("k.category"), render: (r) => c.m.val(String(r.category)) },
            { key: "bmiFrom", label: c.m("k.bmiFrom"), align: "right" },
            {
              key: "bmiTo",
              label: c.m("k.bmiTo"),
              align: "right",
              render: (r) => (r.bmiTo === "above" ? c.m("v.above") : String(r.bmiTo)),
            },
          ]}
        />
      )}
      {typeof c.d.note === "string" && <Note>{c.raw("note")}</Note>}
      {c.used.add("category") && null}
    </>
  );
};

const percentage: Render = (c) => {
  const dir = c.d.direction ? engineText(c.t, c.m.val(String(c.d.direction))) : null;
  c.used.add("question");
  return (
    <>
      <HeroCard
        label={c.m("h.answer")}
        value={c.v("answer", "num")}
        copyText={c.raw("answer")}
        sub={engineText(c.t, String(c.d.question ?? ""))}
        tone={c.d.direction === "decrease" ? "warn" : "primary"}
      />
      <StatGrid
        items={compact([
          c.d.difference !== undefined ? c.stat("difference") : null,
          dir ? { label: c.m("k.direction"), value: dir } : null,
        ])}
      />
      {c.used.add("direction") && null}
      {c.used.add("resultValue") && null}
    </>
  );
};

const scientific: Render = (c) => {
  c.used.add("isWholeNumber");
  const deg = String(c.d.angleUnit ?? "").startsWith("deg");
  return (
    <>
      <HeroCard
        label={c.m("h.answer")}
        value={c.v("answer", "text")}
        copyText={c.raw("answer")}
        sub={<span className="font-mono [overflow-wrap:anywhere]">{c.raw("expression")}</span>}
        testId="calc-answer"
      />
      <StatGrid items={[{ label: c.m("k.angleUnit"), value: deg ? c.m("v.degrees") : c.m("v.radians") }]} />
    </>
  );
};

/* ---------------- date and time ---------------- */

const DAY_SHIFT = (c: ReportCtx, v: unknown) => c.m.val(String(v));

const timezone: Render = (c) => {
  const conv = rows(c.d.conversions);
  c.used.add("conversions");
  const first = conv[0];
  return (
    <>
      <HeroCard
        label={c.m("h.timeIn", { zone: String(first?.zone ?? "") })}
        value={String(first?.localTime ?? "")}
        copyText={String(first?.localTime ?? "")}
        sub={c.m("h.tzSub", { time: c.raw("fromTime"), zone: c.raw("from"), offset: c.raw("fromOffset") })}
      />
      <StatGrid
        items={compact([
          c.stat("utc", "text"),
          conv.length === 1 ? { label: c.m("k.offset"), value: String(first?.offset ?? "") } : null,
          conv.length === 1 ? { label: c.m("k.abbreviation"), value: String(first?.abbreviation ?? "") } : null,
          conv.length === 1 ? { label: c.m("k.dayShift"), value: DAY_SHIFT(c, first?.dayShift) } : null,
        ])}
      />
      {conv.length > 1 && (
        <DataTable
          testId="conversions"
          title={c.m("h.convertedTimes")}
          rows={conv}
          columns={[
            { key: "zone", label: c.m("k.zone") },
            {
              key: "localTime",
              label: c.m("k.localTime"),
              mono: true,
              render: (r) => <span className="font-medium">{String(r.localTime)}</span>,
            },
            { key: "offset", label: c.m("k.offset"), mono: true },
            { key: "abbreviation", label: c.m("k.abbreviation") },
            {
              key: "dayShift",
              label: c.m("k.dayShift"),
              render: (r) => (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs",
                    r.dayShift === "same day" ? "bg-muted text-muted-foreground" : "bg-warning/15 text-warning",
                  )}
                >
                  {DAY_SHIFT(c, r.dayShift)}
                </span>
              ),
            },
          ]}
        />
      )}
      {typeof c.d.note === "string" && <Note>{engineText(c.t, c.raw("note"))}</Note>}
      {["happensTwice", "answer"].forEach((k) => c.used.add(k))}
    </>
  );
};

const worldClock: Render = (c) => {
  const slots = rows(c.d.slots);
  c.used.add("slots");
  const parsed = slots.map((s) =>
    String(s.atEachZone ?? "")
      .split("; ")
      .map((p) => ({ zone: p.slice(0, p.lastIndexOf(" ")), time: p.slice(p.lastIndexOf(" ") + 1) })),
  );
  const zones = parsed[0]?.map((p) => p.zone) ?? [];
  const count = num(c.d.goodStartTimes);
  return (
    <>
      <HeroCard
        label={c.m("h.goodTimes")}
        value={formatValue(count, "num", c.intl)}
        tone={count > 0 ? "good" : "warn"}
        sub={c.m("h.worldSub", { date: c.raw("date"), hours: c.raw("workDay"), minutes: c.raw("meetingMinutes") })}
        testId="planner-hero"
      />
      {count === 0 && <Note>{c.m("h.noCommonTime")}</Note>}
      {parsed.length > 0 && (
        <DataTable
          testId="meeting-slots"
          title={c.m("h.meetingTimes")}
          rows={parsed.map((p) => Object.fromEntries(p.map((x) => [x.zone, x.time])))}
          columns={zones.map((z, i) => ({
            key: z,
            label: z,
            mono: true,
            render: (r: Rec) => <span className={i === 0 ? "font-medium" : undefined}>{String(r[z] ?? "")}</span>,
          }))}
        />
      )}
      {typeof c.d.tip === "string" && <Note>{engineText(c.t, c.raw("tip"))}</Note>}
      {["answer", "firstZone", "zones", "meetingMinutes", "workDay", "date", "goodStartTimes"].forEach((k) => c.used.add(k))}
    </>
  );
};

const addSubtract: Render = (c) => (
  <>
    <HeroCard
      label={c.d.operation === "subtract" ? c.m("h.afterSubtract") : c.m("h.afterAdd")}
      value={c.raw("answer")}
      copyText={c.raw("answer")}
      sub={`${c.m.val(String(c.d.weekday))} · ${c.span(c.d.amount)} · ${c.raw("zone")}`}
    />
    <StatGrid
      items={compact([
        c.stat("start", "text"),
        { label: c.m("k.operation"), value: c.m.val(String(c.d.operation)) },
        c.stat("offset", "text"),
        c.stat("dayOfYear"),
        c.stat("isoWeek", "text"),
      ])}
    />
    {["operation", "weekday", "amount", "zone"].forEach((k) => c.used.add(k))}
  </>
);

const working: Render = (c) => {
  const added = c.d.resultDate !== undefined;
  c.used.add("answer");
  return (
    <>
      {added ? (
        <HeroCard
          label={c.m("h.resultDate")}
          value={c.raw("resultDate")}
          copyText={c.raw("resultDate")}
          sub={c.m.val(String(c.d.resultWeekday))}
        />
      ) : (
        <HeroCard
          label={c.m("h.workingDays")}
          value={c.v("workingDays")}
          copyText={c.raw("workingDays")}
          sub={c.m("h.workingSub", { from: c.raw("startDate"), to: c.raw("endDate") })}
          tone="good"
        />
      )}
      <StatGrid
        items={compact([
          c.stat("calendarDays"),
          c.stat("weekendDays"),
          c.stat("holidaysOnWorkdays"),
          c.stat("holidaysEntered"),
          c.stat("weeks"),
          added ? c.stat("workingDaysAdded") : null,
          c.stat("startDate", "text"),
        ])}
      />
      {["resultWeekday", "endDate", "calendarDaysBetween", "holidaysUsed"].forEach((k) => c.used.add(k))}
    </>
  );
};

const countdown: Render = (c) => {
  const passed = c.d.alreadyPassed === true;
  const tiles: [string, string][] = [
    ["days", "t.day"],
    ["hours", "t.hour"],
    ["minutes", "t.minute"],
    ["seconds", "t.second"],
  ];
  c.used.add("answer");
  return (
    <>
      <HeroCard
        label={passed ? c.m("h.timeSince") : c.m("h.timeLeft")}
        value={`${formatValue(c.d.days, "num", c.intl)} ${c.m("t.days")} ${formatValue(c.d.hours, "num", c.intl)} ${c.m("t.hours")} ${formatValue(c.d.minutes, "num", c.intl)} ${c.m("t.minutes")}`}
        sub={c.m("h.countdownSub", { target: c.raw("target"), zone: c.raw("zone"), weekday: c.m.val(String(c.d.targetWeekday)) })}
        tone={passed ? "warn" : "primary"}
        testId="countdown-hero"
      >
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="countdown-tiles">
          {tiles.map(([k, unit]) => (
            <div key={k} className="rounded-xl border border-border/70 bg-card px-1 py-2 text-center">
              <div className="text-2xl font-medium tabular-nums [overflow-wrap:anywhere] sm:text-3xl">
                {formatValue(c.d[k], "num", c.intl)}
              </div>
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{c.m(unit + "s")}</div>
            </div>
          ))}
        </div>
      </HeroCard>
      <StatGrid
        items={compact([c.stat("totalHours"), c.stat("totalMinutes"), c.stat("totalSeconds"), c.stat("weeks"), c.stat("now", "text")])}
      />
      {["days", "hours", "minutes", "seconds", "alreadyPassed", "targetWeekday", "target", "zone"].forEach((k) => c.used.add(k))}
    </>
  );
};

export const CALC_DATETIME_RENDERERS: Record<string, Render> = {
  "scientific-calculator": scientific,
  "percentage-calculator": percentage,
  "loan-emi-calculator": loan,
  "mortgage-calculator": mortgage,
  "compound-interest-calculator": compound,
  "discount-calculator": discount,
  "sales-tax-vat-calculator": salesTax,
  "tip-bill-split-calculator": tip,
  "age-calculator": age,
  "bmi-calculator": bmi,
  "timezone-converter": timezone,
  "world-clock-meeting-planner": worldClock,
  "add-subtract-time-calculator": addSubtract,
  "working-days-calculator": working,
  "countdown-target-calculator": countdown,
};
