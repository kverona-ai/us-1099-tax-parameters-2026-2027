import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const IRS_PARAMETERS = JSON.parse(
  readFileSync(join(__dirname, '../data/irs-2026-2027-parameters.json'), 'utf8')
);

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function calcFederalIncomeTax(taxableIncome, year = '2026', filing = 'single') {
  const yr = IRS_PARAMETERS.years[String(year)];
  if (!yr) throw new Error(`Unsupported tax year: ${year}`);
  const brackets = yr.federal_brackets[filing] || yr.federal_brackets.single;
  let tax = 0;
  let prev = 0;
  let marginal = 0.10;
  for (const [rawCap, rate] of brackets) {
    const cap = rawCap === null ? Infinity : rawCap;
    if (taxableIncome <= prev) break;
    tax += (Math.min(taxableIncome, cap) - prev) * rate;
    marginal = rate;
    prev = cap;
  }
  return { tax, marginal };
}

/**
 * Computes 2026 or 2027 US 1099 self-employment tax (Schedule SE + Form 8959),
 * Section 199A 20% QBI deduction, and progressive federal income tax.
 */
export function calculate1099Tax({
  year = '2026',
  filing = 'single',
  gross = 0,
  expenses = 0,
  milesH1 = 0,
  milesH2 = 0,
  w2Wages = 0,
  withheld = 0,
  retirement = 0,
  healthIns = 0,
  useQbi = true
} = {}) {
  const yrKey = String(year);
  const rules = IRS_PARAMETERS.years[yrKey];
  if (!rules) throw new Error(`Unsupported tax year: ${year}`);
  const seRules = IRS_PARAMETERS.schedule_se;

  const rate2027 = rules.standard_mileage_rates.business ?? rules.standard_mileage_rates.planning_baseline;
  const h1Rate = yrKey === '2026' ? rules.standard_mileage_rates.h1_jan_jun.rate : rate2027;
  const h2Rate = yrKey === '2026' ? rules.standard_mileage_rates.h2_jul_dec.rate : rate2027;
  const mileageDeduction = milesH1 * h1Rate + milesH2 * h2Rate;
  const totalExpenses = expenses + mileageDeduction;
  const netProfit = Math.max(0, gross - totalExpenses);

  // IRS Schedule SE Line 4a / IRC §1402(b)(2): $400 threshold applies to net earnings (netProfit * 92.35%)
  const rawSeEarnings = netProfit * seRules.net_earnings_factor;
  const seBase = rawSeEarnings >= seRules.filing_threshold_net_earnings ? rawSeEarnings : 0;
  const oasdiRoom = Math.max(0, rules.oasdi_wage_base_cap - w2Wages);
  const oasdiTax = Math.min(seBase, oasdiRoom) * seRules.oasdi_rate;
  const medTax = seBase * seRules.medicare_rate;
  const addlThresh = seRules.additional_medicare_thresholds[filing] ?? 200000;
  const addlMedTax = Math.max(0, (w2Wages + seBase) - addlThresh) * seRules.additional_medicare_rate;

  const baseSeTax = oasdiTax + medTax;
  const totalSeTax = baseSeTax + addlMedTax;
  // Form 8959 Additional Medicare Tax is strictly excluded from the 50% Schedule 1 deduction
  const seDeduction = baseSeTax * seRules.above_the_line_deduction_factor;

  const agi = Math.max(0, w2Wages + netProfit - seDeduction - retirement - healthIns);
  const stdDed = rules.standard_deduction[filing] ?? rules.standard_deduction.single;
  const preQbiTaxable = Math.max(0, agi - stdDed);

  let qbiDeduction = 0;
  if (useQbi && netProfit > 0 && preQbiTaxable > 0) {
    const qbiIncome = Math.max(0, netProfit - seDeduction - retirement - healthIns);
    const rawQbi = Math.min(qbiIncome * 0.20, preQbiTaxable * 0.20);
    const thresh = rules.qbi_full_threshold[filing] ?? rules.qbi_full_threshold.single;
    if (preQbiTaxable <= thresh) {
      qbiDeduction = rawQbi;
    } else {
      const span = rules.qbi_phaseout_span[filing] ?? 75000;
      qbiDeduction = rawQbi * Math.max(0, 1 - (preQbiTaxable - thresh) / span);
    }
  }

  const taxableIncome = Math.max(0, preQbiTaxable - qbiDeduction);
  const fed = calcFederalIncomeTax(taxableIncome, yrKey, filing);
  const totalFederalTax = totalSeTax + fed.tax;
  const balanceDue = Math.max(0, totalFederalTax - withheld);

  return {
    year: yrKey,
    filing,
    mileageDeduction: round2(mileageDeduction),
    totalExpenses: round2(totalExpenses),
    netProfit: round2(netProfit),
    seBase: round2(seBase),
    oasdiTax: round2(oasdiTax),
    medTax: round2(medTax),
    addlMedTax: round2(addlMedTax),
    totalSeTax: round2(totalSeTax),
    seDeduction: round2(seDeduction),
    agi: round2(agi),
    standardDeduction: stdDed,
    qbiDeduction: round2(qbiDeduction),
    taxableIncome: round2(taxableIncome),
    federalIncomeTax: round2(fed.tax),
    marginalRate: fed.marginal,
    totalFederalTax: round2(totalFederalTax),
    balanceDue: round2(balanceDue),
    quarterly1040Es: round2(balanceDue / 4)
  };
}

