/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface SalaryRecord {
  id: string;
  uid?: string;
  date: string; // YYYY-MM
  rank: string; // 職等
  salaryPoint: number; // 俸點
  
  // Income (收)
  basicPay: number; // 本薪
  professionalAllowance: number; // 專業加給
  medicalIncentive: number; // 獎勵金-醫事及行政
  yearEndBonus: number; // 年終
  performanceBonus: number; // 考績
  overtimePay: number; // 加班費
  otherIncome: number; // 其他(收)
  retroactivePay: number; // 應追領
  
  // Deductions (支)
  civilServiceInsurance: number; // 公保費
  healthInsurance: number; // 健保費
  pensionFund: number; // 退撫離職金
  supplementaryHealthInsurance?: number; // 二代健保補充保費
  otherDeduction: number; // 其他(支)
  withholdingTax?: number; // 扣繳稅額
  
  // Tax
  taxableIncome?: number; // 應稅所得
  
  // Expected values for comparison
  expectedBasicPay?: number; // 應領本薪
  expectedProfessionalAllowance?: number; // 應領專業加給
}

export interface YearlyStandard {
  id: string;
  uid?: string;
  year: string; // YYYY
  basicPay: number;
  professionalAllowance: number;
}

export interface CreditCard {
  id: string;
  uid?: string;
  name: string; // e.g. 玫瑰卡, 中信英雄聯盟...
  bank: string; // e.g. 台新, 國泰...
  statementDate: number; // 結帳日 (1-31)
  dueDate: number;       // 最後付款日 (1-31)
  limit: number;
  currentBalance: number;
  color?: string; // Optional for UI
}

export interface CreditCardBill {
  id: string;
  uid?: string;
  cardId: string;
  month: string; // YYYY-MM
  amount: number;
  isPaid?: boolean;
}

export const SPENDING_CATEGORIES = [
  '餐飲美食',
  '生鮮日用',
  '交通加油',
  '網購百貨',
  '電信水電',
  '旅遊住宿',
  '醫療保健',
  '娛樂訂閱',
  '保險稅費',
  '其他消費',
] as const;

export type SpendingCategory = (typeof SPENDING_CATEGORIES)[number];

export interface CreditCardTransaction {
  id: string;
  uid?: string;
  cardId: string;
  bankName: string;
  statementMonth: string; // YYYY-MM (belongs to which statement period)
  txDate: string; // YYYY-MM-DD (transaction date)
  merchant: string;
  category: string;
  amount: number;
  currency?: string;
  note?: string;
  source?: 'gmail' | 'manual' | 'pdf';
  sourceMessageId?: string;
}

export interface BankAccount {
  id: string;
  uid?: string;
  name: string;
  bankName: string;
  balance: number;
  type: 'savings' | 'checking' | 'fixed' | 'loan' | 'high-yield';
  interestRate?: number; // 年度利率 %
  loanTotal?: number; // 貸款總額
  loanRemaining?: number; // 剩餘貸款
  monthlyPayment?: number; // 每期還款金額
  balanceLimit?: number; // 活存上限
  remark?: string; // 備註 (優惠條件)
  agreedTransferPerTxLimit?: number; // 約定轉帳單筆限額
  agreedTransferDailyLimit?: number; // 約定轉帳單日限額
  agreedTransferMonthlyLimit?: number; // 約定轉帳單月限額
  nonAgreedTransferPerTxLimit?: number; // 非約定轉帳單筆限額
  nonAgreedTransferDailyLimit?: number; // 非約定轉帳單日限額
  nonAgreedTransferMonthlyLimit?: number; // 非約定轉帳單月限額
  atmWithdrawalPerTxLimit?: number; // ATM 提領單筆限額
  atmWithdrawalDailyLimit?: number; // ATM 提領單日限額
  atmWithdrawalMonthlyLimit?: number; // ATM 提領單月限額
  isTransferOnly?: boolean; // 僅限轉帳(無法提款)
  lastSyncedMonth?: string; // YYYY-MM 最近同步對帳單月份
  lastSyncedAt?: string; // ISO timestamp
}

export interface BankDepositStatement {
  id: string;
  uid?: string;
  accountId: string;
  bankName: string;
  accountLabel: string;
  statementMonth: string; // YYYY-MM
  statementDate?: string; // YYYY-MM-DD
  endingBalance: number;
  interestEarned: number;
  interestRate?: number;
  summaryNote?: string;
  source?: 'gmail' | 'manual';
  sourceMessageId?: string;
  importedAt?: string;
}

