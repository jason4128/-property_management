import { Insurance, InsuranceProfile, InsuranceClause, RateTableRow } from '../types';

export const DEFAULT_DCF_CLAUSES: InsuranceClause[] = [
  {
    id: 'dcf_clause_16',
    articleNo: '第 16 條',
    clauseTitle: '加倍關懷住院保險金的給付',
    friendlyName: '一般病房',
    category: '疾病或意外',
    frequency: '每次',
    payoutType: 'ratio',
    payoutMultiplier: 0.01, // 20萬 * 0.01 = 2,000 元/日
    conditionNote: '呼吸衰竭、慢性腎衰竭、燒燙傷面積大於全身 20%、顏面燒燙傷合併五官功能障礙者、重大器官或造血幹細胞移植、多發性硬化症、運動神經元疾病、肝硬化、重大創傷且其嚴重程度到達指定分數、重症肌無力症、脊髓損傷或病變所引起之併發症，5 日以上適用、投保第 2 年以上適用、每年最多理賠 5 次。',
    originalLegalText: `第十六條【加倍關懷住院保險金的給付】
被保險人於本契約有效期間內且在保險責任開始日以後，因疾病或意外傷害事故經醫院醫師診斷確定罹患或遭受符合附表二所列重大傷病之一，並於醫院接受住院診療達五日以上（含五日）者，本公司按投保金額之百分之一乘以住院日數，給付「加倍關懷住院保險金」。
前項每次住院診療給付日數最高以三十日為限，每一保單年度給付日數最高以九十日為限，每年最多理賠五次。
被保險人於投保第一保單年度罹患重大傷病者，不負給付本條各項保險金之責。`
  },
  {
    id: 'dcf_clause_13',
    articleNo: '第 13 條',
    clauseTitle: '身故保險金的給付',
    friendlyName: '身故',
    category: '疾病或意外',
    frequency: '終身理賠一次',
    payoutType: 'ratio',
    payoutMultiplier: 1.0, // 20 萬
    formulaExplanation: '「總繳保費 × 1.02 倍」和「{coverage} 萬」取大者理賠。',
    conditionNote: '「總繳保費 × 1.02 倍」和「{coverage} 萬」取大者理賠。',
    originalLegalText: `第十三條【身故保險金或喪葬費用保險金的給付】
被保險人於本契約有效期間內身故者，本公司按身故當時之下列二者取其較大者給付「身故保險金」：
一、應繳保險費總額之一點零二倍。
二、投保金額。
訂立本契約時，以受監護宣告尚未撤銷者為被保險人，其身故保險金變更為喪葬費用保險金。`
  },
  {
    id: 'dcf_clause_14_2',
    articleNo: '第 14 條',
    clauseTitle: '重大傷病保險金的給付',
    friendlyName: '重大傷病 第二保單年度起 (一般重大傷病)',
    category: '重大傷病',
    frequency: '終身理賠一次',
    payoutType: 'ratio',
    payoutMultiplier: 1.0, // 20 萬
    formulaExplanation: '投保第 2 年以上適用。「總繳保費 × 1.02 倍」和「{coverage} 萬」取大者理賠。',
    conditionNote: '投保第 2 年以上適用。\n「總繳保費 × 1.02 倍」和「{coverage} 萬」取大者理賠。',
    originalLegalText: `第十四條【重大傷病保險金的給付】
被保險人於本契約有效期間內且在保險責任開始日以後，經醫院醫師診斷確定初次罹患或遭受重大傷病，並取得全民健康保險重大傷病證明者，本公司按下列約定給付「重大傷病保險金」，本契約效力即行終止：
一、第一保單年度：按投保金額之百分之二十給付。
二、第二保單年度起：按「應繳保險費總額之一點零二倍」或「投保金額」兩者取其較大者給付。`
  },
  {
    id: 'dcf_clause_14_1',
    articleNo: '第 14 條',
    clauseTitle: '重大傷病保險金的給付',
    friendlyName: '重大傷病 第一保單年度',
    category: '重大傷病',
    frequency: '終身理賠一次',
    payoutType: 'ratio',
    payoutMultiplier: 0.2, // 20 萬 * 0.2 = 4 萬
    formulaExplanation: '投保第 1 年適用。',
    conditionNote: '投保第 1 年適用。',
    originalLegalText: `第十四條【重大傷病保險金的給付】
一、第一保單年度：按投保金額之百分之二十給付。`
  },
  {
    id: 'dcf_clause_14_mental',
    articleNo: '第 14 條',
    clauseTitle: '重大傷病保險金的給付',
    friendlyName: '重大傷病 慢性精神病',
    category: '重大傷病',
    frequency: '終身理賠一次',
    payoutType: 'ratio',
    payoutMultiplier: 0.2, // 20 萬 * 0.2 = 4 萬
    formulaExplanation: '慢性精神病。「總繳保費 × 1.02 倍」和「{coverage * 0.2} 萬」取大者理賠。',
    conditionNote: '慢性精神病。\n「總繳保費 × 1.02 倍」和「{coverage * 0.2} 萬」取大者理賠。',
    originalLegalText: `第十四條【重大傷病保險金的給付】
若被保險人所罹患之重大傷病為全民健康保險重大傷病範圍之「慢性精神病」者，無論保單年度，本公司按「應繳保險費總額之一點零二倍」或「投保金額之百分之二十」兩者取其大者給付，本契約效力即行終止。`
  },
  {
    id: 'dcf_clause_15',
    articleNo: '第 15 條',
    clauseTitle: '特定重大傷病保險金的給付',
    friendlyName: '特定重大傷病',
    category: '特定傷病',
    frequency: '終身理賠一次',
    payoutType: 'ratio',
    payoutMultiplier: 0.2, // 多賠 4 萬
    amountDescription: '多賠 4 萬',
    formulaExplanation: '若符合特定重大傷病範圍，除給付重大傷病保險金外，額外按投保金額百分之二十給付。',
    conditionNote: '燒燙傷面積大於全身 20%、顏面燒燙傷合併五官功能障礙者、重大器官或造血幹細胞移植、重大創傷且其嚴重程度到達指定分數。',
    originalLegalText: `第十五條【特定重大傷病保險金的給付】
被保險人於本契約有效期間內且在保險責任開始日以後，經醫院醫師初次診斷確定罹患附表一所列「特定重大傷病」之一者，本公司除依第十四條約定給付重大傷病保險金外，另按投保金額之百分之二十給付「特定重大傷病保險金」。`
  },
  {
    id: 'dcf_clause_17',
    articleNo: '第 17 條',
    clauseTitle: '祝壽保險金的給付',
    friendlyName: '祝壽保險金',
    category: '其他',
    frequency: '終身理賠一次',
    payoutType: 'ratio',
    payoutMultiplier: 1.0, // 20 萬
    formulaExplanation: '達 100 歲適用。「總繳保費 × 1.02 倍」和「{coverage} 萬」取大者理賠。',
    conditionNote: '達 100 歲適用。\n「總繳保費 × 1.02 倍」和「{coverage} 萬」取大者理賠。',
    originalLegalText: `第十七條【祝壽保險金的給付】
被保險人於本契約有效期間內年齡到達一百歲之保單週年日仍生存者，本公司按下列二者取其較大者給付「祝壽保險金」，本契約效力即行終止：
一、應繳保險費總額之一點零二倍。
二、投保金額。`
  }
];

