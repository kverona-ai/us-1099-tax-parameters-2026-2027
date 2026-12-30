import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IRS_PARAMETERS,
  calculate1099Tax,
  calculateSchedule1ATips,
  evaluate1099Threshold,
  calculateSplitMileage2026,
  generate1040EsIcs
} from '../src/tax-engine.mjs';

test('2026 Single TX $60,000 net profit baseline matches published IRS Schedule SE + QBI math', () => {
  const r = calculate1099Tax({ year: '2026', filing: 'single', gross: 60000 });
  assert.equal(r.seBase, 55410.00);
  assert.equal(r.oasdiTax, 6870.84);
  assert.equal(r.medTax, 1606.89);
  assert.equal(r.totalSeTax, 8477.73);
  assert.equal(r.seDeduction, 4238.87);
  assert.equal(r.qbiDeduction, 7932.23);
  assert.equal(r.federalIncomeTax, 3559.47);
  assert.equal(r.totalFederalTax, 12037.20);
  assert.equal(r.quarterly1040Es, 3009.30);
});

test('2026 combined W-2 ($150k) + 1099 ($60k) respects $184,500 OASDI cap & excludes Form 8959 from 50% SE deduction', () => {
  const r = calculate1099Tax({ year: '2026', filing: 'single', gross: 60000, w2Wages: 150000 });
  assert.equal(r.oasdiTax, 4278.00); // $34,500 remaining room * 12.4%
  assert.equal(r.medTax, 1606.89);
  assert.equal(r.addlMedTax, 48.69); // ($150,000 + $55,410 - $200,000) * 0.9%
  assert.equal(r.totalSeTax, 5933.58);
  assert.equal(r.seDeduction, 2942.45); // 50% of ($4,278 + $1,606.89) only, excludes $48.69 Form 8959
});

test('2026 DoorDash Schedule 1-A No Tax on Tips: $45k gross ($18.5k tips) cuts federal income tax to $0 while keeping 15.3% SE tax', () => {
  const r = calculateSchedule1ATips({
    mode: '1099', filing: 'single', gross: 45000, qualifiedTips: 18500, expenses: 1800, milesH1: 7000, milesH2: 8000
  });
  assert.equal(r.netProfit, 32045.00);
  assert.equal(r.eligibleTipDeduction, 18500.00);
  assert.equal(r.federalTaxWithoutTips, 1094.49);
  assert.equal(r.federalTaxWithTips, 0.00);
  assert.equal(r.federalIncomeTaxSaved, 1094.49);
  assert.equal(r.scheduleSeTaxOwed, 4527.81);
  assert.equal(r.payrollTaxOnTipsStillOwed, 2613.97);
  assert.equal(r.totalFederalRemaining, 4527.81);
});

test('2026 Uber Schedule 1-A correctly sequences Schedule 1-A before Form 8995 QBI 20% taxable-income ceiling', () => {
  const r = calculateSchedule1ATips({
    mode: '1099', filing: 'single', gross: 56000, qualifiedTips: 11200, expenses: 3000, milesH1: 10000, milesH2: 11000
  });
  assert.equal(r.netProfit, 37390.00);
  assert.equal(r.qbiWithoutTips, 3729.70);
  assert.equal(r.qbiWithTips, 1489.70);
  assert.equal(r.federalIncomeTaxSaved, 946.38);
  assert.equal(r.totalFederalRemaining, 5878.92);
});

test('2026 Schedule 1-A enforces $25,000 cap and MFS disqualification', () => {
  const cap = calculateSchedule1ATips({
    mode: '1099', filing: 'single', gross: 92000, qualifiedTips: 28000, expenses: 4500, milesH1: 12000, milesH2: 14000
  });
  assert.equal(cap.eligibleTipDeduction, 25000.00);
  assert.equal(cap.federalIncomeTaxSaved, 2400.00);

  const mfs = calculateSchedule1ATips({
    mode: '1099', filing: 'mfs', gross: 45000, qualifiedTips: 18500, expenses: 1800, milesH1: 7000, milesH2: 8000
  });
  assert.equal(mfs.eligibleTipDeduction, 0.00);
  assert.equal(mfs.federalIncomeTaxSaved, 0.00);
});

test('2026 $2,000 Form 1099-NEC threshold vs 2025 $600, 1099-K card exclusion, S-Corp, backup withholding & $400 SE rule', () => {
  const below = evaluate1099Threshold({ year: '2026', payerAmount: 1450 });
  assert.equal(below.formRequired, false);
  assert.equal(below.dueDate, '2027-02-01');
  assert.equal(below.scheduleSeFilingRequired, true);

  const above = evaluate1099Threshold({ year: '2026', payerAmount: 2400 });
  assert.equal(above.formRequired, true);

  const card = evaluate1099Threshold({ year: '2026', payerAmount: 3500, method: 'card' });
  assert.equal(card.formRequired, false);
  assert.equal(card.reason, 'excluded_tpso_1099k_rule');

  const backup = evaluate1099Threshold({ year: '2026', payerAmount: 350, backupWithholding: true });
  assert.equal(backup.formRequired, true);
  assert.equal(backup.scheduleSeFilingRequired, false);
});