export interface BankDepositTransaction {
  id: string;
  uid?: string;
  accountId: string;
  bankName: string;
  statementMonth: string; // YYYY-MM
  txDate: string; // YYYY-MM-DD
  description: string;
  txType: 'deposit' | 'withdrawal' | 'interest' | 'transfer';
  amount: number; // Positive for deposit/interest, negative for withdrawal
  balanceAfter?: number;
  note?: string;
  source?: 'gmail' | 'manual';
  sourceMessageId?: string;
}

export interface Fund {
  id: string;
  uid?: string;
  code?: string;
  name: string;
  cost: number;
  currentValue: number;
  units: number;
  source?: string;
  currency?: string;
  nav?: number;
  navDate?: string;
  exchangeRate?: number;
  originalValue?: number;
  originalCost?: number;
  roiWithDividend?: number;
  accumulatedDividend?: number;
  statementDate?: string;
}

export interface TaxBracket {
  limit: number;
  rate: number;
  adjustment: number;
}

export interface TaxStandard {
  id: string;
  uid: string;
  year: number;
  exemptionBase: number;
  exemptionSenior: number;
  standardDeductionSingle: number;
  standardDeductionMarried: number;
  salaryDeductionUnit: number;
  savingsDeductionLimit: number;
  disabilityDeductionUnit: number;
  educationDeductionUnit: number;
  preschoolDeductionUnit: number;
  longTermCareDeductionUnit: number;
  basicLivingExpenseUnit: number;
  taxBrackets: TaxBracket[];
}

export type FilingMethod = 'joint' | 'salary_user_separate' | 'salary_spouse_separate';

export interface TaxRecord {
  id: string;
  uid: string;
  year: number; // 稅務年度 (例如 112)
  parameterYear?: number; // 使用哪一年的參數計算 (選填，預設同 year)
  salaryUser: number;
  salarySpouse: number;
  profitIncome: number;
  interestIncome: number;
  otherIncome: number;
  exemptionsCount: number;
  exemptionsSeniorCount: number;
  isMarried: boolean;
  filingMethod?: FilingMethod;
  propertyLossDeduction: number;
  savingsDeduction: number;
  disabilityCount: number;
  educationCount: number;
  preschoolCount: number;
  longTermCareCount: number;
  startupInvestmentDeduction: number;
  investmentCredits: number;
  homePurchaseCredits: number;
  withholding: number;
  dividendCredits: number;
  mainlandTaxCredits: number;
  itemizedDeduction?: number; // 列舉扣除額
  note?: string;
  // Computed fields (often stored for quick access or history)
  totalIncome?: number;
  taxDue?: number;
}

export interface Stock {
  id: string;
  uid?: string;
  symbol: string;
  name: string;
  shares: number;
  averageCost: number;
  currentPrice: number;
  totalCost?: number; // Added for exact excel match
  totalValue?: number; // Added for exact excel match
  source?: 'Cathay' | 'Firstrade' | 'FundRich';
  expectedDividendPerShare?: number; // 預估每股股利 (TWD 或 USD depending on market, 但主打台股)
  dividendRatio54C?: number; // 54C 占比 (0-100)
  dividendFrequency?: string; // 年配, 半年配, 季配, 月配
  statementDate?: string; // 對帳單截止日 (YYYY/MM/DD)
  lastPeriodValue?: number; // 上期市值 (USD)
  estAnnualIncome?: number; // 對帳單預估年配息 (USD)
  portfolioWeight?: number; // 佔投資組合比例 (%)
}

export interface Budget {
  id: string;
  uid?: string;
  category: string;
  allocated: number;
  spent: number;
  year: number;
  frequency: 'monthly' | 'quarterly' | 'semi-annually' | 'annually';
  isPaid: boolean;
  order?: number;
  belonging?: string;
}

export interface ChildRecord {
  id: string;
  uid: string;
  type: 'income' | 'expense';
  category: string;
  amount: number;
  budgetAmount?: number;
  frequency: 'monthly' | 'quarterly' | 'half-yearly' | 'yearly';
  date: string; // YYYY-MM-DD
  year: number;
  note?: string;
}