export const DEFAULT_INSURANCE_PROFILES: InsuranceProfile[] = [
  {
    id: 'profile_self',
    name: '本人',
    relationship: 'self',
    gender: '男',
    age: 37,
    occupationClass: '職等1 (內勤人員、教師、家庭主婦等)',
    planTitle: '個人完整保障規劃',
    note: '包含實支實付醫療險、重大傷病與終身防癌保障'
  },
  {
    id: 'profile_wife',
    name: '老婆',
    relationship: 'spouse',
    gender: '女',
    age: 35,
    occupationClass: '職等1 (內勤人員、教師、家庭主婦等)',
    planTitle: '配偶雙實支醫療規劃',
    note: '針對女性特有癌症與雙實支醫療雜費補充'
  },
  {
    id: 'profile_baby',
    name: '李屁寶',
    relationship: 'child',
    gender: '女',
    age: 0,
    occupationClass: '職等1 (內勤人員、教師、家庭主婦等)',
    planTitle: '寶寶',
    note: '新生兒黃金投保期：全球人壽完整重大傷病與雙實支醫療規劃'
  }
];

export const OCCUPATION_CLASSES = [
  '職等1 (內勤人員、教師、家庭主婦等)',
  '職等2 (外勤業務、農夫、技術員等)',
  '職等3 (計程車司機、製造業工人等)',
  '職等4 (警察、大卡車司機等)',
  '職等5 (高空作業、鐵工、礦工等)',
  '職等6 (特勤防暴、航空空勤等)'
];

// Exact total annual premium by age for baby plan (ages 0 to 69) from screenshot 4
export const BABY_TOTAL_PREMIUMS_BY_AGE: Record<number, number> = {
  0: 17787, 1: 17257, 2: 16370, 3: 15530, 4: 14890, 5: 12036, 6: 11776, 7: 11356, 8: 11556, 9: 11556,
  10: 11700, 11: 11900, 12: 11927, 13: 12161, 14: 12395, 15: 14314, 16: 15735, 17: 15815, 18: 15895, 19: 15975,
  20: 19716, 21: 19836, 22: 19956, 23: 20136, 24: 20356, 25: 27486, 26: 28066, 27: 28706, 28: 29166, 29: 29706,
  30: 37445, 31: 38145, 32: 38945, 33: 39665, 34: 40265, 35: 44933, 36: 45873, 37: 46933, 38: 47953, 39: 49113,
  40: 56571, 41: 58251, 42: 59871, 43: 61411, 44: 63071, 45: 73853, 46: 75393, 47: 76933, 48: 78473, 49: 80013,
  50: 91117, 51: 92237, 52: 93357, 53: 94477, 54: 95537, 55: 108438, 56: 109558, 57: 110718, 58: 111998, 59: 113358,
  60: 132306, 61: 133766, 62: 135266, 63: 136606, 64: 137986, 65: 155328, 66: 156508, 67: 157688, 68: 159168, 69: 160648
};

// Generate realistic trend JSON for policy codes matching baby plan screenshots
export const generatePolicyTrend = (code: string, firstYearPrem: number, currentAge: number = 0, termYears: number = 30) => {
  const trend: { age: number; premium: number }[] = [];
  
  for (let age = currentAge; age <= 75; age++) {
    let prem = firstYearPrem;
    
    if (code === 'DCF') {
      // 30-year level term
      prem = (age - currentAge < termYears) ? 3260 : 0;
    } else if (code === 'XDE') {
      // 重大傷病
      if (age < 5) prem = Math.round(5220 - age * 300);
      else if (age < 15) prem = Math.round(2500 + (age - 5) * 60);
      else if (age < 25) prem = Math.round(3400 + (age - 15) * 40);
      else if (age < 35) prem = Math.round(4500 + (age - 25) * 250);
      else if (age < 45) prem = Math.round(8200 + (age - 35) * 350);
      else if (age < 55) prem = Math.round(14500 + (age - 45) * 750);
      else if (age < 65) prem = Math.round(27000 + (age - 55) * 1200);
      else prem = Math.round(51000 + (age - 65) * 2200);
    } else if (code === 'XHD') {
      // 實分鑫安
      if (age < 5) prem = Math.round(3047 - age * 80);
      else if (age < 15) prem = Math.round(2200 + (age - 5) * 40);
      else if (age < 25) prem = Math.round(3000 + (age - 15) * 100);
      else if (age < 35) prem = Math.round(6800 + (age - 25) * 200);
      else if (age < 50) prem = Math.round(10500 + (age - 35) * 450);
      else prem = Math.round(22000 + (age - 50) * 900);
    } else if (code === 'XHO') {
      // 自負額醫療
      if (age < 5) prem = Math.round(2001 - age * 50);
      else if (age < 20) prem = Math.round(1600 + (age - 5) * 70);
      else if (age < 35) prem = Math.round(2662 + (age - 20) * 120);
      else if (age < 50) prem = Math.round(5200 + (age - 35) * 250);
      else prem = Math.round(11000 + (age - 50) * 500);
    } else if (code === 'NIR') {
      // 健康保險附約
      if (age < 5) prem = Math.round(1688 - age * 30);
      else if (age < 20) prem = Math.round(1500 + (age - 5) * 24);
      else if (age < 35) prem = Math.round(1855 + (age - 20) * 40);
      else if (age < 50) prem = Math.round(2800 + (age - 35) * 100);
      else prem = Math.round(5500 + (age - 50) * 200);
    } else if (code === 'XTK') {
      // 壽險附約 (只到14歲)
      prem = age < 15 ? 221 : 0;
    } else if (code === 'XAB') {
      // 兒童傷害失能
      if (age < 15) prem = 300;
      else if (age < 25) prem = 1640;
      else prem = 1640;
    } else if (code === 'XMBN') {
      // 傷害醫療 (平準)
      prem = 1630;
    } else if (code === 'XCF') {
      // 防癌
      if (age < 15) prem = Math.round(420 + age * 15);
      else if (age < 25) prem = Math.round(800 + (age - 15) * 30);
      else if (age < 40) prem = Math.round(1300 + (age - 25) * 120);
      else if (age < 55) prem = Math.round(4000 + (age - 40) * 300);
      else prem = Math.round(10000 + (age - 55) * 800);
    } else {
      // Default: level if term > 1, otherwise gradual natural increase
      if (termYears > 1) {
        prem = (age - currentAge < termYears) ? firstYearPrem : 0;
      } else {
        prem = Math.round(firstYearPrem * (1 + Math.max(0, age - currentAge) * 0.035));
      }
    }
    
    trend.push({ age, premium: prem });
  }

  return trend;
};

