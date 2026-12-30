# US 1099 & Self-Employment Tax Parameters Dataset & Verifier (2026–2027 IRS / SSA)

[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](./LICENSE)
[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25655740.svg)](https://doi.org/10.5281/zenodo.25655740)
[![Hugging Face Dataset](https://img.shields.io/badge/Hugging%20Face-Dataset-ffd21e.svg)](https://huggingface.co/datasets/willzero200/us-1099-tax-parameters-2026-2027)
[![IRS Tax Years](https://img.shields.io/badge/IRS%20Tax%20Years-2026%20%26%202027-0d9f6e.svg)](./data/irs-2026-2027-parameters.json)
[![Node Tests](https://img.shields.io/badge/Dependencies-Zero-blue.svg)](./package.json)

Open, primary-source **2026 & 2027 US 1099 independent contractor tax parameters** (`JSON` + `CSV`) and a **zero-dependency ES module verification engine** built and maintained by **[1099Stub.com](https://1099stub.com/)** (operated by **kverona LLC**).

- **CERN / Zenodo Permanent Archival DOI:** https://doi.org/10.5281/zenodo.25655740
- **Hugging Face Dataset Mirror:** https://huggingface.co/datasets/willzero200/us-1099-tax-parameters-2026-2027
- **Engineering Deep Dive (DEV Community):** https://dev.to/eliowang/2026-us-1099-tax-rules-in-code-schedule-1-a-no-tax-on-tips-2000-1099-nec-0725076-split-2845

Use this repository to audit, benchmark, or embed exact 2026 & 2027 US self-employment calculations—including four major 2026 tax-season rule shifts that most legacy online calculators still get wrong:

1. **2026 IRS Schedule 1-A "No Tax on Tips" (`IRC §224`) + Form 8995 QBI Sequencing:** Enforces the `$25,000` annual cap, Schedule C net-profit cap, `$150k`/`$300k` MAGI phase-out, Married Filing Separately disqualification, **exact Form 8995 QBI taxable-income ceiling interaction**, and explicitly separates **15.3% Schedule SE tax** (still owed on 100% of tips!) from federal income tax savings.
2. **2026 `$2,000` & 2027 `$2,100` Form 1099-NEC / 1099-MISC Threshold & IRC §7503 Deadline Shift:** Models the jump from `$600` (2025) to **`$2,000`** (2026, OBBBA) and **`$2,100`** (2027, **IRS Rev. Proc. 2026-35 §3.52**), the Sunday shift to **Monday, February 1, 2027**, credit-card/TPSO Form 1099-K exclusions, corporate exemptions (excluding legal/medical), 24% backup withholding (`$1+`), and the **`$400` Schedule SE net-earnings trigger** (`92.35% × Schedule C profit >= $400`).
3. **2026 Mid-Year Split & Official 2027 IRS Standard Mileage Rates:** Separates Jan 1–Jun 30, 2026 (**`$0.725/mile`**, IRS Notice 2026-10) from Jul 1–Dec 31, 2026 (**`$0.76/mile`**, IRS Announcement 2026-11), and includes the newly announced **2027 official rate of `$0.765/mile`** (**IRS IR-2026-155 / Notice 2027-2**, effective Jan 1, 2027; `36¢/mi` depreciation, `$0.225` medical, `$0.14` charitable, `$62,200` FAVR cap).
4. **Combined W-2 + 1099 OASDI Cap & Form 8959 Additional Medicare Exclusion:** Enforces the official SSA wage base (**`$184,500`** in 2026; **`$192,300`** in 2027) across stacked W-2 + 1099 earnings and strictly excludes the `0.9%` Form 8959 surtax from the `50%` above-the-line Schedule 1 SE deduction.

---

## Live Browser-Local Interactive Tools (100% Free, 0 KB Uploaded)

Every calculation verified in this repository powers the live, client-side tools at **[1099Stub.com](https://1099stub.com/)**:

- **2026 & 2027 1099 Tax Calculator (50 States + DC):** https://1099stub.com/1099-tax-calculator (Español: https://1099stub.com/es/calculadora-impuestos-1099)
- **2026 No Tax on Tips Calculator (IRS Schedule 1-A):** https://1099stub.com/no-tax-on-tips-calculator
- **2026 `$2,000` Form 1099-NEC Threshold & Missing Form Checker:** https://1099stub.com/1099-threshold-checker
- **2026 & 2027 Split-Rate Mileage Deduction Calculator (`$0.725`/`$0.76` & `$0.765` CSV Converter):** https://1099stub.com/mileage-deduction-calculator
- **2026 & 2027 S-Corp vs. LLC Tax Savings Calculator (QBI + 50-State Entity Fees):** https://1099stub.com/s-corp-tax-calculator
- **Free Self-Employed Profit & Loss (P&L) Statement Generator (PDF/CSV):** https://1099stub.com/profit-and-loss-generator
- **Free Watermark-Free 1099 Pay Stub Generator (EN & ES):** https://1099stub.com/ · https://1099stub.com/es
- **Gig-Driver Dedicated Calculators:** [DoorDash Tax Calculator](https://1099stub.com/doordash-tax-calculator) · [Uber & Lyft Tax Calculator](https://1099stub.com/uber-tax-calculator) · [Multi-Payer 1099-NEC Calculator](https://1099stub.com/1099-nec-tax-calculator) · [Quarterly 1040-ES & Safe Harbor Calculator](https://1099stub.com/quarterly-tax-calculator)

---

## Primary IRS & SSA Source Summary (`2026` vs. `2027`)

| Parameter | Tax Year 2026 (`Rev. Proc. 2025-32` + OBBBA) | Tax Year 2027 (`Rev. Proc. 2026-35`) | Primary Authority |
| :--- | :---: | :---: | :--- |
| **Standard Deduction (Single / MFJ / HOH)** | `$16,100` / `$32,200` / `$24,150` | `$16,600` / `$33,200` / `$24,925` | IRS Rev. Proc. 2025-32 & 2026-35 |
| **Social Security (OASDI) Combined Wage Base** | **`$184,500`** | **`$192,300`** | SSA.gov Contribution & Benefit Base |
| **Form 1099-NEC / 1099-MISC Threshold** | **`$2,000`** *(up from `$600`)* | **`$2,100`** *(Rev. Proc. 2026-35 §3.52)* | OBBBA / IRS Rev. Proc. 2026-35 §3.52 |
| **Form 1099-NEC Recipient Due Date** | **Mon, Feb 1, 2027** *(IRC §7503)* | Mon, Jan 31, 2028 | IRC §7503 (Jan 31, 2027 is Sunday) |
| **Standard Business Mileage Rate** | **`$0.725` H1 / `$0.76` H2** | **`$0.765/mile`** (`36¢` depr.) | IRS Notice 2026-10, Ann. 2026-11 & **Notice 2027-2** |
| **Schedule 1-A Qualified Tips Max Deduction** | **`$25,000`** *(Fed Income Tax only)* | **`$25,000`** *(2025–2028)* | IRC §224 / IRS Schedule 1-A |
| **Section 199A QBI Full Threshold (Single / MFS / MFJ)** | `$201,750` / `$201,775` / `$403,500` | `$208,300` / `$208,325` / `$416,600` | IRS Rev. Proc. 2025-32 §3.26 & 2026-35 §3.28 |
| **Solo 401(k) Deferral / §415(c) Total Cap** | `$24,500` / `$72,000` | `$25,500` / `$75,000` | IRS Notice 2025-67 & Notice 2026-66 |
| **Schedule SE Filing Trigger** | **`$400` net earnings** | **`$400` net earnings** | IRS Schedule SE Instructions |

---

## Worked 2026 Verification Benchmarks (`data/worked-benchmarks-2026.csv`)

| Scenario (2026 Single, TX `0%` State) | Gross / Tips | Net Profit | Sch. 1-A Ded. | **Fed. Income Tax Saved** | **Schedule SE Tax** | **Total 2026 Fed. Tax** |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Freelancer Baseline (`$60k`)** | `$60,000` / `$0` | `$60,000.00` | `$0.00` | `$0.00` | `$8,477.73` | **`$12,037.20`** |
| **DoorDash Driver (TTOC 804)** | `$45,000` / `$18,500` | `$32,045.00` | `$18,500.00` | **`$1,094.49`** | **`$4,527.81`** (`$2,613.97` tips SE) | **`$4,527.81`** |
| **Uber Driver (TTOC 802)** | `$56,000` / `$11,200` | `$37,390.00` | `$11,200.00` | **`$946.38`** | **`$5,283.04`** | **`$5,878.92`** |
| **W-2 `$52k` + DoorDash `$24k`** | `$24,000` / `$10,500` | `$17,222.50` | `$10,500.00` | **`$1,260.00`** | **`$2,433.46`** | **`$6,770.02`** |
| **High-Volume `$92k` (`$25k` Cap)** | `$92,000` / `$28,000` | `$68,160.00` | `$25,000.00` | **`$2,400.00`** | **`$9,630.70`** | **`$11,518.19`** |
| **W-2 `$150k` + 1099 `$60k` (Cap + 8959)** | `$60,000` / `$0` | `$60,000.00` | `$0.00` | `$0.00` | `$5,933.58` *(incl. `$48.69` 8959)* | **`$41,622.63`** |

---

## Quick Start & Automated Verification

Requires Node.js `>= 18` (zero external dependencies):

```bash
git clone https://github.com/kverona-ai/us-1099-tax-parameters-2026-2027.git
cd us-1099-tax-parameters-2026-2027
npm test
```

```js
import { calculateSchedule1ATips, calculateSplitMileage2026 } from './src/tax-engine.mjs';

const dd = calculateSchedule1ATips({
  mode: '1099',
  filing: 'single',
  gross: 45000,
  qualifiedTips: 18500,
  expenses: 1800,
  milesH1: 7000,
  milesH2: 8000
});
console.log(dd);
// { netProfit: 32045, eligibleTipDeduction: 18500, federalIncomeTaxSaved: 1094.49, scheduleSeTaxOwed: 4527.81, ... }
```

## Disclaimer

Educational engineering reference and dataset only—not certified public accounting, tax filing, or legal advice. Always confirm final return figures with primary IRS instructions or a licensed CPA/EA.
