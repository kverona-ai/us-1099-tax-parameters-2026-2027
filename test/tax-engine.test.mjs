import test from 'node:test';
import assert from 'node:assert/strict';
import {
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