// Initial baby sample policies as in screenshot 2
export const BABY_SAMPLE_POLICIES: Partial<Insurance>[] = [
  {
    provider: '全球人壽',
    name: '醫卡好重大傷病終身健康保險 (DCF)',
    code: 'DCF',
    type: '重大傷病險',
    policyCategory: 'main',
    coveragePeriod: 'lifetime',
    targetPerson: '李屁寶',
    planTerm: '30年期',
    planCoverage: '20 萬',
    firstYearPremium: 3260,
    minCoverage: 20,
    maxCoverage: 200,
    defaultCoverage: 20,
    paymentTerms: ['30年期', '20年期', '15年期', '10年期'],
    defaultPaymentTerm: '30年期',
    popularCount: 1958,
    waitingPeriodNote: '等待期：一般疾病 30 天、癌症 90 天',
    clauses: DEFAULT_DCF_CLAUSES,
    link: 'https://www.transglobe.com.tw',
    dmUrl: 'https://www.transglobe.com.tw',
    clauseDocUrl: 'https://www.transglobe.com.tw',
    rateDocUrl: 'https://www.transglobe.com.tw',
    description: '涵蓋全民健保重大傷病範圍，終身保障，30年繳費期滿享有終身守護'
  },
  {
    provider: '全球人壽',
    name: '醫卡讚重大傷病一年期健康保險附約 (XDE)',
    code: 'XDE',
    type: '重大傷病險',
    policyCategory: 'rider',
    targetPerson: '李屁寶',
    planTerm: '一年期',
    planCoverage: '180 萬',
    firstYearPremium: 5220,
    coverageType: 'amount',
    minCoverage: 50,
    maxCoverage: 200,
    coverageStep: 10,
    defaultCoverage: 180,
    link: 'https://www.transglobe.com.tw',
    description: '彈性高保額重大傷病一次金，確診即付，減輕早期醫療經濟壓力'
  },
  {
    provider: '全球人壽',
    name: '實分鑫安醫療費用健康保險附約 (XHD)',
    code: 'XHD',
    type: '實支實付醫療險',
    policyCategory: 'rider',
    targetPerson: '李屁寶',
    planTerm: '一年期',
    planCoverage: '計劃3',
    firstYearPremium: 3047,
    coverageType: 'plan',
    planOptions: ['計劃1', '計劃2', '計劃3', '計劃4'],
    defaultPlan: '計劃3',
    link: 'https://www.transglobe.com.tw',
    description: '實支實付醫療費用保障，涵蓋住院雜費與手術費用'
  },
  {
    provider: '全球人壽',
    name: '全心全意自負額醫療費用健康保險附約 (XHO)',
    code: 'XHO',
    type: '自負額醫療險',
    policyCategory: 'rider',
    targetPerson: '李屁寶',
    planTerm: '一年期',
    planCoverage: '計劃4A',
    firstYearPremium: 2001,
    coverageType: 'plan',
    planOptions: ['計劃2A', '計劃3A', '計劃4A', '計劃5A'],
    defaultPlan: '計劃4A',
    link: 'https://www.transglobe.com.tw',
    description: '自負額銜接超額醫療雜費，提高大病住院給付上限'
  },
  {
    provider: '全球人壽',
    name: '健康保險附約 (NIR)',
    code: 'NIR',
    type: '住院日額醫療險',
    policyCategory: 'rider',
    targetPerson: '李屁寶',
    planTerm: '一年期',
    planCoverage: 'HI-05',
    firstYearPremium: 1688,
    coverageType: 'plan',
    planOptions: ['HI-02', 'HI-03', 'HI-05', 'HI-10'],
    defaultPlan: 'HI-05',
    link: 'https://www.transglobe.com.tw',
    description: '定額病房日額津貼，補償父母請假看護照顧薪資損失'
  },
  {
    provider: '全球人壽',
    name: '守護童心一年期定期壽險附約 (XTK)',
    code: 'XTK',
    type: '定期壽險',
    policyCategory: 'rider',
    targetPerson: '李屁寶',
    planTerm: '一年期',
    planCoverage: '69 萬',
    firstYearPremium: 221,
    coverageType: 'amount',
    minCoverage: 10,
    maxCoverage: 69,
    coverageStep: 1,
    defaultCoverage: 69,
    link: 'https://www.transglobe.com.tw',
    description: '依保險法規範之未滿15歲喪葬費用保險金給付'
  },
  {
    provider: '全球人壽',
    name: '御守傷害暨兒童傷害失能保險附約 (XAB)',
    code: 'XAB',
    type: '意外傷害失能險',
    policyCategory: 'rider',
    targetPerson: '李屁寶',
    planTerm: '一年期',
    planCoverage: '200 萬',
    firstYearPremium: 300,
    coverageType: 'amount',
    minCoverage: 50,
    maxCoverage: 200,
    coverageStep: 10,
    defaultCoverage: 200,
    link: 'https://www.transglobe.com.tw',
    description: '兒童意外事故及重大燒燙傷、失能照護專屬防護'
  },
  {
    provider: '全球人壽',
    name: '新傷害醫療保險附約 (XMBN)',
    code: 'XMBN',
    type: '意外實支實付',
    policyCategory: 'rider',
    targetPerson: '李屁寶',
    planTerm: '一年期',
    planCoverage: '3 萬',
    firstYearPremium: 1630,
    coverageType: 'amount',
    minCoverage: 1,
    maxCoverage: 10,
    coverageStep: 1,
    defaultCoverage: 3,
    link: 'https://www.transglobe.com.tw',
    description: '意外跌倒受傷、骨折門診縫合與住院醫療實支給付'
  },
  {
    provider: '全球人壽',
    name: '臻心一意防癌一年期健康保險附約 (XCF)',
    code: 'XCF',
    type: '防癌險',
    policyCategory: 'rider',
    targetPerson: '李屁寶',
    planTerm: '一年期',
    planCoverage: '200 萬',
    firstYearPremium: 420,
    coverageType: 'amount',
    minCoverage: 50,
    maxCoverage: 200,
    coverageStep: 10,
    defaultCoverage: 200,
    link: 'https://www.transglobe.com.tw',
    description: '癌症初期、輕度、重度一次性整筆保險金給付'
  }
];