/**
 * Computes 2026 IRS Schedule 1-A "No Tax on Tips" (IRC §224) federal income tax
 * savings alongside payroll taxes (15.3% Schedule SE or 7.65% W-2 FICA) STILL OWED,
 * properly sequencing Schedule 1-A before the Form 8995 20% QBI taxable-income limit.
 */
export function calculateSchedule1ATips({
  mode = '1099',
  filing = 'single',
  gross = 0,
  qualifiedTips = 0,
  expenses = 0,
  milesH1 = 0,
  milesH2 = 0,
  w2Wages = 0,
  allocableSeDeductions = 0,
  otherIncome = 0,
  useQbi = true
} = {}) {
  const rules = IRS_PARAMETERS.years['2026'];
  const seRules = IRS_PARAMETERS.schedule_se;
  const tipRules = IRS_PARAMETERS.schedule_1a_no_tax_on_tips;

  const tips = Math.min(qualifiedTips, gross > 0 ? gross : qualifiedTips);
  const mileageDeduction = mode === 'w2' ? 0 : (milesH1 * 0.725 + milesH2 * 0.76);
  const totalExpenses = mode === 'w2' ? 0 : (expenses + mileageDeduction);
  const netProfit = mode === 'w2' ? gross : Math.max(0, gross - totalExpenses);

  const rawSeEarnings = mode === 'w2' ? 0 : netProfit * seRules.net_earnings_factor;
  const seBase = rawSeEarnings >= seRules.filing_threshold_net_earnings ? rawSeEarnings : 0;
  const oasdiRoom = Math.max(0, rules.oasdi_wage_base_cap - w2Wages);
  const oasdi = Math.min(seBase, oasdiRoom) * seRules.oasdi_rate;
  const med = seBase * seRules.medicare_rate;
  const addlThresh = seRules.additional_medicare_thresholds[filing] ?? 200000;
  const addlMed = mode === 'w2' ? 0 : Math.max(0, (w2Wages + seBase) - addlThresh) * seRules.additional_medicare_rate;
  const seTotal = oasdi + med + addlMed;
  const seDed = (oasdi + med) * 0.5;
  const extraAllocDed = mode === 'w2' ? 0 : Math.max(0, allocableSeDeductions);
  const netIncomeCeiling = mode === 'w2' ? gross : Math.max(0, netProfit - seDed - extraAllocDed);

  const agi = mode === 'w2' ? (gross + otherIncome) : Math.max(0, netProfit + w2Wages - seDed - extraAllocDed);
  const isMfs = filing === 'mfs';
  const preNetCap = Math.min(tips, tipRules.annual_max_deduction_per_return);
  const cappedTips = isMfs ? 0 : (mode === 'w2' ? preNetCap : Math.min(preNetCap, netIncomeCeiling));
  const magiLimit = filing === 'mfj' ? tipRules.magi_phaseout_thresholds.mfj : tipRules.magi_phaseout_thresholds.single;
  const magiExcess = Math.max(0, agi - magiLimit);
  const phaseReduction = magiExcess > 0 ? Math.ceil(magiExcess / 1000) * tipRules.phaseout_reduction_per_1000_or_fraction : 0;
  const eligibleTipDeduction = isMfs ? 0 : Math.max(0, cappedTips - phaseReduction);

  const stdDed = rules.standard_deduction[filing] ?? 16100;
  const qbiBiz = Math.max(0, netProfit - seDed - extraAllocDed);
  const calcQbi = (preQbi) => {
    if (mode === 'w2' || !useQbi || preQbi <= 0 || qbiBiz <= 0) return 0;
    const raw = Math.min(qbiBiz * 0.20, preQbi * 0.20);
    const over = preQbi - (rules.qbi_full_threshold[filing] ?? 201750);
    if (over <= 0) return raw;
    const span = rules.qbi_phaseout_span[filing] ?? 75000;
    return over >= span ? 0 : raw * (1 - over / span);
  };

  const preNoTip = Math.max(0, agi - stdDed);
  const qbiNoTip = calcQbi(preNoTip);
  const fedNoTip = calcFederalIncomeTax(Math.max(0, preNoTip - qbiNoTip), '2026', filing).tax;

  // IRS Form 8995 sequencing: Schedule 1-A lowers taxable income before 20% QBI ceiling
  const preWithTip = Math.max(0, agi - stdDed - eligibleTipDeduction);
  const qbiWithTip = calcQbi(preWithTip);
  const fedWithTip = calcFederalIncomeTax(Math.max(0, preWithTip - qbiWithTip), '2026', filing).tax;

  const federalIncomeTaxSaved = Math.max(0, fedNoTip - fedWithTip);
  let payrollTaxOnTips = 0;
  if (mode === 'w2') {
    const baseWages = Math.max(0, gross - tips);
    const ssRoom = Math.max(0, rules.oasdi_wage_base_cap - baseWages);
    payrollTaxOnTips = Math.min(tips, ssRoom) * 0.062 + tips * 0.0145;
  } else if (netProfit > 0) {
    payrollTaxOnTips = (Math.min(tips, netProfit) / netProfit) * (oasdi + med);
  }

  const totalFederalRemaining = (mode === 'w2' ? 0 : seTotal) + fedWithTip;

  return {
    netProfit: round2(netProfit),
    netIncomeCeiling: round2(netIncomeCeiling),
    eligibleTipDeduction: round2(eligibleTipDeduction),
    qbiWithoutTips: round2(qbiNoTip),
    qbiWithTips: round2(qbiWithTip),
    federalTaxWithoutTips: round2(fedNoTip),
    federalTaxWithTips: round2(fedWithTip),
    federalIncomeTaxSaved: round2(federalIncomeTaxSaved),
    scheduleSeTaxOwed: round2(seTotal),
    payrollTaxOnTipsStillOwed: round2(payrollTaxOnTips),
    totalFederalRemaining: round2(totalFederalRemaining),
    quarterly1040Es: round2(totalFederalRemaining / 4)
  };
}

