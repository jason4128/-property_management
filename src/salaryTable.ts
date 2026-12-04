/**
 * Taiwan Civil Servant Salary Table (2024/2025 Accurate Values from NTU Personnel PDF)
 */

// 俸額表 (Basic Pay)
// Key is salaryPoint (俸點)
export const BASIC_PAY_TABLE: Record<number, number> = {
  160: 21330,
  170: 22110,
  180: 22890,
  190: 23670,
  200: 24450,
  210: 25230,
  220: 26010,
  230: 26790,
  245: 27960,
  260: 29130,
  280: 30690,
  300: 32250,
  320: 33810,
  330: 34590,
  350: 36150,
  370: 37710,
  385: 38880,
  400: 40050,
  415: 41220,
  430: 42390,
  445: 43560,
  460: 44730,
  475: 45900,
  490: 47070,
  505: 48240,
  520: 49410,
  535: 50580,
  550: 51750,
  565: 52920,
  590: 54870,
  610: 56430,
  630: 57990,
  650: 59550,
  680: 61890,
  710: 64230,
  740: 66570,
  770: 68910,
  800: 71250,
};

// 專業加給 (Professional Allowance - General Administration)
// Key is Rank (職等)
// 註：年功俸等級不影響專業加給，例如「七年功二」仍領「薦任七職等」之加給。
export const PROFESSIONAL_ALLOWANCE_TABLE: Record<string, number> = {
  '委任一職等': 19980,
  '委任二職等': 19980,
  '委任三職等': 20610,
  '委任四職等': 20610,
  '委任五職等': 21330,
  '薦任六職等': 23140,
  '薦任七職等': 24190,
  '薦任八職等': 26460,
  '薦任九職等': 28240,
  '簡任十職等': 32440,
  '簡任十一職等': 34240,
  '簡任十二職等': 36040,
  '簡任十三職等': 38040,
  '簡任十四職等': 40040,
};

// 全民健康保險投保金額分級表及自付保險費 (2026 / 民國115年1月1日起適用，費率 5.17%，自付 30%)
export const HEALTH_INSURANCE_RATE = 0.0517;
export const HEALTH_INSURANCE_SELF_SHARE = 0.30;

export const HEALTH_INSURANCE_GRADES = [
  29500, 30300, 31800, 33300, 34800, 36300, 38200, 40100, 42000, 43900,
  45800, 48200, 50600, 53000, 55400, 57800, 60800, 63800, 66800, 69800,
  72800, 76500, 80200, 83900, 87600, 92100, 96600, 101100, 105600, 110100,
  115500, 120900, 126300, 131700, 137100, 142500, 147900, 150000, 156400, 162800,
  169200, 175600, 182000, 189500, 197000, 204500, 212000, 219500, 228200, 236900,
  245600, 254300, 263000, 273000, 283000, 293000, 303000, 313000
];

// 官方對照表自付額 (勞工負擔：Math.round(投保級距 * 5.17% * 30%))
export const HEALTH_INSURANCE_TABLE: Record<number, number> = {
  29500: 458, 30300: 470, 31800: 493, 33300: 516, 34800: 540,
  36300: 563, 38200: 592, 40100: 622, 42000: 651, 43900: 681,
  45800: 710, 48200: 748, 50600: 785, 53000: 822, 55400: 859,
  57800: 896, 60800: 943, 63800: 990, 66800: 1036, 69800: 1083,
  72800: 1129, 76500: 1187, 80200: 1244, 83900: 1301, 87600: 1359,
  92100: 1428, 96600: 1498, 101100: 1568, 105600: 1638, 110100: 1708,
  115500: 1791, 120900: 1875, 126300: 1959, 131700: 2043, 137100: 2126,
  142500: 2210, 147900: 2294, 150000: 2327, 156400: 2426, 162800: 2525,
  169200: 2624, 175600: 2724, 182000: 2823, 189500: 2939, 197000: 3055,
  204500: 3172, 212000: 3288, 219500: 3404, 228200: 3539, 236900: 3674,
  245600: 3809, 254300: 3944, 263000: 4079, 273000: 4234, 283000: 4389,
  293000: 4544, 303000: 4700, 313000: 4855
};

/**
 * 依「本俸 + 專業加給」對應 2026 (115/1/1) 健保投保級距
 */