// Official XDC Premium Rate Table (全球人壽醫卡照重大傷病一年期健康保險附約－XDC 總保費費率表 單位：元 / 每萬元保險金額)
export const XDC_RATE_TABLE: RateTableRow[] = [
  { age: 0, male: 28, female: 24 },
  { age: 1, male: 23, female: 20 },
  { age: 2, male: 19, female: 16 },
  { age: 3, male: 15, female: 13 },
  { age: 4, male: 13, female: 10 },
  { age: 5, male: 11, female: 8 },
  { age: 6, male: 9, female: 7 },
  { age: 7, male: 7, female: 6 },
  { age: 8, male: 7, female: 6 },
  { age: 9, male: 7, female: 6 },
  { age: 10, male: 7, female: 7 },
  { age: 11, male: 7, female: 7 },
  { age: 12, male: 7, female: 8 },
  { age: 13, male: 8, female: 8 },
  { age: 14, male: 9, female: 9 },
  { age: 15, male: 13, female: 11 },
  { age: 16, male: 13, female: 11 },
  { age: 17, male: 13, female: 11 },
  { age: 18, male: 13, female: 11 },
  { age: 19, male: 13, female: 11 },
  { age: 20, male: 19, female: 17 },
  { age: 21, male: 19, female: 17 },
  { age: 22, male: 19, female: 17 },
  { age: 23, male: 19, female: 17 },
  { age: 24, male: 19, female: 17 },
  { age: 25, male: 21, female: 22 },
  { age: 26, male: 21, female: 22 },
  { age: 27, male: 21, female: 22 },
  { age: 28, male: 22, female: 23 },
  { age: 29, male: 22, female: 23 },
  { age: 30, male: 24, female: 25 },
  { age: 31, male: 24, female: 25 },
  { age: 32, male: 25, female: 26 },
  { age: 33, male: 25, female: 26 },
  { age: 34, male: 26, female: 27 },
  { age: 35, male: 28, female: 29 },
  { age: 36, male: 29, female: 30 },
  { age: 37, male: 30, female: 31 },
  { age: 38, male: 32, female: 32 }, // 38歲男性 32元/萬 -> 100萬 = 3,200元
  { age: 39, male: 34, female: 34 },
  { age: 40, male: 37, female: 37 },
  { age: 41, male: 40, female: 40 },
  { age: 42, male: 44, female: 43 },
  { age: 43, male: 49, female: 47 },
  { age: 44, male: 54, female: 52 },
  { age: 45, male: 61, female: 58 },
  { age: 46, male: 70, female: 66 },
  { age: 47, male: 81, female: 76 },
  { age: 48, male: 94, female: 88 },
  { age: 49, male: 108, female: 101 },
  { age: 50, male: 150, female: 130 },
  { age: 51, male: 150, female: 130 },
  { age: 52, male: 150, female: 130 },
  { age: 53, male: 150, female: 130 },
  { age: 54, male: 150, female: 130 },
  { age: 55, male: 195, female: 156 },
  { age: 56, male: 195, female: 156 },
  { age: 57, male: 195, female: 156 },
  { age: 58, male: 195, female: 156 },
  { age: 59, male: 195, female: 156 },
  { age: 60, male: 275, female: 205 },
  { age: 61, male: 275, female: 205 },
  { age: 62, male: 275, female: 205 },
  { age: 63, male: 275, female: 205 },
  { age: 64, male: 275, female: 205 },
  { age: 65, male: 375, female: 270 },
  { age: 66, male: 375, female: 270 },
  { age: 67, male: 375, female: 270 },
  { age: 68, male: 375, female: 270 },
  { age: 69, male: 375, female: 270 },
  { age: 70, male: 470, female: 331 },
  { age: 71, male: 470, female: 331 },
  { age: 72, male: 470, female: 331 },
  { age: 73, male: 470, female: 331 },
  { age: 74, male: 470, female: 331 },
  { age: 75, male: 575, female: 419 },
  { age: 76, male: 575, female: 419 },
  { age: 77, male: 575, female: 419 },
  { age: 78, male: 575, female: 419 },
  { age: 79, male: 575, female: 419 },
  { age: 80, male: 575, female: 419 }
];

export const XDC_CLAUSES: InsuranceClause[] = [
  {
    id: 'xdc_clause_14',
    articleNo: '第 14 條',
    clauseTitle: '重大傷病保險金的給付',
    friendlyName: '重大傷病保險金 (一般重大傷病)',
    category: '重大傷病',
    frequency: '終身理賠一次',
    payoutType: 'ratio',
    payoutMultiplier: 1.0,
    amountDescription: '{coverage} 萬',
    formulaExplanation: '經醫師初次診斷確定罹患符合重大傷病範圍，按「投保金額」給付重大傷病保險金。',
    conditionNote: '被保險人於本附約有效期間且在等待期間（三十日）屆滿後，初次罹患符合中央衛生福利部中央健康保險署重大傷病範圍之疾病，並取得重大傷病證明紙本或健保卡已註記重大傷病者。',
    originalLegalText: `第十四條【重大傷病保險金的給付】
被保險人於本附約有效期間且在保險責任開始日以後，經醫院醫師初次診斷確定罹患或遭受符合附表一所列重大傷病之一，並取得中央衛生主管機關核發之全民健康保險重大傷病證明者，本公司按保險事故發生當時之「投保金額」給付「重大傷病保險金」，本附約效力即行終止。
被保險人於本附約有效期間內初次診斷確定罹患符合附表一所列之重大傷病，但在取得重大傷病證明前身故者，受益人若能檢具醫院診斷證明書及病歷相關資料，足以證明其確罹患重大傷病者，本公司仍依前項約定給付重大傷病保險金。`
  },
  {
    id: 'xdc_clause_15',
    articleNo: '第 15 條',
    clauseTitle: '重大傷病保險金的給付 (慢性精神病)',
    friendlyName: '重大傷病 慢性精神病',
    category: '重大傷病',
    frequency: '終身理賠一次',
    payoutType: 'ratio',
    payoutMultiplier: 0.2,
    amountDescription: '按保額20%給付 {coverage * 0.2} 萬',
    formulaExplanation: '若初次罹患重大傷病為全民健康保險之「慢性精神病」者，按投保金額之百分之二十給付。',
    conditionNote: '重大傷病範圍之慢性精神病（包含思覺失調症、情感性精神病、妄想狀態等）。',
    originalLegalText: `第十五條【重大傷病保險金的給付－慢性精神病】
被保險人所初次罹患或遭受之重大傷病為附表一所載全民健康保險重大傷病範圍之「慢性精神病」者，本公司按「投保金額之百分之二十」給付重大傷病保險金，本附約效力即行終止。`
  },
  {
    id: 'xdc_clause_6',
    articleNo: '第 6 條',
    clauseTitle: '契約有效期間與保證續保',
    friendlyName: '保證續保 (最高至 80 歲)',
    category: '其他',
    frequency: '每年一次',
    payoutType: 'special',
    formulaExplanation: '一年期定期保證續保，保險公司不得拒絕續保，最高續保至被保險人 80 歲保單週年日。',
    conditionNote: '一年期契約，保單週年日自動續保，保險費依續保時當時之年齡自然費率重新計收。',
    originalLegalText: `第六條【契約有效期間與保證續保】
本附約保險期間為一年，保單年度屆滿時，要保人得交付續保保險費，續保本附約。本公司不得拒絕續保。
本附約續保時，按續保生效當時依規定陳報主管機關之費率及被保險人續保當時保險年齡重新計算保險費。
本附約最高續保年齡為被保險人保險年齡達八十歲之保單週年日止。`
  },
  {
    id: 'xdc_clause_8',
    articleNo: '第 8 條',
    clauseTitle: '保險責任的開始及等待期間',
    friendlyName: '等待期間說明 (30 天)',
    category: '其他',
    frequency: '終身理賠一次',
    payoutType: 'special',
    formulaExplanation: '自保險責任開始日起算三十日為等待期間。但因意外傷害事故致重大傷病者不受等待期限制。',
    conditionNote: '等待期 30 日。於等待期間內初次罹患重大傷病者，無息退還已繳保險費。',
    originalLegalText: `第八條【保險責任的開始及等待期間】
本公司對本附約應負之保險責任，自保險單上所載保險責任開始之日之翌日零時起生效。
本附約所稱「等待期間」，係指自保險責任開始日起算三十日之期間。但因遭受意外傷害事故致附表一所列重大傷病者，不受等待期間之限制。
被保險人於等待期間內初次診斷確定罹患附表一所列重大傷病者，本公司不負給付重大傷病保險金之責任，但無息退還本附約已繳保險費，本附約效力即行終止。`
  }
];