/**
 * Evaluates 2025 ($600), 2026 ($2,000 OBBBA), and 2027 ($2,100 IRS Rev. Proc. 2026-35 §3.52)
 * Form 1099-NEC / 1099-MISC reporting rules, credit-card/TPSO 1099-K exclusions,
 * corporate exemptions, 24% backup withholding, and the $400 Schedule SE net-earnings trigger.
 */
export function evaluate1099Threshold({
  year = '2026',
  payType = 'nec',
  payerAmount = 0,
  totalAnnualNetProfit = payerAmount,
  method = 'ach',
  entity = 'sole',
  backupWithholding = false
} = {}) {
  const yrKey = String(year);
  const yrParams = IRS_PARAMETERS.years[yrKey];
  const seRules = IRS_PARAMETERS.schedule_se;
  const threshold = payType === 'royalty'
    ? (yrParams?.form_1099_misc_royalty_threshold ?? 10)
    : (yrKey === '2025'
      ? 600
      : (payType === 'misc'
        ? (yrParams?.form_1099_misc_general_threshold ?? yrParams?.form_1099_nec_threshold ?? 2000)
        : (yrParams?.form_1099_nec_threshold ?? 2000)));
  const dueDate = yrKey === '2025'
    ? '2026-02-02'
    : (yrParams?.form_1099_nec_due_date ?? (yrKey === '2027' ? '2028-01-31' : '2027-02-01'));
  let formRequired = false;
  let reason = 'below_threshold';

  if (backupWithholding && payerAmount > 0) {
    formRequired = true;
    reason = 'backup_withholding_any_amount';
  } else if (method === 'card' && payType !== 'royalty') {
    formRequired = false;
    reason = 'excluded_tpso_1099k_rule';
  } else if (entity === 'corp') {
    formRequired = false;
    reason = 'corporation_exempt';
  } else if (payerAmount >= threshold) {
    formRequired = true;
    reason = 'meets_or_exceeds_threshold';
  }

  const netSeEarnings = totalAnnualNetProfit * seRules.net_earnings_factor;
  const scheduleSeFilingRequired = netSeEarnings >= seRules.filing_threshold_net_earnings;

  return {
    year: yrKey,
    threshold,
    dueDate,
    formRequired,
    reason,
    scheduleSeFilingRequired,
    estimatedSeTaxOnTotalNet: round2(scheduleSeFilingRequired ? netSeEarnings * (seRules.oasdi_rate + seRules.medicare_rate) : 0)
  };
}