export interface InsuranceProfile {
  id: string;
  uid?: string;
  name: string; // e.g. "本人", "老婆", "李屁寶"
  relationship: 'self' | 'spouse' | 'child' | 'other';
  gender: '男' | '女';
  age: number;
  birthDate?: string;
  occupationClass: string; // e.g. "職等1 (內勤人員、教師、家庭主婦等)"
  planTitle?: string; // e.g. "寶寶", "個人保障規劃"
  note?: string; // e.g. "為這份規劃增加說明"
  order?: number;
}

export interface InsuranceClause {
  id: string;
  articleNo: string; // e.g. "第 16 條"
  clauseTitle: string; // e.g. "加倍關懷住院保險金的給付"
  friendlyName: string; // e.g. "一般病房"
  category: '疾病或意外' | '重大傷病' | '特定傷病' | '身故祝壽' | '醫療手術' | '其他';
  frequency: '每次' | '終身理賠一次' | '每年最多5次' | '每日' | '每年一次';
  payoutType: 'ratio' | 'fixed' | 'special'; // ratio: base coverage * multiplier; fixed: fixed amount
  payoutMultiplier?: number; // e.g. 1.0 (100%), 0.2 (20%), 0.01 (1%)
  fixedAmount?: number; // e.g. 2000
  amountDescription?: string; // e.g. "多賠 4 萬" or "2,000 元"
  formulaExplanation?: string; // e.g. "「總繳保費 x 1.02 倍」和「20 萬」取大者理賠。"
  conditionNote: string; // detailed conditions
  originalLegalText: string; // exact legal clause wording shown in modal
}

export interface RateTableRow {
  age: number;
  male: number;
  female: number;
}

export type RateType = 'flat' | 'natural';

export interface Insurance {
  id: string;
  uid?: string;
  name: string;
  provider: string; // e.g. 全球人壽, 遠雄人壽
  type: string; // e.g. 醫療險, 重大傷病
  code?: string; // e.g. DCF, XDE, XHD, XHO, NIR, XTK, XAB, XMBN, XCF
  targetPerson?: string; // e.g. "本人", "老婆", "李屁寶"
  targetPersonId?: string; // link to InsuranceProfile id
  order?: number;
  coverageSummary?: string; // AI generated summary of coverage
  analysisRaw?: string; // Raw AI analysis result
  planAge?: number;
  planGender?: '男性' | '女性';
  planTerm?: string;
  planCoverage?: string;
  planOptions?: string[]; // Array of extracted plan options
  planCalculatedPremium?: string; // AI calculated premium based on plan
  planCalculatedCoverage?: string; // JSON string representing the calculated coverage table
  premiumTrendJSON?: string; // JSON array of {age: number, premium: number}
  firstYearPremium?: number; // Calculated first year premium
  rawDocumentId?: string; // (Optional) Reference to a stored contract text ID
  rateType?: RateType; // 'flat' (平準費率) | 'natural' (自然費率，隨年齡性別變動)
  rateTable?: RateTableRow[]; // Structured age/gender rate table
  rateTableJSON?: string; // Structured JSON of the rate table
  rateUnit?: string; // Unit for rate table e.g. "元 / 每萬元保險金額"
  termsText?: string; // Complete contract/terms text or article summary
  rateText?: string; // Uploaded/parsed rate sheet text or markdown table
  coverageTemplateJSON?: string;
  coverageBaseUnit?: number;
  link?: string; // External brochure/contract link
  isOldPolicy?: boolean; // 舊保單標記
  policyCategory?: 'main' | 'rider' | 'waiver'; // 主約、附約、豁免
  coveragePeriod?: 'lifetime' | 'term'; // 終身 / 定期
  clauses?: InsuranceClause[];
  clausesJSON?: string;
  waitingPeriodNote?: string; // 等待期補充說明
  minCoverage?: number;
  maxCoverage?: number;
  defaultCoverage?: number;
  coverageStep?: number; // 投保金額增減級距 (萬)
  coverageType?: 'amount' | 'plan'; // 投保方式：'amount' (保額) | 'plan' (計畫別)
  defaultPlan?: string; // 預設方案/計畫
  paymentTerms?: string[];
  defaultPaymentTerm?: string;
  popularCount?: number;
  dmUrl?: string;
  clauseDocUrl?: string;
  rateDocUrl?: string;
  description?: string;
}

export interface InsurancePremium {
  id: string;
  uid?: string;
  insuranceId: string;
  age: number;
  premium: number;
}

export interface User {
  uid: string;
  email: string;
  displayName?: string;
  photoURL?: string;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}