test('2026 split mileage calculator splits H1 ($0.725) vs H2 ($0.76) and filters duplicates + personal rows', () => {
  const res = calculateSplitMileage2026([
    { date: '2026-02-15', category: 'Business', purpose: 'DoorDash', miles: 100 },
    { date: '2026-02-15', category: 'Business', purpose: 'DoorDash', miles: 100 },
    { date: '2026-03-10', category: 'Personal', purpose: 'Grocery', miles: 40 },
    { date: '2026-08-20', category: 'Business', purpose: 'Uber Airport', miles: 200 }
  ]);
  assert.equal(res.h1Miles, 100);
  assert.equal(res.h2Miles, 200);
  assert.equal(res.h1Deduction, 72.50);
  assert.equal(res.h2Deduction, 152.00);
  assert.equal(res.totalDeduction, 224.50);
  assert.equal(res.midYearBumpBonus, 7.00);
  assert.equal(res.duplicatesFlagged, 1);
  assert.equal(res.personalFlagged, 1);
});

test('RFC 5545 1040-ES .ics generator emits VALUE=DATE events with 2027 Q4 shift to Jan 18, 2028', () => {
  const ics2027 = generate1040EsIcs('2027', 3009.30);
  assert.match(ics2027, /DTSTART;VALUE=DATE:20280118/);
  assert.match(ics2027, /DTEND;VALUE=DATE:20280119/);
  assert.match(ics2027, /\$3,009\.30/);
});

test('2027 tax calculation applies official IRS Notice 2027-2 ($0.765/mile) business mileage rate', () => {
  const r = calculate1099Tax({ year: '2027', filing: 'single', gross: 50000, milesH1: 4000, milesH2: 6000 });
  assert.equal(r.mileageDeduction, 7650.00);
  assert.equal(r.netProfit, 42350.00);
});

test('2027 Form 1099-NEC / 1099-MISC threshold applies $2,100 per IRS Rev. Proc. 2026-35 §3.52 (not $2,000)', () => {
  const below2027 = evaluate1099Threshold({ year: '2027', payType: 'nec', payerAmount: 2050, method: 'ach' });
  assert.equal(below2027.threshold, 2100);
  assert.equal(below2027.dueDate, '2028-01-31');
  assert.equal(below2027.formRequired, false);
  assert.equal(below2027.reason, 'below_threshold');

  const exact2027 = evaluate1099Threshold({ year: '2027', payType: 'nec', payerAmount: 2100, method: 'ach' });
  assert.equal(exact2027.threshold, 2100);
  assert.equal(exact2027.formRequired, true);
  assert.equal(exact2027.reason, 'meets_or_exceeds_threshold');

  const miscBelow2027 = evaluate1099Threshold({ year: '2027', payType: 'misc', payerAmount: 2050, method: 'ach' });
  assert.equal(miscBelow2027.threshold, 2100);
  assert.equal(miscBelow2027.formRequired, false);

  const royalty2027 = evaluate1099Threshold({ year: '2027', payType: 'royalty', payerAmount: 10, method: 'ach' });
  assert.equal(royalty2027.threshold, 10);
  assert.equal(royalty2027.formRequired, true);

  const backup2027 = evaluate1099Threshold({ year: '2027', payType: 'nec', payerAmount: 350, backupWithholding: true });
  assert.equal(backup2027.formRequired, true);
  assert.equal(backup2027.reason, 'backup_withholding_any_amount');

  // Verify 2025 ($600) and 2026 ($2,000) remain intact
  assert.equal(evaluate1099Threshold({ year: '2025', payerAmount: 600 }).formRequired, true);
  assert.equal(evaluate1099Threshold({ year: '2025', payerAmount: 599 }).formRequired, false);
  assert.equal(evaluate1099Threshold({ year: '2026', payerAmount: 2000 }).formRequired, true);
  assert.equal(evaluate1099Threshold({ year: '2026', payerAmount: 1999 }).formRequired, false);
});

test('Schedule SE Line 4a $400 trigger applies to net earnings (netProfit * 92.35%, i.e., >= $433.14 Schedule C profit)', () => {
  const below = evaluate1099Threshold({ year: '2026', payerAmount: 420, totalAnnualNetProfit: 420 });
  assert.equal(below.scheduleSeFilingRequired, false);
  assert.equal(below.estimatedSeTaxOnTotalNet, 0);

  const above = evaluate1099Threshold({ year: '2026', payerAmount: 434, totalAnnualNetProfit: 434 });
  assert.equal(above.scheduleSeFilingRequired, true);
  assert.ok(above.estimatedSeTaxOnTotalNet > 0);

  const calcBelow = calculate1099Tax({ year: '2026', gross: 420 });
  assert.equal(calcBelow.seBase, 0);
  assert.equal(calcBelow.totalSeTax, 0);
});

test('2027 IRS Rev. Proc. 2026-35 exact brackets & QBI thresholds (HOH 35% $661,350, MFS 32% $264,550, MFS QBI $208,325)', () => {
  const y27 = IRS_PARAMETERS.years['2027'];
  assert.equal(y27.form_1099_nec_threshold, 2100);
  assert.equal(y27.form_1099_misc_general_threshold, 2100);
  assert.equal(y27.qbi_full_threshold.mfs, 208325);
  assert.equal(y27.federal_brackets.hoh[5][0], 661350);
  assert.equal(y27.federal_brackets.mfs[4][0], 264550);
});

test('2026 Schedule 1-A Part II / IRC §224(c) caps 1099 tips at Schedule C net profit minus 50% SE tax & allocable SE health/retirement', () => {
  const r = calculateSchedule1ATips({
    mode: '1099', filing: 'single', gross: 25000, qualifiedTips: 18000, expenses: 10000, allocableSeDeductions: 2000
  });
  assert.equal(r.netProfit, 15000.00);
  assert.equal(r.netIncomeCeiling, 11940.28); // $15,000 - $1,059.72 (50% SE tax) - $2,000 (health ins)
  assert.equal(r.eligibleTipDeduction, 11940.28);
});