/**
 * Splits a 2026 mileage trip array into H1 ($0.725/mi) and H2 ($0.76/mi),
 * flagging exact duplicates (date + miles + purpose) and personal/commute entries.
 */
export function calculateSplitMileage2026(trips = [], { excludeDuplicates = true, excludePersonal = true } = {}) {
  let h1Miles = 0;
  let h2Miles = 0;
  let duplicatesFlagged = 0;
  let personalFlagged = 0;
  const seen = new Set();

  for (const t of trips) {
    const iso = String(t.date || '').trim();
    const miles = Number(t.miles) || 0;
    const purpose = String(t.purpose || '').trim();
    const category = String(t.category || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || miles <= 0) continue;

    const isPersonal = /\b(personal|commute|private)\b/i.test(`${category} ${purpose}`) && !/\bbusiness\b/i.test(category);
    const sig = `${iso}|${miles.toFixed(2)}|${purpose.toLowerCase()}`;
    const isDup = seen.has(sig);
    seen.add(sig);

    if (isPersonal) {
      personalFlagged++;
      if (excludePersonal) continue;
    } else if (isDup) {
      duplicatesFlagged++;
      if (excludeDuplicates) continue;
    }

    const [y, m] = iso.split('-').map(Number);
    if (y === 2026 && m <= 6) h1Miles += miles;
    else if (y === 2026 && m >= 7) h2Miles += miles;
  }

  const h1Deduction = h1Miles * 0.725;
  const h2Deduction = h2Miles * 0.76;
  const totalDeduction = h1Deduction + h2Deduction;
  const midYearBumpBonus = h2Miles * (0.76 - 0.725);

  return {
    h1Miles: round2(h1Miles),
    h2Miles: round2(h2Miles),
    totalMiles: round2(h1Miles + h2Miles),
    h1Deduction: round2(h1Deduction),
    h2Deduction: round2(h2Deduction),
    totalDeduction: round2(totalDeduction),
    midYearBumpBonus: round2(midYearBumpBonus),
    duplicatesFlagged,
    personalFlagged
  };
}

/**
 * Generates an RFC 5545 all-day VALUE=DATE .ics calendar for IRS Form 1040-ES deadlines
 * (immune to Daylight Saving Time drift).
 */
export function generate1040EsIcs(year = '2026', amountPerQuarter = 0) {
  const rules = IRS_PARAMETERS.years[String(year)];
  if (!rules) throw new Error(`Unsupported tax year: ${year}`);
  const amtStr = `$${Number(amountPerQuarter).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const addOneDay = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + 1));
    return `${dt.getUTCFullYear()}${String(dt.getUTCMonth() + 1).padStart(2, '0')}${String(dt.getUTCDate()).padStart(2, '0')}`;
  };
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//1099Stub (kverona LLC)//IRS 1040-ES Calendar//EN',
    'CALSCALE:GREGORIAN'
  ];
  for (const item of rules.form_1040_es_due_dates) {
    const dtStart = item.due.replace(/-/g, '');
    const dtEnd = addOneDay(item.due);
    lines.push(
      'BEGIN:VEVENT',
      `UID:1099stub-1040es-${year}-${item.quarter}@1099stub.com`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:IRS Form 1040-ES ${year} ${item.quarter} Due (${amtStr})`,
      `DESCRIPTION:Estimated federal 1099 tax installment for ${item.window}. Pay via IRS Direct Pay (irs.gov/payments). Verified at https://1099stub.com/quarterly-tax-calculator`,
      'BEGIN:VALARM',
      'TRIGGER:-P7D',
      'ACTION:DISPLAY',
      `DESCRIPTION:7-day reminder: IRS Form 1040-ES ${year} ${item.quarter} due ${item.due}`,
      'END:VALARM',
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