export const XDC_TERMS_FULL_TEXT = `全球人壽醫卡照重大傷病一年期健康保險附約 (XDC) 條款全文

【第一條 保險契約的構成】
本保險附約（以下簡稱本附約）依主保險契約（以下簡稱主契約）要保人之申請，經本公司同意，附加於主契約訂定之。本附約所載條款、附著之要保書、批註及其他約定書，均為本附約的構成部分。

【第二條 名詞定義】
一、「重大傷病」：係指中央衛生主管機關公告全民健康保險重大傷病範圍中所載之項目，但排除下列項目：
    (一) 遺傳性凝血因子缺乏。
    (二) 先天性新陳代謝異常疾病。
    (三) 先天性畸形及染色體異常。
    (四) 先天性免疫不全症。
    (五) 職業病。
    (六) 早產兒引起之併發症。
二、「醫院」：係指依照醫療法規定領有開業執照並設有病房收治病人之公、私立及財團法人醫院。
三、「醫師」：係指領有醫師證書合法執業之醫師，且非要保人或被保險人本人。

【第六條 契約有效期間與保證續保】
本附約保險期間為一年，保單年度屆滿時，要保人得交付續保保險費，續保本附約。本公司不得拒絕續保。
本附約續保時，按續保生效當時依規定陳報主管機關之費率及被保險人續保當時保險年齡重新計算保險費（自然費率）。
本附約最高續保年齡為被保險人保險年齡達八十歲之保單週年日止。

【第八條 保險責任的開始及等待期間】
本公司對本附約應負之保險責任，自保險單上所載保險責任開始之日之翌日零時起生效。
本附約所稱「等待期間」，係指自保險責任開始日起算三十日之期間。但因遭受意外傷害事故致重大傷病者，不受等待期間限制。

【第十四條 重大傷病保險金的給付】
被保險人於本附約有效期間且在保險責任開始日以後，經醫院醫師初次診斷確定罹患或遭受符合附表一所列重大傷病之一，並取得中央衛生主管機關核發之全民健康保險重大傷病證明者，本公司按保險事故發生當時之「投保金額」給付「重大傷病保險金」，本附約效力即行終止。

【第十五條 重大傷病保險金的給付－慢性精神病】
被保險人所初次罹患或遭受之重大傷病為附表一所載全民健康保險重大傷病範圍之「慢性精神病」者，本公司按「投保金額之百分之二十」給付重大傷病保險金，本附約效力即行終止。

【第十六條 除外責任】
被保險人因下列原因致成重大傷病者，本公司不負給付各項保險金之責任：
一、要保人、被保險人之故意行為。
二、被保險人之犯罪行為。
三、被保險人非法施用防制毒品危害條例所稱之毒品。`;

export const XDC_RATE_FULL_TEXT = `全球人壽醫卡照重大傷病一年期健康保險附約－XDC
總保費費率表
單位：元 / 每萬元保險金額（自然費率，按性別與年齡每年調整）

【費率說明】
1. 本附約為一年期自然費率附約，保費隨著被保險人年齡增長與性別而每年調整。
2. 計算公式：年繳保費 = 投保金額 (以萬元為單位) × 對應年齡與性別之每萬元費率。
3. 範例：38 歲男性，投保金額 100 萬，費率為 32 元 / 每萬元保額，年繳保費 = 100 × 32 = 3,200 元。

【總保費費率表摘要】
年齡 0 歲：男性 28 元，女性 24 元
年齡 10 歲：男性 7 元，女性 7 元
年齡 20 歲：男性 19 元，女性 17 元
年齡 30 歲：男性 24 元，女性 25 元
年齡 38 歲：男性 32 元，女性 32 元 (100萬保費 3,200元)
年齡 40 歲：男性 37 元，女性 37 元
年齡 50 歲：男性 150 元，女性 130 元
年齡 60 歲：男性 275 元，女性 205 元
年齡 70 歲：男性 470 元，女性 331 元
年齡 75-80 歲：男性 575 元，女性 419 元`;