export const getHealthInsuranceGrade = (salary: number): number => {
  if (!salary || salary <= 0) return 0;
  for (const grade of HEALTH_INSURANCE_GRADES) {
    if (salary <= grade) return grade;
  }
  return HEALTH_INSURANCE_GRADES[HEALTH_INSURANCE_GRADES.length - 1];
};

/**
 * 計算健保自付額 (依本俸 + 專業加給對應投保級距)
 * 公式：Math.round(投保級距 * 5.17% * 30%)
 */
export const calculateHealthInsurance = (salary: number): number => {
  const grade = getHealthInsuranceGrade(salary);
  if (!grade) return 0;
  return HEALTH_INSURANCE_TABLE[grade] ?? Math.round(grade * HEALTH_INSURANCE_RATE * HEALTH_INSURANCE_SELF_SHARE);
};

// 公教人員保險 保險俸(薪)額及自付保險費計算表 (114年1月1日起適用，非年金D費率：7.22%，自付35% / 補助65%)
export const CIVIL_SERVICE_INSURANCE_RATE = 0.0722;
export const CIVIL_SERVICE_INSURANCE_SELF_SHARE = 0.35;

export const CIVIL_SERVICE_INSURANCE_TABLE: Record<number, { total: number; self: number; gov: number }> = {
  12070: { total: 871, self: 305, gov: 566 },
  12500: { total: 903, self: 316, gov: 587 },
  12930: { total: 934, self: 327, gov: 607 },
  13370: { total: 965, self: 338, gov: 627 },
  13380: { total: 966, self: 338, gov: 628 },
  13920: { total: 1005, self: 352, gov: 653 },
  14460: { total: 1044, self: 365, gov: 679 },
  15000: { total: 1083, self: 379, gov: 704 },
  15540: { total: 1122, self: 393, gov: 729 },
  16090: { total: 1162, self: 407, gov: 755 },
  16630: { total: 1201, self: 420, gov: 781 },
  17390: { total: 1256, self: 440, gov: 816 },
  18160: { total: 1311, self: 459, gov: 852 },
  18920: { total: 1366, self: 478, gov: 888 },
  19690: { total: 1422, self: 498, gov: 924 },
  20460: { total: 1477, self: 517, gov: 960 },
  21220: { total: 1532, self: 536, gov: 996 },
  21990: { total: 1588, self: 556, gov: 1032 },
  22750: { total: 1643, self: 575, gov: 1068 },
  23520: { total: 1698, self: 594, gov: 1104 },
  24290: { total: 1754, self: 614, gov: 1140 },
  25050: { total: 1809, self: 633, gov: 1176 },
  25820: { total: 1864, self: 652, gov: 1212 },
  26580: { total: 1919, self: 672, gov: 1247 },
  27350: { total: 1975, self: 691, gov: 1284 },
  28120: { total: 2030, self: 711, gov: 1319 },
  29270: { total: 2113, self: 740, gov: 1373 },
  30410: { total: 2196, self: 769, gov: 1427 },
  31560: { total: 2279, self: 798, gov: 1481 },
  32710: { total: 2362, self: 827, gov: 1535 },
  33860: { total: 2445, self: 856, gov: 1589 },
  35010: { total: 2528, self: 885, gov: 1643 },
  36160: { total: 2611, self: 914, gov: 1697 },
  37310: { total: 2694, self: 943, gov: 1751 },
  38460: { total: 2777, self: 972, gov: 1805 },
  39610: { total: 2860, self: 1001, gov: 1859 },
  40760: { total: 2943, self: 1030, gov: 1913 },
  41900: { total: 3025, self: 1059, gov: 1966 },
  44970: { total: 3247, self: 1136, gov: 2111 },
  46500: { total: 3357, self: 1175, gov: 2182 },
  48030: { total: 3468, self: 1214, gov: 2254 },
  49560: { total: 3578, self: 1252, gov: 2326 },
  51100: { total: 3689, self: 1291, gov: 2398 },
  52630: { total: 3800, self: 1330, gov: 2470 },
  54160: { total: 3910, self: 1369, gov: 2541 },
  55690: { total: 4021, self: 1407, gov: 2614 },
  57220: { total: 4131, self: 1446, gov: 2685 },
  59520: { total: 4297, self: 1504, gov: 2793 },
  60290: { total: 4353, self: 1524, gov: 2829 },
  63570: { total: 4590, self: 1607, gov: 2983 },
  109520: { total: 7907, self: 2767, gov: 5140 },
};