export const XDC_SAMPLE_POLICY: Partial<Insurance> = {
  provider: '全球人壽',
  name: '全球人壽醫卡照重大傷病一年期健康保險附約',
  code: 'XDC',
  type: '重大傷病險',
  policyCategory: 'rider',
  coveragePeriod: 'term',
  rateType: 'natural',
  rateUnit: '元 / 每萬元保險金額',
  paymentTerms: ['1年期'],
  defaultPaymentTerm: '1年期',
  minCoverage: 10,
  maxCoverage: 500,
  coverageStep: 10,
  defaultCoverage: 100,
  firstYearPremium: 3200,
  popularCount: 1958,
  rateTable: XDC_RATE_TABLE,
  rateTableJSON: JSON.stringify(XDC_RATE_TABLE),
  clauses: XDC_CLAUSES,
  clausesJSON: JSON.stringify(XDC_CLAUSES),
  termsText: XDC_TERMS_FULL_TEXT,
  rateText: XDC_RATE_FULL_TEXT,
  waitingPeriodNote: '等待期：30 天（意外所致重大傷病不受此限）',
  description: '依健保重大傷病證明為給付標準，一次給付高額重大傷病金，保證續保至80歲',
  link: 'https://www.transglobe.com.tw',
  dmUrl: 'https://www.transglobe.com.tw',
  clauseDocUrl: 'https://www.transglobe.com.tw',
  rateDocUrl: 'https://www.transglobe.com.tw'
};