/**
 * 計算公教人員保險自付額 (依本俸/保險俸額)
 * 公式：每月應繳保險費 = Math.round(本俸 * 7.22%)；自付部分 = Math.round(每月應繳保險費 * 35%)
 */
export const calculateCivilServiceInsurance = (basicPay: number): number => {
  if (!basicPay || basicPay <= 0) return 0;
  const exactRow = CIVIL_SERVICE_INSURANCE_TABLE[basicPay];
  if (exactRow) return exactRow.self;
  const totalMonthlyPremium = Math.round(basicPay * CIVIL_SERVICE_INSURANCE_RATE);
  return Math.round(totalMonthlyPremium * CIVIL_SERVICE_INSURANCE_SELF_SHARE);
};

// 公務人員退休撫卹基金繳納金額對照表（114年1月1日生效，提撥總額 = 本俸 × 2 × 15% 四捨五入；個人自繳 = 總額 × 35% 四捨五入）
export const PENSION_FUND_RATE = 0.15;
export const PENSION_FUND_SELF_SHARE = 0.35;

export const PENSION_FUND_TABLE: Record<number, { total: number; self: number; gov: number }> = {
  12070: { total: 3621, self: 1267, gov: 2354 },
  12500: { total: 3750, self: 1313, gov: 2437 },
  12930: { total: 3879, self: 1358, gov: 2521 },
  13370: { total: 4011, self: 1404, gov: 2607 },
  13380: { total: 4014, self: 1405, gov: 2609 },
  13920: { total: 4176, self: 1462, gov: 2714 },
  14460: { total: 4338, self: 1518, gov: 2820 },
  15000: { total: 4500, self: 1575, gov: 2925 },
  15540: { total: 4662, self: 1632, gov: 3030 },
  16090: { total: 4827, self: 1689, gov: 3138 },
  16630: { total: 4989, self: 1746, gov: 3243 },
  17390: { total: 5217, self: 1826, gov: 3391 },
  18160: { total: 5448, self: 1907, gov: 3541 },
  18920: { total: 5676, self: 1987, gov: 3689 },
  19690: { total: 5907, self: 2067, gov: 3840 },
  20460: { total: 6138, self: 2148, gov: 3990 },
  21220: { total: 6366, self: 2228, gov: 4138 },
  21990: { total: 6597, self: 2309, gov: 4288 },
  22750: { total: 6825, self: 2389, gov: 4436 },
  23520: { total: 7056, self: 2470, gov: 4586 },
  24290: { total: 7287, self: 2550, gov: 4737 },
  25050: { total: 7515, self: 2630, gov: 4885 },
  25820: { total: 7746, self: 2711, gov: 5035 },
  26580: { total: 7974, self: 2791, gov: 5183 },
  27350: { total: 8205, self: 2872, gov: 5333 },
  28120: { total: 8436, self: 2953, gov: 5483 },
  29270: { total: 8781, self: 3073, gov: 5708 },
  30410: { total: 9123, self: 3193, gov: 5930 },
  31560: { total: 9468, self: 3314, gov: 6154 },
  32710: { total: 9813, self: 3435, gov: 6378 },
  33860: { total: 10158, self: 3555, gov: 6603 },
  35010: { total: 10503, self: 3676, gov: 6827 },
  36160: { total: 10848, self: 3797, gov: 7051 },
  37310: { total: 11193, self: 3918, gov: 7275 },
  38460: { total: 11538, self: 4038, gov: 7500 },
  39610: { total: 11883, self: 4159, gov: 7724 },
  40760: { total: 12228, self: 4280, gov: 7948 },
  41900: { total: 12570, self: 4400, gov: 8170 },
  44970: { total: 13491, self: 4722, gov: 8769 },
  46500: { total: 13950, self: 4883, gov: 9067 },
  48030: { total: 14409, self: 5043, gov: 9366 },
  49560: { total: 14868, self: 5204, gov: 9664 },
  51100: { total: 15330, self: 5366, gov: 9964 },
  52630: { total: 15789, self: 5526, gov: 10263 },
  54160: { total: 16248, self: 5687, gov: 10561 },
  55690: { total: 16707, self: 5847, gov: 10860 },
  57220: { total: 17166, self: 6008, gov: 11158 },
  59520: { total: 17856, self: 6250, gov: 11606 },
  60290: { total: 18087, self: 6330, gov: 11757 },
  63570: { total: 19071, self: 6675, gov: 12396 },
};

/**
 * 計算退撫基金個人自繳額 (依本俸/俸額)
 * 公式：基金提撥總額 = Math.round(本俸 * 2 * 15%)；個人自繳部份 = Math.round(基金提撥總額 * 35%)
 */
export const calculatePensionFund = (basicPay: number): number => {
  if (!basicPay || basicPay <= 0) return 0;
  const exactRow = PENSION_FUND_TABLE[basicPay];
  if (exactRow) return exactRow.self;
  const totalContribution = Math.round(basicPay * 2 * PENSION_FUND_RATE);
  return Math.round(totalContribution * PENSION_FUND_SELF_SHARE);
};

// 二代健保補充保費 (獎金)
// 費率 2.11%；免扣門檻 = 當月健保投保金額 × 4 倍；費基 = min(max(0, 全年累計獎金 - 免扣門檻), 本次發放獎金, 10,000,000)
export const SUPPLEMENTARY_HEALTH_INSURANCE_RATE = 0.0211;
export const SUPPLEMENTARY_HEALTH_EXEMPTION_MULTIPLIER = 4;
export const SUPPLEMENTARY_HEALTH_MAX_BASE = 10_000_000;

export const calculateSupplementaryHealthInsurance = (
  healthGrade: number,
  cumulativeAnnualBonus: number,
  currentMonthBonus: number
) => {
  const bonusLimit = healthGrade > 0 ? healthGrade * SUPPLEMENTARY_HEALTH_EXEMPTION_MULTIPLIER : 0;
  if (!healthGrade || healthGrade <= 0 || !currentMonthBonus || currentMonthBonus <= 0) {
    return {
      bonusLimit,
      excessOverLimit: 0,
      feeBase: 0,
      supplementaryPremium: 0,
    };
  }
  const excessOverLimit = Math.max(0, cumulativeAnnualBonus - bonusLimit);
  const feeBase = Math.min(excessOverLimit, currentMonthBonus, SUPPLEMENTARY_HEALTH_MAX_BASE);
  const supplementaryPremium = Math.round(feeBase * SUPPLEMENTARY_HEALTH_INSURANCE_RATE);
  return {
    bonusLimit,
    excessOverLimit,
    feeBase,
    supplementaryPremium,
  };
};

// 保險費率與負擔比例
// 公保: 本俸 * 7.22% (四捨五入) * 35% (四捨五入，自付)
// 健保: 投保級距 * 5.17% * 30% (四捨五入，自付；投保級距依 本俸 + 專業加給 對應)
// 退撫: (本俸 * 2) * 15% (四捨五入) * 35% (四捨五入，自付)
// 註：政府負擔部分不計入薪資扣除額
export const calculateExpectedDeductions = (basicPay: number, professionalAllowance: number = 0) => {
  // 1. 公保 (Civil Service Insurance)
  // 基數為「本俸」，非年金D費率 7.22%，自付 35%
  // 例：38,460 * 7.22% = 2,776.81 -> 2,777；2,777 * 35% = 971.95 -> 972
  const civilServiceInsurance = calculateCivilServiceInsurance(basicPay);
  
  // 2. 退撫基金 (Pension Fund)
  // 基數為「本俸 * 2」，費率 15% (四捨五入)，自付 35% (四捨五入)
  // 例：38,460 * 2 * 15% = 11,538；11,538 * 35% = 4,038.3 -> 4,038
  const pensionFund = calculatePensionFund(basicPay);
  
  // 3. 健保 (Health Insurance)
  // 基數為「本俸 + 專業加給」，對應 115 年起投保級距，費率 5.17%，自付 30% (四捨五入)
  const insuranceSalary = basicPay + professionalAllowance;
  const healthInsurance = calculateHealthInsurance(insuranceSalary);
  
  return {
    civilServiceInsurance,
    pensionFund,
    healthInsurance
  };
};