export const STANDARD_PRODUCT_CATALOG: Partial<Insurance>[] = [
  // --- 全球人壽 (TransGlobe) ---
  {
    provider: '全球人壽',
    name: '全球人壽醫卡好重大傷病終身健康保險 (DCF)',
    code: 'DCF',
    type: '重大傷病險',
    policyCategory: 'main',
    coveragePeriod: 'lifetime',
    planTerm: '30年期',
    planCoverage: '20 萬',
    firstYearPremium: 3260,
    coverageType: 'amount',
    minCoverage: 20,
    maxCoverage: 200,
    coverageStep: 10,
    defaultCoverage: 20,
    paymentTerms: ['30年期', '20年期', '15年期', '10年期'],
    defaultPaymentTerm: '30年期',
    clauses: DEFAULT_DCF_CLAUSES,
    description: '涵蓋全民健保重大傷病範圍，終身保障，30年繳費期滿享有終身守護',
    link: 'https://www.transglobe.com.tw'
  },
  {
    ...XDC_SAMPLE_POLICY,
    provider: '全球人壽',
    name: '全球人壽醫卡照重大傷病一年期健康保險附約 (XDC)',
    code: 'XDC',
    type: '重大傷病險',
    policyCategory: 'rider'
  },
  {
    provider: '全球人壽',
    name: '醫卡讚重大傷病一年期健康保險附約 (XDE)',
    code: 'XDE',
    type: '重大傷病險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '180 萬',
    firstYearPremium: 5220,
    coverageType: 'amount',
    minCoverage: 50,
    maxCoverage: 200,
    coverageStep: 10,
    defaultCoverage: 180,
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '彈性高保額重大傷病一次金，確診即付，減輕早期醫療經濟壓力',
    link: 'https://www.transglobe.com.tw'
  },
  {
    provider: '全球人壽',
    name: '實分鑫安醫療費用健康保險附約 (XHD)',
    code: 'XHD',
    type: '實支實付醫療險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '計劃3',
    firstYearPremium: 3047,
    coverageType: 'plan',
    planOptions: ['計劃1', '計劃2', '計劃3', '計劃4'],
    defaultPlan: '計劃3',
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '實支實付醫療費用保障，涵蓋住院病房雜費與手術費用給付',
    link: 'https://www.transglobe.com.tw'
  },
  {
    provider: '全球人壽',
    name: '全心全意自負額醫療費用健康保險附約 (XHO)',
    code: 'XHO',
    type: '自負額醫療險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '計劃4A',
    firstYearPremium: 2001,
    coverageType: 'plan',
    planOptions: ['計劃2A', '計劃3A', '計劃4A', '計劃5A'],
    defaultPlan: '計劃4A',
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '自負額銜接超額醫療雜費，提高大病住院自費給付上限',
    link: 'https://www.transglobe.com.tw'
  },
  {
    provider: '全球人壽',
    name: '健康保險附約 (NIR)',
    code: 'NIR',
    type: '住院日額醫療險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: 'HI-05',
    firstYearPremium: 1688,
    coverageType: 'plan',
    planOptions: ['HI-02', 'HI-03', 'HI-05', 'HI-10'],
    defaultPlan: 'HI-05',
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '定額病房日額津貼，補償父母請假看護照顧薪資損失',
    link: 'https://www.transglobe.com.tw'
  },
  {
    provider: '全球人壽',
    name: '守護童心一年期定期壽險附約 (XTK)',
    code: 'XTK',
    type: '定期壽險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '69 萬',
    firstYearPremium: 221,
    coverageType: 'amount',
    minCoverage: 10,
    maxCoverage: 69,
    coverageStep: 1,
    defaultCoverage: 69,
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '依保險法第107條規範之未滿15歲喪葬費用保險金給付',
    link: 'https://www.transglobe.com.tw'
  },
  {
    provider: '全球人壽',
    name: '御守傷害暨兒童傷害失能保險附約 (XAB)',
    code: 'XAB',
    type: '意外傷害失能險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '200 萬',
    firstYearPremium: 300,
    coverageType: 'amount',
    minCoverage: 50,
    maxCoverage: 200,
    coverageStep: 10,
    defaultCoverage: 200,
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '兒童專屬意外傷害及重大燒燙傷、失能照護專屬防護',
    link: 'https://www.transglobe.com.tw'
  },
  {
    provider: '全球人壽',
    name: '新傷害醫療保險附約 (XMBN)',
    code: 'XMBN',
    type: '意外實支實付',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '3 萬',
    firstYearPremium: 1630,
    coverageType: 'amount',
    minCoverage: 1,
    maxCoverage: 10,
    coverageStep: 1,
    defaultCoverage: 3,
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '意外跌倒受傷、骨折門診縫合與住院醫療實支給付',
    link: 'https://www.transglobe.com.tw'
  },
  {
    provider: '全球人壽',
    name: '臻心一意防癌一年期健康保險附約 (XCF)',
    code: 'XCF',
    type: '防癌險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '200 萬',
    firstYearPremium: 420,
    coverageType: 'amount',
    minCoverage: 50,
    maxCoverage: 200,
    coverageStep: 10,
    defaultCoverage: 200,
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '癌症初期、輕度、重度一次性整筆保險金給付',
    link: 'https://www.transglobe.com.tw'
  },
  {
    provider: '全球人壽',
    name: '附約保費豁免保險附約 (XWB)',
    code: 'XWB',
    type: '豁免保費',
    policyCategory: 'waiver',
    coveragePeriod: 'term',
    planTerm: '30年期',
    planCoverage: '附約保費豁免',
    firstYearPremium: 350,
    coverageType: 'plan',
    paymentTerms: ['30年期', '20年期'],
    defaultPaymentTerm: '30年期',
    description: '發生1-6級失能或重大傷病時，豁免後續各期保險費',
    link: 'https://www.transglobe.com.tw'
  },

  // --- 台灣人壽 (Taiwan Life) ---
  {
    provider: '台灣人壽',
    name: '傳承富貴終身壽險 (T08F0)',
    code: 'T08F0',
    type: '定期壽險',
    policyCategory: 'main',
    coveragePeriod: 'lifetime',
    planTerm: '20年期',
    planCoverage: '10 萬',
    firstYearPremium: 3120,
    coverageType: 'amount',
    minCoverage: 10,
    maxCoverage: 500,
    defaultCoverage: 10,
    paymentTerms: ['20年期', '10年期'],
    defaultPaymentTerm: '20年期',
    description: '低保額主約首選，適合搭配各類高CP值實支實付與重大傷病附約',
    link: 'https://www.taiwanlife.com'
  },
  {
    provider: '台灣人壽',
    name: '好實在醫療給付健康保險附約 (HNRC)',
    code: 'HNRC',
    type: '實支實付醫療險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '計劃三',
    firstYearPremium: 4658,
    coverageType: 'plan',
    planOptions: ['計劃一', '計劃二', '計劃三', '計劃四', '計劃五'],
    defaultPlan: '計劃三',
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '副本理賠首選實支實付，門診手術雜費額度高無等待期限制',
    link: 'https://www.taiwanlife.com'
  },
  {
    provider: '台灣人壽',
    name: '愛無慮照護防癌健康保險附約 (YCD)',
    code: 'YCD',
    type: '防癌險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '100 萬',
    firstYearPremium: 1100,
    coverageType: 'amount',
    minCoverage: 50,
    maxCoverage: 200,
    coverageStep: 10,
    defaultCoverage: 100,
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '初次罹癌整筆給付，癌症標靶治療自費藥物最佳支援',
    link: 'https://www.taiwanlife.com'
  },
  {
    provider: '台灣人壽',
    name: '金準贏重大傷病定期健康保險附約 (CIR4)',
    code: 'CIR4',
    type: '重大傷病險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '100 萬',
    firstYearPremium: 3100,
    coverageType: 'amount',
    minCoverage: 10,
    maxCoverage: 200,
    coverageStep: 10,
    defaultCoverage: 100,
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '取得健保重大傷病卡一次性給付，保證續保至85歲',
    link: 'https://www.taiwanlife.com'
  },
  {
    provider: '台灣人壽',
    name: '長安傷害保險附約 (SPAR)',
    code: 'SPAR',
    type: '意外傷害失能險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '100 萬',
    firstYearPremium: 1280,
    coverageType: 'amount',
    minCoverage: 50,
    maxCoverage: 500,
    defaultCoverage: 100,
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '意外失能扶助金定期給付，重大燒燙傷與意外身故雙重保障',
    link: 'https://www.taiwanlife.com'
  },
  {
    provider: '台灣人壽',
    name: '年年平安傷害醫療保險金附加條款 (SMR2A)',
    code: 'SMR2A',
    type: '意外實支實付',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '5 萬',
    firstYearPremium: 820,
    coverageType: 'amount',
    minCoverage: 3,
    maxCoverage: 10,
    defaultCoverage: 5,
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '意外就醫門診與住院實支實付，保障日常各類意外受傷',
    link: 'https://www.taiwanlife.com'
  },
  {
    provider: '台灣人壽',
    name: '豁免保險費健康保險附約 (WZ8)',
    code: 'WZ8',
    type: '豁免保費',
    policyCategory: 'waiver',
    coveragePeriod: 'term',
    planTerm: '20年期',
    planCoverage: '保費豁免',
    firstYearPremium: 280,
    coverageType: 'plan',
    paymentTerms: ['20年期'],
    defaultPaymentTerm: '20年期',
    description: '1-6級失能豁免主附約保險費，保障不中斷',
    link: 'https://www.taiwanlife.com'
  },

  // --- 遠雄人壽 (Farglory Life) ---
  {
    provider: '遠雄人壽',
    name: '美滿超給力終身壽險 (FI5)',
    code: 'FI5',
    type: '定期壽險',
    policyCategory: 'main',
    coveragePeriod: 'lifetime',
    planTerm: '20年期',
    planCoverage: '10 萬',
    firstYearPremium: 3300,
    coverageType: 'amount',
    minCoverage: 10,
    maxCoverage: 300,
    defaultCoverage: 10,
    paymentTerms: ['20年期'],
    defaultPaymentTerm: '20年期',
    description: '遠雄低保額出單主約，靈活附掛高保障附約',
    link: 'https://www.fglife.com.tw'
  },
  {
    provider: '遠雄人壽',
    name: '永康富醫療健康保險附約 (RM1)',
    code: 'RM1',
    type: '實支實付醫療險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '計劃二',
    firstYearPremium: 4320,
    coverageType: 'plan',
    planOptions: ['計劃一', '計劃二', '計劃三'],
    defaultPlan: '計劃二',
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '住院與門診手術雙重補強，雜費額度充足',
    link: 'https://www.fglife.com.tw'
  },
  {
    provider: '遠雄人壽',
    name: '愛家守護五年定期癌症健康保險附約 (CJ2)',
    code: 'CJ2',
    type: '防癌險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '五年期',
    planCoverage: '100 萬',
    firstYearPremium: 1450,
    coverageType: 'amount',
    minCoverage: 50,
    maxCoverage: 200,
    defaultCoverage: 100,
    paymentTerms: ['五年期'],
    defaultPaymentTerm: '五年期',
    description: '五年定額平準費率，初次罹癌重度一次金高額給付',
    link: 'https://www.fglife.com.tw'
  },
  {
    provider: '遠雄人壽',
    name: '保安康重大傷病一年期定期健康保險附約 (RN1)',
    code: 'RN1',
    type: '重大傷病險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '100 萬',
    firstYearPremium: 2980,
    coverageType: 'amount',
    minCoverage: 50,
    maxCoverage: 200,
    defaultCoverage: 100,
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '健保重大傷病一次給付，保障涵蓋300多項傷病範圍',
    link: 'https://www.fglife.com.tw'
  },
  {
    provider: '遠雄人壽',
    name: '金好心豁免保險費附約 (HA3)',
    code: 'HA3',
    type: '豁免保費',
    policyCategory: 'waiver',
    coveragePeriod: 'term',
    planTerm: '20年期',
    planCoverage: '保費豁免',
    firstYearPremium: 310,
    coverageType: 'plan',
    paymentTerms: ['20年期'],
    defaultPaymentTerm: '20年期',
    description: '符合豁免條件免繳後續保費，保單持續有效',
    link: 'https://www.fglife.com.tw'
  },

  // --- 富邦人壽 (Fubon Life) ---
  {
    provider: '富邦人壽',
    name: '鑫富利終身壽險 (XWS5)',
    code: 'XWS5',
    type: '定期壽險',
    policyCategory: 'main',
    coveragePeriod: 'lifetime',
    planTerm: '20年期',
    planCoverage: '10 萬',
    firstYearPremium: 3450,
    coverageType: 'amount',
    minCoverage: 10,
    maxCoverage: 500,
    defaultCoverage: 10,
    paymentTerms: ['20年期'],
    defaultPaymentTerm: '20年期',
    description: '富邦經典主約，保障身故與祝壽',
    link: 'https://www.fubon.com/life'
  },
  {
    provider: '富邦人壽',
    name: '佳加福定期健康保險附約 (HSV)',
    code: 'HSV',
    type: '實支實付醫療險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '計劃C',
    firstYearPremium: 4890,
    coverageType: 'plan',
    planOptions: ['計劃A', '計劃B', '計劃C', '計劃D'],
    defaultPlan: '計劃C',
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '實支實付醫療險，涵蓋住院慰問金與高額自費醫材',
    link: 'https://www.fubon.com/life'
  },
  {
    provider: '富邦人壽',
    name: '防癌終身健康保險附約 (PCC4)',
    code: 'PCC4',
    type: '防癌險',
    policyCategory: 'rider',
    coveragePeriod: 'lifetime',
    planTerm: '20年期',
    planCoverage: '2 單位',
    firstYearPremium: 2640,
    coverageType: 'plan',
    planOptions: ['1 單位', '2 單位', '3 單位'],
    defaultPlan: '2 單位',
    paymentTerms: ['20年期'],
    defaultPaymentTerm: '20年期',
    description: '療程型癌症險，涵蓋癌症住院、手術、放療、化療各項給付',
    link: 'https://www.fubon.com/life'
  },
  {
    provider: '富邦人壽',
    name: '醫期安心重大傷病一年期健康保險附約 (SWB)',
    code: 'SWB',
    type: '重大傷病險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '100 萬',
    firstYearPremium: 3150,
    coverageType: 'amount',
    minCoverage: 50,
    maxCoverage: 200,
    defaultCoverage: 100,
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '富邦一年期重大傷病，以健保重大傷病證明為認定標準',
    link: 'https://www.fubon.com/life'
  },
  {
    provider: '富邦人壽',
    name: '平安寶意外傷害保險附約 (ADE)',
    code: 'ADE',
    type: '意外傷害失能險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '100 萬',
    firstYearPremium: 1150,
    coverageType: 'amount',
    minCoverage: 50,
    maxCoverage: 300,
    defaultCoverage: 100,
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '意外身故與失能保障，包含大眾運輸意外加倍給付',
    link: 'https://www.fubon.com/life'
  },
  {
    provider: '富邦人壽',
    name: '豁免保費保險附約 (WPA)',
    code: 'WPA',
    type: '豁免保費',
    policyCategory: 'waiver',
    coveragePeriod: 'term',
    planTerm: '20年期',
    planCoverage: '保費豁免',
    firstYearPremium: 320,
    coverageType: 'plan',
    paymentTerms: ['20年期'],
    defaultPaymentTerm: '20年期',
    description: '2-6級失能保費豁免，讓保障無後顧之憂',
    link: 'https://www.fubon.com/life'
  },

  // --- 國泰人壽 (Cathay Life) ---
  {
    provider: '國泰人壽',
    name: '鍾心福100終身壽險 (110)',
    code: '110',
    type: '定期壽險',
    policyCategory: 'main',
    coveragePeriod: 'lifetime',
    planTerm: '20年期',
    planCoverage: '10 萬',
    firstYearPremium: 3500,
    coverageType: 'amount',
    minCoverage: 10,
    maxCoverage: 500,
    defaultCoverage: 10,
    paymentTerms: ['20年期'],
    defaultPaymentTerm: '20年期',
    description: '國泰熱門主約，低門檻搭配全方位的醫療及重大疾病附約',
    link: 'https://www.cathaylife.com.tw'
  },
  {
    provider: '國泰人壽',
    name: '真真好日額醫療健康保險附約 (CV2)',
    code: 'CV2',
    type: '住院日額醫療險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '1,000 元',
    firstYearPremium: 1980,
    coverageType: 'plan',
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '病房費用日額補償，包含加護病房加倍給付',
    link: 'https://www.cathaylife.com.tw'
  },
  {
    provider: '國泰人壽',
    name: '真慈愛防癌一年期健康保險附約 (MA1)',
    code: 'MA1',
    type: '防癌險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '100 萬',
    firstYearPremium: 1380,
    coverageType: 'amount',
    minCoverage: 50,
    maxCoverage: 200,
    defaultCoverage: 100,
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '初次罹患癌症一次給付保險金，靈活因應標靶用藥',
    link: 'https://www.cathaylife.com.tw'
  },
  {
    provider: '國泰人壽',
    name: '鍾心重大傷病一年期健康保險附約 (ZC1)',
    code: 'ZC1',
    type: '重大傷病險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '100 萬',
    firstYearPremium: 3080,
    coverageType: 'amount',
    minCoverage: 50,
    maxCoverage: 200,
    defaultCoverage: 100,
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '涵蓋健保重大傷病項目，確診一次給付高額保險金',
    link: 'https://www.cathaylife.com.tw'
  },
  {
    provider: '國泰人壽',
    name: '新全方位傷害保險附約 (1C)',
    code: '1C',
    type: '意外傷害失能險',
    policyCategory: 'rider',
    coveragePeriod: 'term',
    planTerm: '一年期',
    planCoverage: '100 萬',
    firstYearPremium: 1300,
    coverageType: 'amount',
    minCoverage: 50,
    maxCoverage: 500,
    defaultCoverage: 100,
    paymentTerms: ['一年期'],
    defaultPaymentTerm: '一年期',
    description: '意外傷害各級失能給付與意外傷害醫療支援',
    link: 'https://www.cathaylife.com.tw'
  },
  {
    provider: '國泰人壽',
    name: '豁免保險費附約 (W6)',
    code: 'W6',
    type: '豁免保費',
    policyCategory: 'waiver',
    coveragePeriod: 'term',
    planTerm: '20年期',
    planCoverage: '保費豁免',
    firstYearPremium: 300,
    coverageType: 'plan',
    paymentTerms: ['20年期'],
    defaultPaymentTerm: '20年期',
    description: '符合重大傷病或嚴重失能豁免續期保險費',
    link: 'https://www.cathaylife.com.tw'
  }
];


