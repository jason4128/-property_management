/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef, Component, ReactNode } from 'react';
import { 
  Wallet, 
  CreditCard as CreditCardIcon, 
  Building2, 
  TrendingUp, 
  TrendingDown,
  BarChart3, 
  PieChart,
  Plus,
  Trash2,
  RefreshCw,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Calculator,
  Camera,
  Save,
  X,
  Edit2,
  LogOut,
  LogIn,
  Settings,
  Sparkles,
  Link,
  Loader2,
  Info,
  LayoutDashboard,
  FileText,
  FileUp,
  AlertCircle,
  CheckCircle2,
  Copy,
  ChevronLeft,
  GripVertical,
  ShieldCheck,
  Check,
  Pencil,
  MessageSquare,
  FileSearch,
  RotateCcw,
  Paperclip,
  Send,
  PlusCircle,
  MinusCircle,
  ArrowUpRight,
  ClipboardCheck,
  Search,
  HelpCircle,
  Coffee,
  Heart,
  Banknote,
  CalendarRange
} from 'lucide-react';
import { 
  askChildBudgetAdvisor, 
  extractSubsidiesFromFile, 
  extractSubsidiesFromText, 
  genericAiCall,
  analyzePortfolioStructure 
} from './services/aiService';
import { GoogleGenAI, Type } from "@google/genai";
import Markdown from 'react-markdown';
import { motion, AnimatePresence, Reorder } from 'motion/react';
import { TABS, TabId, getApiUrl, fetchStockQuoteUniversal, fetchStockDividendsUniversal, fetchStockHistoryUniversal } from './constants';
import { PieChart as RechartsPieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend, LineChart, Line, XAxis, YAxis, CartesianGrid, AreaChart, Area, BarChart, Bar, Cell as RechartsCell } from 'recharts';
import { 
  SalaryRecord, 
  CreditCard, 
  CreditCardBill,
  BankAccount, 
  Fund, 
  Stock, 
  TaxRecord, 
  TaxStandard, 
  Budget,
  ChildRecord,
  Insurance,
  InsurancePremium,
  YearlyStandard,
  TaxBracket,
  User, 
  OperationType 
} from './types';
import { 
  BASIC_PAY_TABLE, 
  PROFESSIONAL_ALLOWANCE_TABLE, 
  calculateExpectedDeductions 
} from './salaryTable';
import { MockTradingPage } from './components/MockTradingPage';
import { ChildcarePlanner } from './components/ChildcarePlanner';
import IvfExpenses from './components/IvfExpenses';
import { PremiumTrendOverview } from './components/PremiumTrendOverview';
import { ComboSettingsPlan } from './components/ComboSettingsPlan';

import { auth, db } from './firebase';
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  signOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword
} from 'firebase/auth';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  deleteDoc, 
  doc, 
  updateDoc,
  deleteField,
  getDocFromServer,
  getDocs,
  writeBatch,
  setDoc
} from 'firebase/firestore';

// --- Error Handling ---
const getAppTargetUids = (user: any) => {
  const base = [
    'default-user', 
    'local_default_user', 
    'guest-user', 
    'guest', 
    'anonymous', 
    'local_user', 
    'wife_guest_shared',
    'jason2134@gmail.com', 
    'guest@example.com',
    '7VkTK4Ty5NZ9QmbbulQzkZ5cm8N2',
    '9fJCbAnrFGeaG8IAOsUcp3XeUcf2'
  ];
  
  const email = user?.email && !base.includes(user.email) ? user.email : null;
  const currentAuthEmail = auth.currentUser?.email;
  
  return Array.from(new Set([
    ...base, 
    user?.uid, 
    auth.currentUser?.uid,
    email,
    currentAuthEmail
  ])).filter(Boolean);
};

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const targetUids = auth.currentUser ? getAppTargetUids(auth.currentUser) : ['default-user', 'local_default_user'];
  const errInfo: any = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email
      })) || []
    },
    operationType,
    path,
    targetUids // Add targetUids for debugging
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  
  // Provide user feedback
  const friendlyOp = {
    [OperationType.CREATE]: '新增',
    [OperationType.UPDATE]: '更新',
    [OperationType.DELETE]: '刪除',
    [OperationType.LIST]: '讀取列表',
    [OperationType.GET]: '讀取',
    [OperationType.WRITE]: '寫入'
  }[operationType];
  
  console.warn(`資料庫動作提示 (${friendlyOp}): ${errInfo.error}`);
}

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean, errorInfo: string }> {
  state = { hasError: false, errorInfo: '' };

  static getDerivedStateFromError(error: any) {
    return { hasError: true, errorInfo: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
          <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full text-center space-y-4">
            <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
              <X size={32} />
            </div>
            <h2 className="text-2xl font-bold text-slate-800">發生錯誤</h2>
            <p className="text-slate-600">抱歉，應用程式遇到了一些問題。</p>
            <div className="bg-slate-100 p-4 rounded-lg text-left overflow-auto max-h-40">
              <code className="text-xs text-rose-500">{this.state.errorInfo}</code>
            </div>
            <button 
              onClick={() => window.location.reload()}
              className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-all"
            >
              重新整理
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// --- Helpers ---
const toROCDate = (isoDate: string) => {
  if (!isoDate) return "";
  const [year, month] = isoDate.split('-');
  const rocYear = parseInt(year) - 1911;
  return `${rocYear}-${month}`;
};

const fromROCDate = (rocDate: string) => {
  if (!rocDate) return "";
  const [year, month] = rocDate.split('-');
  const westernYear = parseInt(year) + 1911;
  return `${westernYear}-${month}`;
};

// --- AI Service ---
// --- Utilities ---
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const withRetry = async <T extends unknown>(fn: () => Promise<T>, maxRetries = 3, initialDelay = 2000): Promise<T> => {
  let lastError: any;
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;
      const isRetryable = error?.message?.includes('429') || 
                         error?.message?.includes('RESOURCE_EXHAUSTED') ||
                         error?.message?.includes('503') ||
                         error?.message?.includes('UNAVAILABLE');
      
      if (isRetryable && i < maxRetries - 1) {
        const delay = initialDelay * Math.pow(2, i);
        console.warn(`AI request failed, retrying in ${delay}ms... (Attempt ${i + 1}/${maxRetries})`);
        await sleep(delay);
        continue;
      }
      throw error;
    }
  }
  throw lastError;
};

const getApiKey = () => process.env.GEMINI_API_KEY || localStorage.getItem('GEMINI_API_KEY');

const analyzeSalaryInput = async (input: { text?: string, image?: string, mimeType?: string }) => {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured. Please set it in Settings.");
  }
  const ai = new GoogleGenAI({ apiKey });
  
  const prompt = `你是一個專業的財務分析助手。請分析提供的公務員薪資表格（可能是文字、表格、圖片或 PDF）。
  表格包含多個月份的資料，請提取每一列的資訊並以 JSON 陣列格式返回。
  
  欄位對照說明 (請嚴格對應文件中的欄位)：
  - 年月 -> date (請轉換為 民國年-月 格式，例如 115年1月 轉換為 115-01)
  - 職等階 -> rank (例如：薦任七職等、委任五職等)
  - 俸點 -> salaryPoint (例如：505、400)
  
  特別注意職稱與俸點的對應關係 (台灣公務員制度)：
  - 「七年功二」代表「薦任七職等 年功俸二級」，對應俸點為 505。
  - 「七年功一」代表「薦任七職等 年功俸一級」，對應俸點為 490。
  - 「六年功一」代表「薦任六職等 年功俸一級」，對應俸點為 445。
  - 「九年功七」對應 710 俸點。
  - 「九年功六」對應 690 俸點。
  - 「八年功六」對應 630 俸點。
  - 「七年功六」對應 590 俸點。
  - 「六年功六」對應 520 俸點。
  - 「五年功十」對應 520 俸點。
  - 「五年功九」對應 505 俸點。
  - 「五年功八」對應 490 俸點。
  - 請根據文字脈絡推斷正確的職等名稱與俸點數字。
  - 本薪 -> basicPay
  - 專業加給 -> professionalAllowance
  - 獎勵金-醫事及行政 -> medicalIncentive
  - 年終 -> yearEndBonus
  - 考績 -> performanceBonus
  - 加班費 -> overtimePay
  - 其他 (收) -> otherIncome
  - 公保費 -> civilServiceInsurance
  - 健保費 -> healthInsurance
  - 退撫離職金 -> pensionFund
  - 其他 (支) -> otherDeduction
  - 應追領 -> retroactivePay

  請確保：
  1. 返回的是一個包含多個物件的陣列，對應表格中的每一行。
  2. 如果某項資訊不存在或為空白，請設為 0。
  3. 年月請使用民國年格式 (例如 115-01)。
  4. 只返回純 JSON 陣列，不要有任何解釋文字。`;

  const contents: any[] = [{ text: prompt }];
  if (input.text) contents.push({ text: `輸入內容：\n${input.text}` });
  if (input.image) {
    contents.push({
      inlineData: {
        mimeType: input.mimeType || "image/png",
        data: input.image.split(',')[1]
      }
    });
  }

  const response = await withRetry(() => ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: { parts: contents },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            date: { type: Type.STRING },
            rank: { type: Type.STRING },
            salaryPoint: { type: Type.NUMBER },
            basicPay: { type: Type.NUMBER },
            professionalAllowance: { type: Type.NUMBER },
            medicalIncentive: { type: Type.NUMBER },
            overtimePay: { type: Type.NUMBER },
            yearEndBonus: { type: Type.NUMBER },
            performanceBonus: { type: Type.NUMBER },
            otherIncome: { type: Type.NUMBER },
            retroactivePay: { type: Type.NUMBER },
            civilServiceInsurance: { type: Type.NUMBER },
            healthInsurance: { type: Type.NUMBER },
            pensionFund: { type: Type.NUMBER },
            otherDeduction: { type: Type.NUMBER }
          },
          required: [
            "date", "rank", "salaryPoint", "basicPay", "professionalAllowance", 
            "medicalIncentive", "overtimePay", "yearEndBonus", "performanceBonus", 
            "otherIncome", "retroactivePay", "civilServiceInsurance", "healthInsurance", 
            "pensionFund", "otherDeduction"
          ]
        }
      }
    }
  }));

  const textRes = response.text.replace(/```json/g, '').replace(/```/g, '').trim();
  return JSON.parse(textRes || "[]") as Partial<SalaryRecord>[];
};

const analyzeTaxDocument = async (fileBase64: string, mimeType: string) => {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured.");
  const ai = new GoogleGenAI({ apiKey });
  
  const prompt = `你是一個專業的稅務分析助手。請分析提供的所得稅申報書或核定通知書（可能是圖片或 PDF）。
  請提取以下資訊並以 JSON 格式返回：
  - year: 稅務年度 (民國年，數字)
  - salaryUser: 本人薪資收入總額
  - salarySpouse: 配偶薪資收入總額
  - profitIncome: 營利所得 (包含股利 54C)
  - interestIncome: 利息所得
  - otherIncome: 其他所得 (如租賃、執行業務、財產交易、競技競賽及機會中獎等)
  - exemptionsCount: 免稅額人數 (本人+配偶+未滿70歲扶養親屬)
  - exemptionsSeniorCount: 70歲以上扶養親屬人數
  - isMarried: 是否有配偶 (布林值 true/false)
  - filingMethod: 若為夫妻申報，報稅方式 ('joint' | 'salary_user_separate' | 'salary_spouse_separate')，若無法判斷請填 'joint'
  - savingsDeduction: 儲蓄投資特別扣除額
  - disabilityCount: 身心障礙特別扣除人數
  - educationCount: 教育學費特別扣除人數
  - preschoolCount: 幼兒學前特別扣除人數
  - longTermCareCount: 長期照顧特別扣除人數
  - itemizedDeduction: 列舉扣除額總額 (如捐贈、保險費、醫藥費、災害損失、購屋借款利息、房屋租金支出等之合計)
  - withholding: 全部扣繳稅額
  - dividendCredits: 股利及盈餘可抵減稅額
  - note: 備註
  
  請確保：
  1. 返回純 JSON 物件。
  2. 數值均為數字類型。`;

  const response = await withRetry(() => ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: {
      parts: [
        { text: prompt },
        {
          inlineData: {
            mimeType: mimeType,
            data: fileBase64.split(',')[1]
          }
        }
      ]
    },
    config: {
      responseMimeType: 'application/json'
    }
  }));

  const text = response.text.replace(/```json/g, '').replace(/```/g, '').trim();
  return JSON.parse(text) as Partial<TaxRecord>;
};

const analyzeTaxStandards = async (fileBase64: string, mimeType: string) => {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured.");
  const ai = new GoogleGenAI({ apiKey });
  
  const prompt = `你是一個專業的稅務法律助手。請分析提供的台灣個人綜合所得稅年度參數文件（可能是國稅局公告圖片或新聞截圖）。
  請提取該年度的稅務參數並以 JSON 格式返回。
  
  欄位需求：
  - year: 年度 (民國年，如 112)
  - exemptionBase: 一般免稅額
  - exemptionSenior: 70歲以上免稅額
  - standardDeductionSingle: 標準扣除額 (單身)
  - standardDeductionMarried: 標準扣除額 (有配偶)
  - salaryDeductionUnit: 薪資所得特別扣除額
  - savingsDeductionLimit: 儲蓄投資特別扣除額上限 (基準 270,000)
  - disabilityDeductionUnit: 身心障礙特別扣除額
  - educationDeductionUnit: 教育學費特別扣除額
  - preschoolDeductionUnit: 幼兒學前特別扣除額
  - longTermCareDeductionUnit: 長期照顧特別扣除額
  - basicLivingExpenseUnit: 基本生活費 (如 202,000)
  - taxBrackets: 稅率級距陣列，每個物件包含：
    - limit: 該級距上限 (最後一級為 Infinity，請設為 999999999)
    - rate: 稅率 (如 0.05)
    - adjustment: 累進差額
  
  請確保：
  1. 返回純 JSON 物件。
  2. 數值均為數字類型。
  3. 級距請按金額從小到大排列。`;

  const response = await withRetry(() => ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: {
      parts: [
        { text: prompt },
        {
          inlineData: {
            mimeType: mimeType,
            data: fileBase64.split(',')[1]
          }
        }
      ]
    },
    config: {
      responseMimeType: 'application/json'
    }
  }));

  const rawText = response.text.replace(/```json/g, '').replace(/```/g, '').trim();
  const parsed = JSON.parse(rawText);
  if (parsed.taxBrackets) {
    parsed.taxBrackets = parsed.taxBrackets.map((b: any) => ({
      ...b,
      limit: b.limit === 999999999 ? Infinity : b.limit
    }));
  }
  return parsed as Partial<TaxStandard>;
};

// --- Components ---

const EditableCell = ({ 
  value, 
  onSave, 
  type = "text",
  className = "" 
}: { 
  value: any, 
  onSave: (val: any) => void, 
  type?: "text" | "number",
  className?: string
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [tempValue, setTempValue] = useState(value);

  useEffect(() => {
    setTempValue(value);
  }, [value]);

  if (isEditing) {
    return (
      <input
        autoFocus
        type={type === "number" ? "text" : type}
        inputMode={type === "number" ? "numeric" : undefined}
        className={`w-full p-1 border border-indigo-500 rounded outline-none ${className}`}
        value={(type === "number" && tempValue === 0) ? "" : (tempValue ?? "")}
        onChange={(e) => {
          if (type === "number") {
            const val = e.target.value.replace(/[^\d]/g, '');
            setTempValue(val === "" ? 0 : Number(val));
          } else {
            setTempValue(e.target.value);
          }
        }}
        onBlur={() => {
          setIsEditing(false);
          onSave(tempValue);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            setIsEditing(false);
            onSave(tempValue);
          }
          if (e.key === 'Escape') {
            setIsEditing(false);
            setTempValue(value);
          }
        }}
      />
    );
  }

  return (
    <div 
      onDoubleClick={() => setIsEditing(true)}
      className={`cursor-pointer hover:bg-indigo-50/50 p-1 rounded transition-colors ${className}`}
      title="雙擊以編輯"
    >
      {type === "number" ? (value ?? 0).toLocaleString() : value}
    </div>
  );
};

const rankToPointMap: Record<string, number> = {
  '七年功二': 505,
  '七年功一': 490,
  '六年功一': 445,
  '九年功七': 710,
  '九年功六': 690,
  '九年功五': 670,
  '八年功六': 630,
  '八年功五': 610,
  '七年功六': 590,
  '六年功六': 520,
  '五年功十': 520,
  '五年功九': 505,
  '五年功八': 490,
};

const normalizeRank = (rank: string): string => {
  if (!rank) return "";
  const r = rank.trim();
  if (r.includes('七職等') || r.includes('七年功')) return '薦任七職等';
  if (r.includes('六職等') || r.includes('六年功')) return '薦任六職等';
  if (r.includes('五職等') || r.includes('五年功')) return '委任五職等';
  if (r.includes('四職等') || r.includes('四年功')) return '委任四職等';
  if (r.includes('三職等') || r.includes('三年功')) return '委任三職等';
  if (r.includes('二職等') || r.includes('二年功')) return '委任二職等';
  if (r.includes('一職等') || r.includes('一年功')) return '委任一職等';
  if (r.includes('八職等') || r.includes('八年功')) return '薦任八職等';
  if (r.includes('九職等') || r.includes('九年功')) return '薦任九職等';
  if (r.includes('十職等') || r.includes('十年功')) return '簡任十職等';
  if (r.includes('十一職等') || r.includes('十一年功')) return '簡任十一職等';
  if (r.includes('十二職等') || r.includes('十二年功')) return '簡任十二職等';
  if (r.includes('十三職等') || r.includes('十三年功')) return '簡任十三職等';
  if (r.includes('十四職等') || r.includes('十四年功')) return '簡任十四職等';
  return r;
};

export const calculateTaxableIncome = (r: Partial<SalaryRecord>) => {
  return Math.max(0, (r.basicPay || 0) + 
    (r.professionalAllowance || 0) + 
    (r.medicalIncentive || 0) + 
    (r.yearEndBonus || 0) + 
    (r.performanceBonus || 0) + 
    (r.otherIncome || 0) + 
    (r.retroactivePay || 0) + 
    (r.overtimePay || 0) - 
    (r.pensionFund || 0));
};

const calculateWifeRetirementLogic = (config: any) => {
  const getAge = (birthDateStr: string) => {
    const d = new Date(birthDateStr);
    if (isNaN(d.getTime())) return 0;
    const today = new Date();
    let age = today.getFullYear() - d.getFullYear();
    if (today.getMonth() < d.getMonth() || (today.getMonth() === d.getMonth() && today.getDate() < d.getDate())) {
      age--;
    }
    return Math.max(0, age);
  };

  const currentAge = getAge(config.birthDate);
  const yearsToRetire = Math.max(0, config.retirementAge - currentAge);
  const totalYears = config.accumulatedYears + yearsToRetire;
  const avgSal = config.avgSalary60;
  const pensionA = avgSal * totalYears * 0.00775 + 3000;
  const pensionB = avgSal * totalYears * 0.0155;
  const laborInsurancePension = Math.max(pensionA, pensionB);

  const monthlyContribution = config.currentSalary * 0.06;
  const annualContribution = monthlyContribution * 12;
  const r = config.expectedReturn / 100;
  
  let futureBalance = config.laborPensionBalance;
  for (let i = 0; i < yearsToRetire; i++) {
    futureBalance = (futureBalance + annualContribution) * (1 + r);
  }

  let laborPensionMonthly = 0;
  if (futureBalance > 0) {
    const rMonthly = r / 12;
    if (rMonthly === 0) {
      laborPensionMonthly = futureBalance / 240;
    } else {
      laborPensionMonthly = (futureBalance * rMonthly * Math.pow(1 + rMonthly, 240)) / (Math.pow(1 + rMonthly, 240) - 1);
    }
  }

  const totalMonthlyRetirement = laborInsurancePension + laborPensionMonthly;

  const exemptionThreshold1 = 198000 * totalYears;
  const exemptionThreshold2 = 398000 * totalYears;
  let lumpSumTaxableIncome = 0;
  if (futureBalance > exemptionThreshold2) {
    lumpSumTaxableIncome = ((exemptionThreshold2 - exemptionThreshold1) / 2) + (futureBalance - exemptionThreshold2);
  } else if (futureBalance > exemptionThreshold1) {
    lumpSumTaxableIncome = (futureBalance - exemptionThreshold1) / 2;
  }

  const annualAnnuityExemption = 859000;
  const monthlyTaxableIncomeAnnual = Math.max(0, (laborPensionMonthly * 12) - annualAnnuityExemption);

  return {
    totalMonthlyRetirement,
    laborInsurancePension,
    laborPensionMonthly,
    futureBalance,
    totalYears,
    currentAge,
    yearsToRetire,
    annualContribution,
    exemptionThreshold1,
    exemptionThreshold2,
    lumpSumTaxableIncome,
    annualAnnuityExemption,
    monthlyTaxableIncomeAnnual
  };
};

const useWifeRetireConfig = (user: User) => {
  const [retireConfig, setRetireConfigState] = useState({
    birthDate: '1989-01-07',
    retirementAge: 65,
    accumulatedYears: 10.5, 
    avgSalary60: 45800, 
    laborPensionBalance: 300000, 
    currentSalary: 45800, 
    expectedReturn: 6.36, 
  });

  useEffect(() => {
    if (!user || user.email === 'guest@example.com') return;
    const unsub = onSnapshot(doc(db, 'userConfigs', user.uid), (docSnap) => {
      if (docSnap.exists() && docSnap.data().wifeRetireConfig) {
        setRetireConfigState(prev => ({ ...prev, ...docSnap.data().wifeRetireConfig }));
      }
    });
    return () => unsub();
  }, [user]);

  const setRetireConfig = (newConfigOrUpdater: any) => {
    setRetireConfigState(prev => {
      const updatedConfig = typeof newConfigOrUpdater === 'function' ? newConfigOrUpdater(prev) : newConfigOrUpdater;
      
      if (user && user.email !== 'guest@example.com') {
        setDoc(doc(db, 'userConfigs', user.uid), { wifeRetireConfig: updatedConfig }, { merge: true })
        .catch(err => console.error("Error updating retire config:", err));
      }
      return updatedConfig;
    });
  };

  return [retireConfig, setRetireConfig] as const;
};

const WifeSalaryPage = ({ user, setDeleteTarget }: { user: User, setDeleteTarget: (target: any) => void }) => {
  const [activeTab, setActiveTab] = useState<'salary' | 'retirement'>('salary');
  const [salaries, setSalaries] = useState<any[]>([]);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState(false);

  // 退休金參數狀態提升
  const [retireConfig, setRetireConfig] = useWifeRetireConfig(user);

  const calculatedRetirement = calculateWifeRetirementLogic(retireConfig);
  const { totalMonthlyRetirement } = calculatedRetirement;

  const [formData, setFormData] = useState({
    date: new Date().toISOString().substring(0, 7),
    actualSalary: 0,
    insGrade: 0,
    laborIns: 0,
    healthIns: 0,
    laborPension: 0,
    bonus: 0,
    otherDeductions: 0,
    note: ''
  });

  // 自動計算勞健保輔助函數
  const calculateInsurance = (grade: number) => {
    // 勞保上限 45800
    const laborGrade = Math.min(grade, 45800);
    // 勞退上限 150000
    const pensionGrade = Math.min(grade, 150000);
    
    // 估算公式
    const labor = Math.round(laborGrade * 0.12 * 0.2); // 勞保費(自付20%)
    const health = Math.round(grade * 0.0517 * 0.3 * 1); // 健保費(自付30%，假設1口)
    const pension = Math.round(pensionGrade * 0.06); // 勞退 6%

    return { labor, health, pension };
  };

  useEffect(() => {
    // 當級距改變時，嘗試更新欄位一次（若使用者沒手動改過）
    if (formData.insGrade > 0) {
      const { labor, health, pension } = calculateInsurance(formData.insGrade);
      setFormData(prev => ({
        ...prev,
        laborIns: prev.laborIns || labor,
        healthIns: prev.healthIns || health,
        laborPension: prev.laborPension || pension
      }));
    }
  }, [formData.insGrade]);

  useEffect(() => {
    const targetUids = getAppTargetUids(user);
    const q = query(collection(db, 'wifeSalaries'));
    const unsub = onSnapshot(q, (snap) => {
      let recs: any[] = [];
      snap.forEach(d => {
        const data = d.data();
        if (user?.email === 'guest@example.com' || !data.uid || targetUids.includes(data.uid)) {
          recs.push({ ...data, id: d.id });
        }
      });
      recs.sort((a,b) => b.date.localeCompare(a.date));
      setSalaries(recs);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'wifeSalaries');
    });
    return () => unsub();
  }, [user.uid]);

  const handleEdit = (record: any) => {
    setFormData({
      date: record.date,
      actualSalary: record.actualSalary || record.baseSalary || 0,
      insGrade: record.insGrade || record.baseSalary || 0,
      laborIns: record.laborIns,
      healthIns: record.healthIns,
      laborPension: record.laborPension,
      bonus: record.bonus || 0,
      otherDeductions: record.otherDeductions || 0,
      note: record.note || ''
    });
    setEditingId(record.id);
    setIsFormOpen(true);
  };

  const handleCloseForm = () => {
    setIsFormOpen(false);
    setEditingId(null);
    setFormData({
      date: new Date().toISOString().substring(0, 7),
      actualSalary: 0,
      insGrade: 0,
      laborIns: 0,
      healthIns: 0,
      laborPension: 0,
      bonus: 0,
      otherDeductions: 0,
      note: ''
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const netAmount = Number(formData.actualSalary) + Number(formData.bonus) - Number(formData.laborIns) - Number(formData.healthIns) - Number(formData.laborPension) - Number(formData.otherDeductions);
    
    try {
      if (editingId) {
        await updateDoc(doc(db, 'wifeSalaries', editingId), {
          ...formData,
          netAmount,
          actualSalary: Number(formData.actualSalary),
          insGrade: Number(formData.insGrade),
          laborIns: Number(formData.laborIns),
          healthIns: Number(formData.healthIns),
          laborPension: Number(formData.laborPension),
          bonus: Number(formData.bonus),
          otherDeductions: Number(formData.otherDeductions)
        });
      } else {
        await addDoc(collection(db, 'wifeSalaries'), {
          ...formData,
          uid: user.uid,
          netAmount,
          actualSalary: Number(formData.actualSalary),
          insGrade: Number(formData.insGrade),
          laborIns: Number(formData.laborIns),
          healthIns: Number(formData.healthIns),
          laborPension: Number(formData.laborPension),
          bonus: Number(formData.bonus),
          otherDeductions: Number(formData.otherDeductions)
        });
      }
      handleCloseForm();
    } catch (err) {
      handleFirestoreError(err, editingId ? OperationType.UPDATE : OperationType.WRITE, 'wifeSalaries');
    }
  };

  const copyShareLink = () => {
    // 獲取目前網址
    let currentUrl = window.location.href;
    
    // 將私有的 ais-dev 網址轉換為公開的 ais-pre 網址，這樣老婆才能在其他電腦開啟
    let publicUrl = currentUrl.replace('ais-dev-', 'ais-pre-');
    
    const url = new URL(publicUrl);
    url.searchParams.set('page', 'wife-salary');
    
    const finalUrl = url.toString();
    
    navigator.clipboard.writeText(finalUrl).then(() => {
      setCopyStatus(true);
      setTimeout(() => setCopyStatus(false), 2000);
    }).catch(err => {
      console.error('Failed to copy: ', err);
      // 回退方案
      const textArea = document.createElement("textarea");
      textArea.value = finalUrl;
      document.body.appendChild(textArea);
      textArea.select();
      try {
        document.execCommand('copy');
        setCopyStatus(true);
        setTimeout(() => setCopyStatus(false), 2000);
      } catch (err) {
        alert('請手動複製此網址傳給老婆：' + finalUrl);
      }
      document.body.removeChild(textArea);
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 px-4 md:px-0">
        <div>
          <div className="flex items-baseline gap-3 mb-1">
            <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
              <Heart size={28} className="text-rose-500" />
              老婆專屬專區
            </h2>
            <span className="text-xs font-bold bg-rose-50 text-rose-500 px-2 py-0.5 rounded-full border border-rose-100 uppercase tracking-widest">
              Private
            </span>
          </div>
          <p className="text-sm text-slate-500">
            {activeTab === 'salary' ? '薪資與勞健保紀錄管理' : '退休生活支出與年金估算'}
          </p>
        </div>
        
        <div className="flex bg-slate-100 p-1 rounded-xl self-stretch md:self-auto">
          <button 
            onClick={() => setActiveTab('salary')}
            className={`flex-1 md:flex-none flex items-center justify-center gap-2 px-6 py-2 rounded-lg font-bold text-sm transition-all ${activeTab === 'salary' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            <Banknote size={18} />
            薪資紀錄
          </button>
          <button 
            onClick={() => setActiveTab('retirement')}
            className={`flex-1 md:flex-none flex items-center justify-center gap-2 px-6 py-2 rounded-lg font-bold text-sm transition-all ${activeTab === 'retirement' ? 'bg-white text-rose-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            <CalendarRange size={18} />
            退休規劃
          </button>
        </div>

        {activeTab === 'salary' && (
          <div className="flex gap-2 w-full md:w-auto">
            <button 
              onClick={copyShareLink}
              className={`flex-1 md:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-lg transition-all text-sm font-bold border ${copyStatus ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
            >
              {copyStatus ? <Check size={18} /> : <Link size={18} />}
              {copyStatus ? '已複製' : '分享頁面'}
            </button>
            <button 
              onClick={() => setIsFormOpen(true)}
              className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-rose-600 text-white px-6 py-2 rounded-lg hover:bg-rose-700 transition-colors font-bold shadow-lg shadow-rose-200"
            >
              <Plus size={20} /> 新增
            </button>
          </div>
        )}
      </div>

      {activeTab === 'salary' ? (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 px-4 md:px-0">
         <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">平均月實領</p>
            <h3 className="text-3xl font-black text-slate-800">
              ${Math.round(salaries.reduce((acc, s) => acc + (s.netAmount || 0), 0) / (salaries.length || 1)).toLocaleString()}
            </h3>
         </div>
         <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">累計總收入</p>
            <h3 className="text-3xl font-black text-emerald-600">
              ${salaries.reduce((acc, s) => acc + (s.netAmount || 0), 0).toLocaleString()}
            </h3>
         </div>
         <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">預估月領退休金</p>
            <h3 className="text-3xl font-black text-rose-600">
              ${Math.round(totalMonthlyRetirement).toLocaleString()}
            </h3>
         </div>
         <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">累計勞退金</p>
            <h3 className="text-3xl font-black text-indigo-600">
              ${salaries.reduce((acc, s) => acc + (s.laborPension || 0), 0).toLocaleString()}
            </h3>
         </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mx-4 md:mx-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-slate-500 text-xs font-bold uppercase tracking-wider">
              <tr>
                <th className="px-6 py-4">月份</th>
                <th className="px-6 py-4 text-right">實領/投保薪資</th>
                <th className="px-6 py-4 text-center text-rose-500">勞健保費</th>
                <th className="px-6 py-4 text-center text-indigo-500">勞退提繳</th>
                <th className="px-6 py-4 text-right">實領金額</th>
                <th className="px-6 py-4"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {salaries.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-bold text-slate-700">{s.date}</div>
                    {s.note && <div className="text-[10px] text-slate-400">{s.note}</div>}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="font-mono text-slate-600">${(s.actualSalary || s.baseSalary)?.toLocaleString()}</div>
                    <div className="text-[10px] text-slate-400">級距: ${(s.insGrade || s.baseSalary)?.toLocaleString()}</div>
                  </td>
                  <td className="px-6 py-4 text-center">
                    <div className="font-mono text-rose-600">-${(Number(s.laborIns || 0) + Number(s.healthIns || 0)).toLocaleString()}</div>
                    <div className="text-[9px] text-slate-400">勞 {s.laborIns} | 健 {s.healthIns}</div>
                  </td>
                  <td className="px-6 py-4 text-center font-mono text-indigo-600">-${s.laborPension?.toLocaleString()}</td>
                  <td className="px-6 py-4 text-right font-bold text-emerald-600 font-mono">${s.netAmount?.toLocaleString()}</td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-2">
                      <button 
                        onClick={() => handleEdit(s)}
                        className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                        title="編輯"
                      >
                        <Pencil size={16} />
                      </button>
                      <button 
                        onClick={() => setDeleteTarget({ type: 'wifeSalaries', id: s.id, name: `${s.date} 薪資` })}
                        className="p-1.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                        title="刪除"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
        </>
      ) : (
        <WifeRetirementTab 
          user={user} 
          retireConfig={retireConfig} 
          setRetireConfig={setRetireConfig}
          calculatedRetirement={calculatedRetirement}
        />
      )}

      <AnimatePresence>
        {isFormOpen && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[70] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-8 w-full max-w-lg shadow-2xl overflow-y-auto max-h-[90vh]"
            >
              <div className="flex justify-between items-center mb-8">
                <h3 className="text-2xl font-bold text-slate-800">{editingId ? '編輯' : '錄入'}薪資明細</h3>
                <button onClick={handleCloseForm} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
                  <X size={24} className="text-slate-400" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">發薪月份</label>
                  <input 
                    type="month" 
                    required 
                    value={formData.date}
                    onChange={e => setFormData({...formData, date: e.target.value})}
                    className="w-full p-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">實際應領薪資</label>
                    <input 
                      type="number" 
                      required 
                      value={formData.actualSalary}
                      onChange={e => {
                        const val = Number(e.target.value);
                        setFormData(prev => ({
                          ...prev, 
                          actualSalary: val,
                          // 如果投保級距還是0，就默認帶入實際薪資
                          insGrade: prev.insGrade === 0 ? val : prev.insGrade
                        }));
                      }}
                      className="w-full p-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-rose-500"
                      placeholder="實際月薪"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">勞健保投保級距</label>
                    <input 
                      type="number" 
                      required 
                      value={formData.insGrade}
                      onChange={e => setFormData({...formData, insGrade: Number(e.target.value)})}
                      className="w-full p-4 bg-slate-100 border border-indigo-100 rounded-2xl focus:ring-2 focus:ring-indigo-500 font-bold"
                      placeholder="申報級距"
                    />
                    <p className="text-[10px] text-slate-400 mt-1 ml-1 leading-relaxed">以此計算勞退(MAX 15萬)<br/>及勞保(MAX 4.58萬)</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                   <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">其他獎金/加給</label>
                    <input 
                      type="number" 
                      value={formData.bonus}
                      onChange={e => setFormData({...formData, bonus: Number(e.target.value)})}
                      className="w-full p-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-rose-500"
                    />
                  </div>
                  <div className="flex flex-center items-end pb-1">
                    <button 
                      type="button"
                      onClick={() => {
                        const { labor, health, pension } = calculateInsurance(formData.insGrade);
                        setFormData(prev => ({
                          ...prev,
                          laborIns: labor,
                          healthIns: health,
                          laborPension: pension
                        }));
                      }}
                      className="w-full py-4 text-xs font-bold text-indigo-600 bg-indigo-50 rounded-2xl border border-indigo-100 hover:bg-indigo-100 transition-all"
                    >
                      💡 依照級距重新估算代扣
                    </button>
                  </div>
                </div>

                <div className="p-6 bg-rose-50/50 rounded-3xl space-y-4 border border-rose-100">
                   <h4 className="text-xs font-bold text-rose-600 uppercase tracking-widest">代扣項目</h4>
                   <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-rose-400 mb-1">勞保費</label>
                        <input 
                          type="number" 
                          value={formData.laborIns}
                          onChange={e => setFormData({...formData, laborIns: Number(e.target.value)})}
                          className="w-full p-3 bg-white border-none rounded-xl text-sm focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-rose-400 mb-1">健保費</label>
                        <input 
                          type="number" 
                          value={formData.healthIns}
                          onChange={e => setFormData({...formData, healthIns: Number(e.target.value)})}
                          className="w-full p-3 bg-white border-none rounded-xl text-sm focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-rose-400 mb-1">勞退金</label>
                        <input 
                          type="number" 
                          value={formData.laborPension}
                          onChange={e => setFormData({...formData, laborPension: Number(e.target.value)})}
                          className="w-full p-3 bg-white border-none rounded-xl text-sm focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                   </div>
                   <div>
                    <label className="block text-[10px] font-bold text-rose-400 mb-1">其他扣項 (如事病假)</label>
                    <input 
                      type="number" 
                      value={formData.otherDeductions}
                      onChange={e => setFormData({...formData, otherDeductions: Number(e.target.value)})}
                      className="w-full p-3 bg-white border-none rounded-xl text-sm focus:ring-2 focus:ring-rose-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">備註</label>
                  <textarea 
                    value={formData.note}
                    onChange={e => setFormData({...formData, note: e.target.value})}
                    placeholder="例如：發放三節獎金、加班費..."
                    className="w-full p-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-rose-500 h-24"
                  />
                </div>

                <div className="pt-4 flex justify-between items-center bg-slate-50 p-6 -mx-8 -mb-8 rounded-b-3xl">
                  <div className="text-left">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">預算實領</p>
                    <p className="text-xl font-black text-rose-600 font-mono">
                      ${(Number(formData.actualSalary) + Number(formData.bonus) - Number(formData.laborIns) - Number(formData.healthIns) - Number(formData.laborPension) - Number(formData.otherDeductions)).toLocaleString()}
                    </p>
                  </div>
                  <button type="submit" className="bg-rose-600 text-white px-8 py-4 rounded-2xl font-bold shadow-lg shadow-rose-200 hover:bg-rose-700 transition-all">
                    {editingId ? '儲存修改' : '確認新增'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

const SalaryPage = ({ user, setDeleteTarget }: { user: User, setDeleteTarget: (target: any) => void }) => {
  const [subTab, setSubTab] = useState<'mine' | 'wife'>('mine');
  const [records, setRecords] = useState<SalaryRecord[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [isAIModalOpen, setIsAIModalOpen] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiInput, setAiInput] = useState("");
  const [aiFileData, setAiFileData] = useState<{ url: string, type: string, name: string } | null>(null);
  const [editingCell, setEditingCell] = useState<{ id: string, field: keyof SalaryRecord } | null>(null);
  const [editValue, setEditValue] = useState<string | number>("");
  const [isComparing, setIsComparing] = useState(false);
  const [yearlyStandards, setYearlyStandards] = useState<YearlyStandard[]>([]);
  const [isYearlyModalOpen, setIsYearlyModalOpen] = useState(false);
  const [newYearlyStandard, setNewYearlyStandard] = useState({
    year: (new Date().getFullYear() - 1911).toString(),
    basicPay: "",
    professionalAllowance: ""
  });
  const [showYearlySuccess, setShowYearlySuccess] = useState(false);
  
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [showChart, setShowChart] = useState(false);

  const yearlyData = React.useMemo(() => {
    if (records.length === 0) return [];
    const aggregated = records.reduce((acc, r) => {
      const year = r.date.split('-')[0];
      if (!acc[year]) {
        acc[year] = {
          year,
          '實領薪資': 0,
          '固定月薪(含加給/獎勵)': 0,
          '年終/考績獎金': 0,
          '月數': 0
        };
      }
      const totalIncome = (r.basicPay || 0) + (r.professionalAllowance || 0) + (r.medicalIncentive || 0) + (r.overtimePay || 0) + (r.yearEndBonus || 0) + (r.performanceBonus || 0) + (r.otherIncome || 0);
      const totalDeduction = (r.civilServiceInsurance || 0) + (r.healthInsurance || 0) + (r.pensionFund || 0) + (r.otherDeduction || 0) + (r.withholdingTax || 0);
      
      acc[year]['實領薪資'] += (totalIncome - totalDeduction);
      acc[year]['固定月薪(含加給/獎勵)'] += (r.basicPay || 0) + (r.professionalAllowance || 0) + (r.medicalIncentive || 0);
      acc[year]['年終/考績獎金'] += (r.yearEndBonus || 0) + (r.performanceBonus || 0);
      acc[year]['月數'] += 1;
      return acc;
    }, {} as Record<string, any>);

    return Object.entries(aggregated)
      .sort(([yearA], [yearB]) => yearA.localeCompare(yearB))
      .map(([year, data]) => ({
        displayYear: `民國 ${Number(year) - 1911} 年`,
        year,
        '年實領總額': data['實領薪資'],
        '平均月薪(含加給)': Math.round(data['固定月薪(含加給/獎勵)'] / data['月數']),
        '年終/考績總額': data['年終/考績獎金']
      }));
  }, [records]);
  
  const [newRecord, setNewRecord] = useState<Partial<SalaryRecord>>({
    date: new Date().toISOString().slice(0, 7),
    rank: '',
    salaryPoint: 0,
    basicPay: 0,
    professionalAllowance: 0,
    medicalIncentive: 0,
    overtimePay: 0,
    yearEndBonus: 0,
    performanceBonus: 0,
    otherIncome: 0,
    retroactivePay: 0,
    civilServiceInsurance: 0,
    healthInsurance: 0,
    pensionFund: 0,
    otherDeduction: 0,
  });

  useEffect(() => {
    const targetUids = getAppTargetUids(user);
    const q = query(collection(db, 'salaryRecords'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs
        .map(doc => ({ ...doc.data(), id: doc.id } as SalaryRecord))
        .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid));
      setRecords(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'salaryRecords');
    });
    return () => unsubscribe();
  }, [user.uid]);

  useEffect(() => {
    const targetUids = getAppTargetUids(user);
    const q = query(collection(db, 'yearlyStandards'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs
        .map(doc => ({ ...doc.data(), id: doc.id } as YearlyStandard))
        .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid));
      setYearlyStandards(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'yearlyStandards');
    });
    return () => unsubscribe();
  }, [user.uid]);

  const handleManualAddClick = () => {
    if (records.length > 0) {
      const sortedRecords = [...records].sort((a, b) => b.date.localeCompare(a.date));
      const latestRecord = sortedRecords[0];
      const [year, month] = latestRecord.date.split('-');
      let nextMonth = parseInt(month, 10) + 1;
      let nextYear = parseInt(year, 10);
      if (nextMonth > 12) {
        nextMonth = 1;
        nextYear += 1;
      }
      const nextDate = `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
      
      const { id, uid, ...recordData } = latestRecord as any;
      
      setNewRecord({
        ...recordData,
        date: nextDate,
        yearEndBonus: 0,
        performanceBonus: 0,
        overtimePay: 0,
        otherIncome: 0,
        retroactivePay: 0
      });
    } else {
      setNewRecord({
        date: new Date().toISOString().slice(0, 7),
        rank: '',
        salaryPoint: 0,
        basicPay: 0,
        professionalAllowance: 0,
        medicalIncentive: 0,
        overtimePay: 0,
        yearEndBonus: 0,
        performanceBonus: 0,
        otherIncome: 0,
        retroactivePay: 0,
        expectedBasicPay: 0,
        expectedProfessionalAllowance: 0,
        civilServiceInsurance: 0,
        healthInsurance: 0,
        pensionFund: 0,
        otherDeduction: 0
      });
    }
    setIsAdding(true);
  };

  const handleAdd = async () => {
    try {
      const record = {
        ...newRecord,
        uid: user.uid,
      };
      await addDoc(collection(db, 'salaryRecords'), record);
      setIsAdding(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'salaryRecords');
    }
  };

  const handleDelete = async (id: string, name: string) => {
    setDeleteTarget({ type: 'salaryRecords', id, name });
  };

  const handleUpdate = async (id: string, field: keyof SalaryRecord, value: any) => {
    try {
      const updates: any = { [field]: value };
      if (field === 'rank') {
        const point = rankToPointMap[value];
        if (point) {
          updates.salaryPoint = point;
        }
      }
      await updateDoc(doc(db, 'salaryRecords', id), updates);
      setEditingCell(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'salaryRecords');
    }
  };

  const startEditing = (id: string, field: keyof SalaryRecord, value: any) => {
    setEditingCell({ id, field });
    setEditValue(value);
  };

  const calculateDifference = (record: SalaryRecord) => {
    const rocYear = toROCDate(record.date).split('-')[0];
    const standard = yearlyStandards.find(s => s.year === rocYear);
    
    // Priority: 
    // 1. Manually entered expected value on the record itself
    // 2. Yearly standard defined by the user
    // 3. Fallback to 0 if neither is set (user requested no auto-calculation)
    const expectedBasicPay = record.expectedBasicPay ?? (standard?.basicPay || 0);
    const expectedProfessionalAllowance = record.expectedProfessionalAllowance ?? (standard?.professionalAllowance || 0);
    
    // Deductions are always calculated based on the expected basic pay and professional allowance
    const expectedDeductions = calculateExpectedDeductions(expectedBasicPay, expectedProfessionalAllowance);
    
    const basicPayDiff = record.basicPay - expectedBasicPay;
    const allowanceDiff = record.professionalAllowance - expectedProfessionalAllowance;
    const insuranceDiff = record.civilServiceInsurance - expectedDeductions.civilServiceInsurance;
    const healthDiff = record.healthInsurance - expectedDeductions.healthInsurance;
    const pensionDiff = record.pensionFund - expectedDeductions.pensionFund;
    
    // Total diff = (Expected Net) - (Actual Net)
    // Positive means the user is owed money (追領)
    // Negative means the user was overpaid (追扣)
    const actualIncome = record.basicPay + record.professionalAllowance;
    const expectedIncome = expectedBasicPay + expectedProfessionalAllowance;
    const actualDeductions = record.civilServiceInsurance + record.healthInsurance + record.pensionFund;
    const expectedDeductionsTotal = expectedDeductions.civilServiceInsurance + expectedDeductions.healthInsurance + expectedDeductions.pensionFund;
    
    const totalDiff = (expectedIncome - expectedDeductionsTotal) - (actualIncome - actualDeductions);
    
    return {
      basicPayDiff,
      allowanceDiff,
      insuranceDiff,
      healthDiff,
      pensionDiff,
      totalDiff,
      expectedBasicPay,
      expectedProfessionalAllowance,
      expectedDeductions
    };
  };

  const totalOwed = records.reduce((sum, r) => {
    const diff = calculateDifference(r);
    return sum + (diff ? diff.totalDiff : 0);
  }, 0);

  const fillExpectedValues = () => {
    if (!newRecord.rank || !newRecord.salaryPoint) return;
    const normalizedRank = normalizeRank(newRecord.rank);
    const expectedBasicPay = BASIC_PAY_TABLE[newRecord.salaryPoint] || 0;
    const expectedProfessionalAllowance = PROFESSIONAL_ALLOWANCE_TABLE[normalizedRank] || 0;
    
    setNewRecord({
      ...newRecord,
      expectedBasicPay,
      expectedProfessionalAllowance,
      // We still fill actuals as a convenience, but user can change them
      basicPay: expectedBasicPay,
      professionalAllowance: expectedProfessionalAllowance,
    });
  };

  const handleAIAnalyze = async () => {
    if (!aiInput && !aiFileData) return;
    setIsAnalyzing(true);
    try {
      const results = await analyzeSalaryInput({ 
        text: aiInput, 
        image: aiFileData?.url || undefined,
        mimeType: aiFileData?.type
      });
      
      for (const res of results) {
        const record = {
          ...res,
          date: res.date ? fromROCDate(res.date) : new Date().toISOString().slice(0, 7),
          uid: user.uid,
        };
        await addDoc(collection(db, 'salaryRecords'), record);
      }
      
      setIsAIModalOpen(false);
      setAiInput("");
      setAiFileData(null);
    } catch (error: any) {
      console.error("AI Analysis failed:", error);
      alert(`AI 分析失敗: ${error?.message || '未知錯誤'}`);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAddYearlyStandard = async () => {
    try {
      const standard = {
        year: newYearlyStandard.year,
        basicPay: Number(newYearlyStandard.basicPay) || 0,
        professionalAllowance: Number(newYearlyStandard.professionalAllowance) || 0,
        uid: user.uid,
      };
      await addDoc(collection(db, 'yearlyStandards'), standard);
      setNewYearlyStandard({
        year: (new Date().getFullYear() - 1911).toString(),
        basicPay: "",
        professionalAllowance: ""
      });
      setShowYearlySuccess(true);
      setTimeout(() => setShowYearlySuccess(false), 3000);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'yearlyStandards');
    }
  };

  const handleDeleteYearlyStandard = async (id: string, year: string) => {
    setDeleteTarget({ type: 'yearlyStandards', id, name: `${year} 年薪資標準` });
  };

  const handleUpdateYearlyStandard = async (id: string, field: keyof YearlyStandard, value: any) => {
    try {
      await updateDoc(doc(db, 'yearlyStandards', id), { [field]: value });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'yearlyStandards');
    }
  };

  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      if (!isAIModalOpen) return;
      
      const items = event.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf("image") !== -1) {
          const blob = items[i].getAsFile();
          if (blob) {
            const reader = new FileReader();
            reader.onloadend = () => {
              setAiFileData({ url: reader.result as string, type: blob.type, name: blob.name || 'pasted-image.png' });
            };
            reader.readAsDataURL(blob);
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isAIModalOpen]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setAiFileData({ url: reader.result as string, type: file.type, name: file.name });
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col gap-4">
          <h2 className="text-2xl font-bold text-slate-800">薪資記錄</h2>
          <div className="flex gap-2 p-1 bg-slate-200/50 rounded-xl w-fit">
            <button
              onClick={() => setSubTab('mine')}
              className={`px-6 py-2 rounded-lg text-sm font-bold transition-all ${subTab === 'mine' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'}`}
            >
              我的薪資
            </button>
            <button
              onClick={() => setSubTab('wife')}
              className={`px-6 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-1.5 ${subTab === 'wife' ? 'bg-white text-rose-600 shadow-sm' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'}`}
            >
              <Heart size={16} className={subTab === 'wife' ? 'text-rose-500' : ''} /> 老婆薪資
            </button>
          </div>
        </div>

        {subTab === 'mine' && (
          <div className="flex flex-wrap gap-2 self-end md:self-auto">
            <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-lg border border-slate-200 shadow-sm">
              <span className="text-sm font-bold text-slate-500">年份:</span>
              <select 
                className="text-sm border-none focus:ring-0 bg-transparent p-0 pr-8"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
              >
                <option value="all">全部</option>
                {Array.from(new Set(records.map(r => r.date.split('-')[0])))
                  .sort((a, b) => b.localeCompare(a))
                  .map(year => (
                    <option key={year} value={year}>
                      {year} (民國 {Number(year) - 1911} 年)
                    </option>
                  ))
                }
              </select>
            </div>
            <button 
              onClick={() => setShowChart(!showChart)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors shadow-sm ${showChart ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 border border-slate-200'}`}
            >
              <TrendingUp size={20} /> {showChart ? '隱藏圖表' : '顯示趨勢圖'}
            </button>
            <button 
              onClick={() => setIsComparing(!isComparing)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors shadow-sm ${isComparing ? 'bg-rose-600 text-white' : 'bg-white text-slate-600 border border-slate-200'}`}
            >
              <BarChart3 size={20} /> {isComparing ? '關閉比對' : '薪資比對模式'}
            </button>
            <button 
              onClick={() => setIsYearlyModalOpen(true)}
              className="flex items-center gap-2 bg-white text-rose-600 border border-rose-200 px-4 py-2 rounded-lg hover:bg-rose-50 transition-colors shadow-sm"
            >
              <Save size={20} /> 年度應領標準
            </button>
            <button 
              onClick={() => setIsAIModalOpen(true)}
              className="flex items-center gap-2 bg-amber-500 text-white px-4 py-2 rounded-lg hover:bg-amber-600 transition-colors shadow-sm"
            >
              <Calculator size={20} /> AI 智慧辨識
            </button>
            <button 
              onClick={handleManualAddClick}
              className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors shadow-sm"
            >
              <Plus size={20} /> 手動新增
            </button>
          </div>
        )}
      </div>

      {subTab === 'mine' ? (
        <>
          {showChart && records.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          {/* Chart 1: Yearly Net Pay */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white p-5 rounded-xl shadow-sm border border-slate-200"
          >
            <h3 className="font-bold text-slate-800 flex items-center gap-2 mb-4 text-sm">
              <TrendingUp size={16} className="text-indigo-500" />
              年實領總額趨勢
            </h3>
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={yearlyData} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorNet" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.1}/>
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="displayYear" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10 }} tickFormatter={(v) => `${(v/10000).toFixed(0)}萬`} />
                  <Tooltip formatter={(v: any) => [`$${(v || 0).toLocaleString()}`, '年實領']} contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                  <Area type="monotone" dataKey="年實領總額" stroke="#6366f1" strokeWidth={2} fillOpacity={1} fill="url(#colorNet)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </motion.div>

          {/* Chart 2: Average Monthly Pay */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-white p-5 rounded-xl shadow-sm border border-slate-200"
          >
            <h3 className="font-bold text-slate-800 flex items-center gap-2 mb-4 text-sm">
              <TrendingUp size={16} className="text-emerald-500" />
              平均月薪成長 (含加給)
            </h3>
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={yearlyData} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="displayYear" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10 }} tickFormatter={(v) => `${(v/1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v: number) => [`$${(v || 0).toLocaleString()}`, '平均月薪']} contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                  <Line type="monotone" dataKey="平均月薪(含加給)" stroke="#10b981" strokeWidth={3} dot={{ r: 4, fill: '#10b981' }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </motion.div>

          {/* Chart 3: Yearly Bonus Total */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-white p-5 rounded-xl shadow-sm border border-slate-200"
          >
            <h3 className="font-bold text-slate-800 flex items-center gap-2 mb-4 text-sm">
              <TrendingUp size={16} className="text-amber-500" />
              年終/考績獎金總額
            </h3>
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={yearlyData} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorBonus" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.1}/>
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="displayYear" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10 }} tickFormatter={(v) => `${(v/10000).toFixed(0)}萬`} />
                  <Tooltip formatter={(v: number) => [`$${(v || 0).toLocaleString()}`, '獎金總額']} contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                  <Area type="monotone" dataKey="年終/考績總額" stroke="#f59e0b" strokeWidth={2} fillOpacity={1} fill="url(#colorBonus)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </motion.div>
        </div>
      )}

      {isComparing && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-rose-50 border border-rose-200 p-4 rounded-xl flex flex-col md:flex-row justify-between items-center gap-4"
        >
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center">
              <BarChart3 size={24} />
            </div>
            <div>
              <h3 className="font-bold text-rose-800">薪資比對模式已開啟</h3>
              <p className="text-sm text-rose-600">系統將根據您設定的「年度應領薪資」或「單筆應領金額」進行比對。</p>
              <button 
                onClick={() => setIsYearlyModalOpen(true)}
                className="mt-1 text-xs font-bold text-rose-700 hover:text-rose-900 flex items-center gap-1 underline underline-offset-2"
              >
                <Save size={12} /> 設定各年度應領薪資標準 (114, 115等)
              </button>
            </div>
          </div>
          <div className="text-right">
            <p className="text-sm text-rose-600 font-medium">累計差額 (應追領/追扣)</p>
            <p className={`text-2xl font-black ${(totalOwed || 0) > 0 ? 'text-emerald-600' : (totalOwed || 0) < 0 ? 'text-rose-600' : 'text-slate-400'}`}>
              {(totalOwed || 0) > 0 ? `+${(totalOwed || 0).toLocaleString()}` : (totalOwed || 0).toLocaleString()} 元
            </p>
          </div>
        </motion.div>
      )}

      {/* AI Modal */}
      <AnimatePresence>
        {isAIModalOpen && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden"
            >
              <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-amber-50">
                <h3 className="text-xl font-bold text-amber-800 flex items-center gap-2">
                  <Calculator className="text-amber-600" /> AI 智慧辨識
                </h3>
                <button onClick={() => setIsAIModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                  <X size={24} />
                </button>
              </div>
              <div className="p-6 space-y-6">
                <div className="space-y-2">
                  <label className="block text-sm font-bold text-slate-700">貼上薪資單文字或表格內容</label>
                  <textarea 
                    className="w-full h-32 p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 focus:border-transparent outline-none transition-all"
                    placeholder="請貼上薪資單文字內容..."
                    value={aiInput}
                    onChange={e => setAiInput(e.target.value)}
                  />
                </div>
                
                <div className="space-y-2">
                  <label className="block text-sm font-bold text-slate-700">或上傳薪資單檔案 (圖片或 PDF)</label>
                  <div className="flex items-center justify-center w-full">
                    <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-slate-300 border-dashed rounded-xl cursor-pointer bg-slate-50 hover:bg-slate-100 transition-colors">
                      <div className="flex flex-col items-center justify-center pt-5 pb-6">
                        {aiFileData ? (
                          aiFileData.type === 'application/pdf' ? (
                            <div className="flex flex-col items-center gap-1">
                              <FileText className="text-rose-500" size={32} />
                              <p className="text-[10px] font-bold text-slate-500">{aiFileData.name}</p>
                            </div>
                          ) : (
                            <img src={aiFileData.url} alt="Preview" className="h-24 object-contain" />
                          )
                        ) : (
                          <>
                            <Plus className="w-8 h-8 mb-4 text-slate-400" />
                            <p className="mb-2 text-sm text-slate-500 font-semibold">點擊上傳或 PDF 文件</p>
                          </>
                        )}
                      </div>
                      <input type="file" className="hidden" accept="image/*,application/pdf" onChange={handleImageUpload} />
                    </label>
                  </div>
                </div>

                <div className="bg-amber-50 p-4 rounded-xl text-xs text-amber-700 leading-relaxed">
                  💡 提示：您可以直接從 Excel 貼上表格，或是上傳薪資單的照片或 PDF。AI 會自動嘗試辨識本俸、加給及各項扣繳金額。
                </div>
              </div>
              <div className="p-6 bg-slate-50 flex justify-end gap-3">
                <button 
                  onClick={() => setIsAIModalOpen(false)}
                  className="px-6 py-2 text-slate-600 font-medium hover:bg-slate-200 rounded-lg transition-colors"
                >
                  取消
                </button>
                <button 
                  disabled={isAnalyzing || (!aiInput && !aiFileData)}
                  onClick={handleAIAnalyze}
                  className="flex items-center gap-2 bg-amber-500 text-white px-8 py-2 rounded-lg hover:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed shadow-md transition-all"
                >
                  {isAnalyzing ? (
                    <motion.div 
                      animate={{ rotate: 360 }}
                      transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                    >
                      <Calculator size={18} />
                    </motion.div>
                  ) : <Calculator size={18} />}
                  {isAnalyzing ? "分析中..." : "開始分析"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Yearly Standards Modal */}
      <AnimatePresence>
        {isYearlyModalOpen && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-rose-50">
                <h3 className="text-xl font-bold text-rose-800 flex items-center gap-2">
                  <BarChart3 className="text-rose-600" /> 設定各年度應領薪資標準
                </h3>
                <button onClick={() => setIsYearlyModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                  <X size={24} />
                </button>
              </div>
              
              <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">
                <div className="bg-rose-50/50 p-4 rounded-xl border border-rose-100 space-y-4">
                  <h4 className="font-bold text-rose-700 text-sm">新增年度標準</h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1">年度 (民國年)</label>
                      <input 
                        type="text"
                        placeholder="例如：114"
                        className="w-full p-2 border border-slate-200 rounded-lg text-sm"
                        value={newYearlyStandard.year ?? ""}
                        onChange={e => setNewYearlyStandard({...newYearlyStandard, year: e.target.value})}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1">應領本薪</label>
                      <input 
                        type="text"
                        inputMode="numeric"
                        placeholder="請輸入金額"
                        className="w-full p-2 border border-slate-200 rounded-lg text-sm"
                        value={newYearlyStandard.basicPay ?? ""}
                        onChange={e => {
                          const val = e.target.value.replace(/[^\d]/g, '');
                          setNewYearlyStandard({...newYearlyStandard, basicPay: val});
                        }}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1">應領專業加給</label>
                      <input 
                        type="text"
                        inputMode="numeric"
                        placeholder="請輸入金額"
                        className="w-full p-2 border border-slate-200 rounded-lg text-sm"
                        value={newYearlyStandard.professionalAllowance ?? ""}
                        onChange={e => {
                          const val = e.target.value.replace(/[^\d]/g, '');
                          setNewYearlyStandard({...newYearlyStandard, professionalAllowance: val});
                        }}
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <button 
                      onClick={handleAddYearlyStandard}
                      disabled={!newYearlyStandard.year}
                      className="flex-1 bg-rose-600 text-white py-2 rounded-lg font-bold hover:bg-rose-700 disabled:opacity-50 transition-all text-sm shadow-md"
                    >
                      新增年度標準
                    </button>
                    {showYearlySuccess && (
                      <motion.div 
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="bg-emerald-100 text-emerald-700 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 border border-emerald-200"
                      >
                        <Save size={14} /> 已成功新增！
                      </motion.div>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  <h4 className="font-bold text-slate-700 text-sm">已設定的年度標準</h4>
                  {yearlyStandards.length === 0 ? (
                    <p className="text-center text-slate-400 py-8 text-sm">尚無年度標準，請先新增。</p>
                  ) : (
                    <div className="border rounded-xl overflow-hidden">
                      <table className="w-full text-sm">
                        <thead className="bg-slate-50">
                          <tr>
                            <th className="p-3 text-left font-bold text-slate-600">年度</th>
                            <th className="p-3 text-right font-bold text-slate-600">應領本薪</th>
                            <th className="p-3 text-right font-bold text-slate-600">應領加給</th>
                            <th className="p-3 text-center font-bold text-slate-600">操作</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[...yearlyStandards].sort((a, b) => b.year.localeCompare(a.year)).map(s => (
                            <tr key={s.id} className="border-t border-slate-100 hover:bg-slate-50">
                              <td className="p-3 font-bold text-slate-700">{s.year} 年</td>
                              <td className="p-3 text-right">
                                <EditableCell 
                                  value={s.basicPay} 
                                  type="number" 
                                  onSave={(val) => handleUpdateYearlyStandard(s.id, 'basicPay', val)} 
                                />
                              </td>
                              <td className="p-3 text-right">
                                <EditableCell 
                                  value={s.professionalAllowance} 
                                  type="number" 
                                  onSave={(val) => handleUpdateYearlyStandard(s.id, 'professionalAllowance', val)} 
                                />
                              </td>
                              <td className="p-3 text-center">
                                <button 
                                  onClick={() => handleDeleteYearlyStandard(s.id, s.year)}
                                  className="text-rose-400 hover:text-rose-600 transition-colors"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
              
              <div className="p-6 bg-slate-50 flex justify-end">
                <button 
                  onClick={() => setIsYearlyModalOpen(false)}
                  className="px-8 py-2 bg-slate-200 text-slate-700 font-bold rounded-lg hover:bg-slate-300 transition-colors"
                >
                  關閉
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {isAdding && (
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-6"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-bold text-slate-700">
                月份 <span className="text-slate-400 font-normal text-xs">(國曆: {toROCDate(newRecord.date || "")})</span>
              </label>
              <input 
                type="month" 
                className="w-full mt-1 p-2 border rounded-md"
                value={newRecord.date ?? ""}
                onChange={e => setNewRecord({...newRecord, date: e.target.value})}
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-700">職等階</label>
              <input 
                type="text"
                list="rank-options"
                className="w-full mt-1 p-2 border rounded-md"
                placeholder="例如：七年功二"
                value={newRecord.rank ?? ""}
                onChange={e => {
                  const rank = e.target.value;
                  const point = rankToPointMap[rank];
                  setNewRecord({
                    ...newRecord, 
                    rank,
                    salaryPoint: point || newRecord.salaryPoint
                  });
                }}
              />
              <datalist id="rank-options">
                {Object.keys(PROFESSIONAL_ALLOWANCE_TABLE).map(rank => (
                  <option key={rank} value={rank} />
                ))}
                {Object.keys(rankToPointMap).map(rank => (
                  <option key={rank} value={rank} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-700">俸點</label>
              <select 
                className="w-full mt-1 p-2 border rounded-md"
                value={newRecord.salaryPoint ?? ""}
                onChange={e => setNewRecord({...newRecord, salaryPoint: Number(e.target.value)})}
              >
                <option value="">選擇俸點</option>
                {Object.keys(BASIC_PAY_TABLE).map(point => (
                  <option key={point} value={point}>{point}</option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <button 
                onClick={fillExpectedValues}
                disabled={!newRecord.rank || !newRecord.salaryPoint}
                className="w-full mb-0.5 bg-slate-100 text-slate-600 px-4 py-2 rounded-md hover:bg-slate-200 disabled:opacity-50 transition-colors text-sm font-medium flex items-center justify-center gap-2"
              >
                <Calculator size={16} /> 帶入應領標準值
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <h4 className="font-bold text-rose-700 border-b pb-1 flex items-center gap-2">
              <BarChart3 size={18} /> 應領金額設定 (用於比對)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-600">應領本薪</label>
                <input 
                  type="text" 
                  inputMode="numeric"
                  placeholder="請輸入金額"
                  className="w-full mt-1 p-2 border border-rose-100 rounded-md bg-rose-50/30"
                  value={newRecord.expectedBasicPay === 0 ? "" : newRecord.expectedBasicPay}
                  onChange={e => {
                    const val = e.target.value.replace(/[^\d]/g, '');
                    setNewRecord({...newRecord, expectedBasicPay: val === "" ? 0 : Number(val)});
                  }}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-600">應領專業加給</label>
                <input 
                  type="text" 
                  inputMode="numeric"
                  placeholder="請輸入金額"
                  className="w-full mt-1 p-2 border border-rose-100 rounded-md bg-rose-50/30"
                  value={newRecord.expectedProfessionalAllowance === 0 ? "" : newRecord.expectedProfessionalAllowance}
                  onChange={e => {
                    const val = e.target.value.replace(/[^\d]/g, '');
                    setNewRecord({...newRecord, expectedProfessionalAllowance: val === "" ? 0 : Number(val)});
                  }}
                />
              </div>
            </div>
            <p className="text-[10px] text-rose-400 italic">※ 公保、健保、退撫之應扣金額將根據此處設定的「應領本薪」自動計算。</p>
          </div>

          <div className="space-y-4">
            <h4 className="font-bold text-emerald-700 border-b pb-1">實際收入項目 (Actual Income)</h4>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-600">本俸</label>
                <input 
                  type="text" 
                  inputMode="numeric"
                  className="w-full mt-1 p-2 border rounded-md"
                  value={newRecord.basicPay === 0 ? "" : newRecord.basicPay}
                  onChange={e => {
                    const val = e.target.value.replace(/[^\d]/g, '');
                    setNewRecord({...newRecord, basicPay: val === "" ? 0 : Number(val)});
                  }}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-600">專業加給</label>
                <input 
                  type="text" 
                  inputMode="numeric"
                  className="w-full mt-1 p-2 border rounded-md"
                  value={newRecord.professionalAllowance === 0 ? "" : newRecord.professionalAllowance}
                  onChange={e => {
                    const val = e.target.value.replace(/[^\d]/g, '');
                    setNewRecord({...newRecord, professionalAllowance: val === "" ? 0 : Number(val)});
                  }}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-600">醫事獎勵金</label>
                <input 
                  type="text" 
                  inputMode="numeric"
                  className="w-full mt-1 p-2 border rounded-md"
                  value={newRecord.medicalIncentive === 0 ? "" : newRecord.medicalIncentive}
                  onChange={e => {
                    const val = e.target.value.replace(/[^\d]/g, '');
                    setNewRecord({...newRecord, medicalIncentive: val === "" ? 0 : Number(val)});
                  }}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-600">加班費</label>
                <input 
                  type="text" 
                  inputMode="numeric"
                  className="w-full mt-1 p-2 border rounded-md"
                  value={newRecord.overtimePay === 0 ? "" : newRecord.overtimePay}
                  onChange={e => {
                    const val = e.target.value.replace(/[^\d]/g, '');
                    setNewRecord({...newRecord, overtimePay: val === "" ? 0 : Number(val)});
                  }}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-600">年終獎金</label>
                <input 
                  type="text" 
                  inputMode="numeric"
                  className="w-full mt-1 p-2 border rounded-md"
                  value={newRecord.yearEndBonus === 0 ? "" : newRecord.yearEndBonus}
                  onChange={e => {
                    const val = e.target.value.replace(/[^\d]/g, '');
                    setNewRecord({...newRecord, yearEndBonus: val === "" ? 0 : Number(val)});
                  }}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-600">考績獎金</label>
                <input 
                  type="text" 
                  inputMode="numeric"
                  className="w-full mt-1 p-2 border rounded-md"
                  value={newRecord.performanceBonus === 0 ? "" : newRecord.performanceBonus}
                  onChange={e => {
                    const val = e.target.value.replace(/[^\d]/g, '');
                    setNewRecord({...newRecord, performanceBonus: val === "" ? 0 : Number(val)});
                  }}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-600">其他收入</label>
                <input 
                  type="text" 
                  inputMode="numeric"
                  className="w-full mt-1 p-2 border rounded-md"
                  value={newRecord.otherIncome === 0 ? "" : newRecord.otherIncome}
                  onChange={e => {
                    const val = e.target.value.replace(/[^\d]/g, '');
                    setNewRecord({...newRecord, otherIncome: val === "" ? 0 : Number(val)});
                  }}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-600">應追領</label>
                <input 
                  type="text" 
                  inputMode="numeric"
                  className="w-full mt-1 p-2 border rounded-md"
                  value={newRecord.retroactivePay === 0 ? "" : newRecord.retroactivePay}
                  onChange={e => {
                    const val = e.target.value.replace(/[^\d]/g, '');
                    setNewRecord({...newRecord, retroactivePay: val === "" ? 0 : Number(val)});
                  }}
                />
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex justify-between items-center border-b pb-1">
              <h4 className="font-bold text-rose-700">支出項目 (Deductions)</h4>
              <button 
                onClick={() => {
                  const deductions = calculateExpectedDeductions(newRecord.basicPay || 0, newRecord.professionalAllowance || 0);
                  setNewRecord({
                    ...newRecord,
                    civilServiceInsurance: deductions.civilServiceInsurance,
                    healthInsurance: deductions.healthInsurance,
                    pensionFund: deductions.pensionFund
                  });
                }}
                className="text-xs bg-rose-50 text-rose-600 px-2 py-1 rounded border border-rose-200 hover:bg-rose-100 transition-colors"
              >
                依本薪/加給試算
              </button>
            </div>
            <div className="text-[10px] text-slate-400 mb-2">
              註：試算結果為自付部分（公保/退撫 35%，健保 30%），其餘由政府支出。
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-600">公保費</label>
                <input 
                  type="text" 
                  inputMode="numeric"
                  className="w-full mt-1 p-2 border rounded-md"
                  value={newRecord.civilServiceInsurance === 0 ? "" : newRecord.civilServiceInsurance}
                  onChange={e => {
                    const val = e.target.value.replace(/[^\d]/g, '');
                    setNewRecord({...newRecord, civilServiceInsurance: val === "" ? 0 : Number(val)});
                  }}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-600">健保費</label>
                <input 
                  type="text" 
                  inputMode="numeric"
                  className="w-full mt-1 p-2 border rounded-md"
                  value={newRecord.healthInsurance === 0 ? "" : newRecord.healthInsurance}
                  onChange={e => {
                    const val = e.target.value.replace(/[^\d]/g, '');
                    setNewRecord({...newRecord, healthInsurance: val === "" ? 0 : Number(val)});
                  }}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-600">退撫金</label>
                <input 
                  type="text" 
                  inputMode="numeric"
                  className="w-full mt-1 p-2 border rounded-md"
                  value={newRecord.pensionFund === 0 ? "" : newRecord.pensionFund}
                  onChange={e => {
                    const val = e.target.value.replace(/[^\d]/g, '');
                    setNewRecord({...newRecord, pensionFund: val === "" ? 0 : Number(val)});
                  }}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-600">其他扣項</label>
                <input 
                  type="text" 
                  inputMode="numeric"
                  className="w-full mt-1 p-2 border rounded-md"
                  value={newRecord.otherDeduction === 0 ? "" : newRecord.otherDeduction}
                  onChange={e => {
                    const val = e.target.value.replace(/[^\d]/g, '');
                    setNewRecord({...newRecord, otherDeduction: val === "" ? 0 : Number(val)});
                  }}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-600">扣繳稅額</label>
                <input 
                  type="text" 
                  inputMode="numeric"
                  className="w-full mt-1 p-2 border rounded-md"
                  value={newRecord.withholdingTax === 0 ? "" : newRecord.withholdingTax}
                  onChange={e => {
                    const val = e.target.value.replace(/[^\d]/g, '');
                    setNewRecord({...newRecord, withholdingTax: val === "" ? 0 : Number(val)});
                  }}
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <button 
              onClick={() => setIsAdding(false)}
              className="px-6 py-2 text-slate-600 font-medium hover:bg-slate-100 rounded-lg transition-colors"
            >
              取消
            </button>
            <button 
              onClick={handleAdd}
              className="flex items-center gap-2 bg-indigo-600 text-white px-8 py-2 rounded-lg hover:bg-indigo-700 shadow-md transition-all"
            >
              <Save size={18} /> 儲存記錄
            </button>
          </div>
        </motion.div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[1000px] text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200">
              <th className="px-2 py-3 font-bold text-slate-600 sticky left-0 bg-slate-50 z-10 whitespace-nowrap">年月</th>
              <th className="px-2 py-3 font-bold text-slate-600 whitespace-nowrap">職等階</th>
              <th className="px-2 py-3 font-bold text-slate-600 whitespace-nowrap">俸點</th>
              <th className="px-2 py-3 font-bold text-slate-600 text-right whitespace-nowrap">本薪</th>
              {isComparing && (
                <th className="px-2 py-3 font-bold text-rose-600 text-right bg-rose-50/50 whitespace-nowrap">應領</th>
              )}
              <th className="px-2 py-3 font-bold text-slate-600 text-right whitespace-nowrap">專業加給</th>
              {isComparing && (
                <th className="px-2 py-3 font-bold text-rose-600 text-right bg-rose-50/50 whitespace-nowrap">應領</th>
              )}
              <th className="px-2 py-3 font-bold text-slate-600 text-right whitespace-nowrap">獎金</th>
              <th className="px-2 py-3 font-bold text-slate-600 text-right whitespace-nowrap">年終/考績</th>
              <th className="px-2 py-3 font-bold text-slate-600 text-right whitespace-nowrap">加班/其他</th>
              <th className="px-2 py-3 font-bold text-slate-600 text-right whitespace-nowrap">公保</th>
              <th className="px-2 py-3 font-bold text-slate-600 text-right whitespace-nowrap">健保</th>
              <th className="px-2 py-3 font-bold text-slate-600 text-right whitespace-nowrap">退撫</th>
              <th className="px-2 py-3 font-bold text-slate-600 text-right whitespace-nowrap">扣繳稅額</th>
              <th className="px-2 py-3 font-bold text-slate-600 text-right whitespace-nowrap">應追領</th>
              <th className="px-2 py-3 font-bold text-slate-600 text-right bg-emerald-50 whitespace-nowrap">合計實領</th>
              {isComparing && (
                <th className="px-2 py-3 font-bold text-rose-600 text-right bg-rose-50 whitespace-nowrap">比對差額</th>
              )}
              <th className="px-2 py-3 font-bold text-slate-600 text-right whitespace-nowrap">應稅所得</th>
              <th className="px-2 py-3 font-bold text-slate-600 text-right whitespace-nowrap">應稅(年)</th>
              <th className="px-2 py-3 font-bold text-slate-600 text-center">操作</th>
            </tr>
          </thead>
          <tbody>
            {records.length === 0 ? (
              <tr>
                <td colSpan={isComparing ? 20 : 17} className="p-8 text-center text-slate-400">尚無薪資記錄</td>
              </tr>
            ) : (
              records
                .filter(r => selectedYear === "all" || r.date.startsWith(selectedYear))
                .sort((a, b) => b.date.localeCompare(a.date))
                .map(r => {
                const totalIncome = (r.basicPay || 0) + (r.professionalAllowance || 0) + (r.medicalIncentive || 0) + (r.overtimePay || 0) + (r.yearEndBonus || 0) + (r.performanceBonus || 0) + (r.otherIncome || 0);
                const totalDeduction = (r.civilServiceInsurance || 0) + (r.healthInsurance || 0) + (r.pensionFund || 0) + (r.otherDeduction || 0) + (r.withholdingTax || 0);
                const net = totalIncome - totalDeduction;
                
                const year = r.date.split('-')[0];
                const annualTaxable = records
                  .filter(item => item.date.startsWith(year))
                  .reduce((sum, item) => sum + calculateTaxableIncome(item), 0);

                const diff = calculateDifference(r);

                return (
                  <tr key={r.id} className="border-t border-slate-100 hover:bg-slate-50 transition-colors group">
                    <td className="px-2 py-2 text-slate-700 font-bold sticky left-0 bg-white group-hover:bg-slate-50 z-10 whitespace-nowrap">{toROCDate(r.date)}</td>
                    <td className="px-2 py-2 text-slate-600 whitespace-nowrap max-w-[80px] overflow-hidden text-ellipsis">
                      <EditableCell value={r.rank} onSave={(val) => handleUpdate(r.id, 'rank', val)} />
                    </td>
                    <td className="px-2 py-2 text-slate-600 whitespace-nowrap">
                      <EditableCell value={r.salaryPoint} type="number" onSave={(val) => handleUpdate(r.id, 'salaryPoint', val)} />
                    </td>
                    
                    <td className="px-2 py-2 text-right text-slate-600 whitespace-nowrap">
                      <EditableCell 
                        value={r.basicPay} 
                        type="number" 
                        onSave={(val) => handleUpdate(r.id, 'basicPay', val)} 
                        className={isComparing && diff && diff.basicPayDiff !== 0 ? 'text-rose-600 font-bold' : ''}
                      />
                    </td>
                    {isComparing && (
                      <td className="px-2 py-2 text-right bg-rose-50/30 whitespace-nowrap">
                        <EditableCell 
                          value={r.expectedBasicPay || (diff?.expectedBasicPay || 0)} 
                          type="number" 
                          onSave={(val) => handleUpdate(r.id, 'expectedBasicPay', val)} 
                          className="text-rose-600 font-medium"
                        />
                      </td>
                    )}
                    <td className="px-2 py-2 text-right text-slate-600 whitespace-nowrap">
                      <EditableCell 
                        value={r.professionalAllowance} 
                        type="number" 
                        onSave={(val) => handleUpdate(r.id, 'professionalAllowance', val)} 
                        className={isComparing && diff && diff.allowanceDiff !== 0 ? 'text-rose-600 font-bold' : ''}
                      />
                    </td>
                    {isComparing && (
                      <td className="px-2 py-2 text-right bg-rose-50/30 whitespace-nowrap">
                        <EditableCell 
                          value={r.expectedProfessionalAllowance || (diff?.expectedProfessionalAllowance || 0)} 
                          type="number" 
                          onSave={(val) => handleUpdate(r.id, 'expectedProfessionalAllowance', val)} 
                          className="text-rose-600 font-medium"
                        />
                      </td>
                    )}
                    <td className="px-2 py-2 text-right text-slate-600 whitespace-nowrap">
                      <EditableCell value={r.medicalIncentive} type="number" onSave={(val) => handleUpdate(r.id, 'medicalIncentive', val)} />
                    </td>
                    <td className="px-2 py-2 text-right text-slate-600 whitespace-nowrap">
                      <div className="flex flex-col items-end">
                        <div className="flex gap-1">
                          <EditableCell value={r.yearEndBonus} type="number" onSave={(val) => handleUpdate(r.id, 'yearEndBonus', val)} />
                          <span>/</span>
                          <EditableCell value={r.performanceBonus} type="number" onSave={(val) => handleUpdate(r.id, 'performanceBonus', val)} />
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-2 text-right text-slate-600 whitespace-nowrap">
                      <div className="flex flex-col items-end">
                        <div className="flex gap-1">
                          <EditableCell value={r.overtimePay} type="number" onSave={(val) => handleUpdate(r.id, 'overtimePay', val)} />
                          <span>/</span>
                          <EditableCell value={r.otherIncome} type="number" onSave={(val) => handleUpdate(r.id, 'otherIncome', val)} />
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-2 text-right text-rose-500 whitespace-nowrap">
                      <EditableCell 
                        value={r.civilServiceInsurance} 
                        type="number" 
                        onSave={(val) => handleUpdate(r.id, 'civilServiceInsurance', val)} 
                        className={isComparing && diff && diff.insuranceDiff !== 0 ? 'font-bold underline' : ''}
                      />
                      {isComparing && diff && diff.insuranceDiff !== 0 && (
                        <div className="text-[10px] text-rose-400">預估: ${(diff.expectedDeductions.civilServiceInsurance || 0).toLocaleString()}</div>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right text-rose-500 whitespace-nowrap">
                      <EditableCell 
                        value={r.healthInsurance} 
                        type="number" 
                        onSave={(val) => handleUpdate(r.id, 'healthInsurance', val)} 
                        className={isComparing && diff && diff.healthDiff !== 0 ? 'font-bold underline' : ''}
                      />
                      {isComparing && diff && diff.healthDiff !== 0 && (
                        <div className="text-[10px] text-rose-400">預估: ${(diff.expectedDeductions.healthInsurance || 0).toLocaleString()}</div>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right text-rose-500 whitespace-nowrap">
                      <EditableCell 
                        value={r.pensionFund} 
                        type="number" 
                        onSave={(val) => handleUpdate(r.id, 'pensionFund', val)} 
                        className={isComparing && diff && diff.pensionDiff !== 0 ? 'font-bold underline' : ''}
                      />
                      {isComparing && diff && diff.pensionDiff !== 0 && (
                        <div className="text-[10px] text-rose-400">預估: ${(diff.expectedDeductions.pensionFund || 0).toLocaleString()}</div>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right text-rose-500 whitespace-nowrap">
                      <EditableCell value={r.withholdingTax} type="number" onSave={(val) => handleUpdate(r.id, 'withholdingTax', val)} />
                    </td>
                    <td className="px-2 py-2 text-right text-amber-600 whitespace-nowrap">
                      <EditableCell value={r.retroactivePay} type="number" onSave={(val) => handleUpdate(r.id, 'retroactivePay', val)} />
                    </td>
                    <td className="px-2 py-2 text-right text-emerald-600 font-bold bg-emerald-50/30 whitespace-nowrap">${(net || 0).toLocaleString()}</td>
                    
                    {isComparing && (
                      <td className={`px-2 py-2 text-right font-bold bg-rose-50 whitespace-nowrap ${diff && diff.totalDiff > 0 ? 'text-emerald-600' : diff && diff.totalDiff < 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                        {diff ? (diff.totalDiff > 0 ? `+${(diff.totalDiff || 0).toLocaleString()}` : (diff.totalDiff || 0).toLocaleString()) : '-'}
                      </td>
                    )}

                    <td className="px-2 py-2 text-right text-indigo-600 font-medium whitespace-nowrap">
                      ${calculateTaxableIncome(r).toLocaleString()}
                    </td>
                    <td className="px-2 py-2 text-right text-slate-400 whitespace-nowrap">${(annualTaxable || 0).toLocaleString()}</td>
                    <td className="px-2 py-2 text-center whitespace-nowrap">
                      <button 
                        onClick={() => handleDelete(r.id, r.date)}
                        className="text-slate-400 hover:text-rose-500 transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
        </>
      ) : (
        <WifeSalaryPage user={user} setDeleteTarget={setDeleteTarget} />
      )}
    </div>
  );
};

const CreditCardPage = ({ user, setDeleteTarget }: { user: User, setDeleteTarget: (target: any) => void }) => {
  const [cards, setCards] = useState<CreditCard[]>([]);
  const [bills, setBills] = useState<CreditCardBill[]>([]);
  const [isAddingCard, setIsAddingCard] = useState(false);
  const [editingBill, setEditingBill] = useState<{ cardId: string, month: string, amount: number } | null>(null);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [activeView, setActiveView] = useState<'table' | 'charts'>('table');
  
  const [newCard, setNewCard] = useState<Partial<CreditCard>>({
    name: '', bank: '', statementDate: 1, dueDate: 1, limit: 0, currentBalance: 0
  });

  useEffect(() => {
    const targetUids = getAppTargetUids(user);
    const unsubCards = onSnapshot(query(collection(db, 'creditCards')), (snapshot) => {
      const data = snapshot.docs
        .map(doc => ({ ...doc.data(), id: doc.id } as CreditCard))
        .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid));
      setCards(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'creditCards');
    });

    const unsubBills = onSnapshot(query(collection(db, 'creditCardBills')), (snapshot) => {
      const data = snapshot.docs
        .map(doc => ({ ...doc.data(), id: doc.id } as CreditCardBill))
        .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid));
      setBills(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'creditCardBills');
    });

    return () => { unsubCards(); unsubBills(); };
  }, [user.uid]);

  const handleAddCard = async () => {
    try {
      await addDoc(collection(db, 'creditCards'), { ...newCard, uid: user.uid });
      setIsAddingCard(false);
      setNewCard({ name: '', bank: '', statementDate: 1, dueDate: 1, limit: 0, currentBalance: 0 });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'creditCards');
    }
  };

  const handleSaveBill = async () => {
    if (!editingBill) return;
    try {
      const existing = bills.find(b => b.cardId === editingBill.cardId && b.month === editingBill.month);
      const roundedAmount = Math.round(editingBill.amount);
      const shouldBePaid = roundedAmount > 0;
      
      if (existing) {
        await updateDoc(doc(db, 'creditCardBills', existing.id), { 
          amount: roundedAmount,
          isPaid: existing.isPaid ?? shouldBePaid,
          uid: existing.uid || user.uid
        });
      } else {
        await addDoc(collection(db, 'creditCardBills'), { 
          ...editingBill, 
          amount: roundedAmount, 
          isPaid: shouldBePaid,
          uid: user.uid 
        });
      }
      setEditingBill(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'creditCardBills');
    }
  };

  const handleAddNextYear = async () => {
    const maxYear = availableYears.length > 0 ? Math.max(...availableYears) : new Date().getFullYear();
    const nextYear = maxYear + 1;
    if (!confirm(`確定要建立 ${nextYear} 年度的 1-12 月帳單表格嗎？`)) return;
    
    try {
      for (let m = 1; m <= 12; m++) {
        const monthStr = `${nextYear}-${String(m).padStart(2, '0')}`;
        for (const card of cards) {
          await addDoc(collection(db, 'creditCardBills'), {
            cardId: card.id,
            month: monthStr,
            amount: 0,
            isPaid: false,
            uid: user.uid
          });
        }
      }
      setSelectedYear(nextYear);
      alert(`${nextYear} 年度表格已建立`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'creditCardBills');
    }
  };

  const handleTogglePaid = async (billId?: string, cardId?: string, month?: string) => {
    try {
      if (billId) {
        const bill = bills.find(b => b.id === billId);
        await updateDoc(doc(db, 'creditCardBills', billId), { 
          isPaid: !bill?.isPaid,
          uid: bill?.uid || user.uid
        });
      } else if (cardId && month) {
        await addDoc(collection(db, 'creditCardBills'), { cardId, month, amount: 0, isPaid: true, uid: user.uid });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'creditCardBills');
    }
  };

  const handleBatchMarkPaid = async () => {
    if (!confirm('確定要將目前年度所有有填寫金額的帳單標記為「已繳費」嗎？')) return;
    try {
      const yearBills = bills.filter(b => b.month.startsWith(selectedYear.toString()) && b.amount > 0 && !b.isPaid);
      for (const bill of yearBills) {
        await updateDoc(doc(db, 'creditCardBills', bill.id), { 
          isPaid: true,
          uid: bill.uid || user.uid
        });
      }
      alert(`已標記 ${yearBills.length} 筆帳單為已繳費`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'creditCardBills');
    }
  };

  const months = useMemo(() => {
    const list: string[] = [];
    for (let m = 1; m <= 12; m++) {
      list.push(`${selectedYear}-${String(m).padStart(2, '0')}`);
    }
    return list;
  }, [selectedYear]);

  const availableYears = useMemo(() => {
    const years = new Set<number>();
    years.add(new Date().getFullYear());
    bills.forEach(b => {
      const y = parseInt(b.month.split('-')[0]);
      if (!isNaN(y)) years.add(y);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [bills]);

  const toMinguoMonth = (isoMonth: string) => {
    const [y, m] = isoMonth.split('-').map(Number);
    if (!y || !m) return isoMonth;
    return `${y - 1911}年${m}月`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">信用卡帳單管理</h2>
          <div className="flex items-center gap-3 mt-2">
            <p className="text-sm text-slate-500">模仿 Excel 結構，記錄每月各銀行應繳金額</p>
            <div className="flex items-center gap-2">
              <select 
                className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 outline-none"
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
              >
                {availableYears.map(y => (
                  <option key={y} value={y}>{y}年度 ({y-1911}年)</option>
                ))}
              </select>
              <button 
                onClick={handleAddNextYear}
                className="p-1 px-2 bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 transition-colors text-[10px] font-bold flex items-center gap-1"
              >
                <Plus size={12} /> 下一年
              </button>
              <button 
                onClick={handleBatchMarkPaid}
                className="p-1 px-2 bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-100 transition-colors text-[10px] font-bold flex items-center gap-1"
              >
                <Check size={12} /> 一鍵標記已繳
              </button>
            </div>
            <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 ml-2">
              <button 
                onClick={() => setActiveView('table')}
                className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${activeView === 'table' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                表格視圖
              </button>
              <button 
                onClick={() => setActiveView('charts')}
                className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${activeView === 'charts' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                分析圖表
              </button>
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <button 
            onClick={() => setIsAddingCard(true)} 
            className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors shadow-lg font-bold text-sm"
          >
            <Plus size={16} /> 新增卡片
          </button>
        </div>
      </div>

      <AnimatePresence>
        {isAddingCard && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden"
            >
              <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-indigo-50/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-indigo-100 rounded-2xl flex items-center justify-center text-indigo-600">
                    <Plus size={24} />
                  </div>
                  <h3 className="text-xl font-bold text-slate-800">新增信用卡參數</h3>
                </div>
                <button onClick={() => setIsAddingCard(false)} className="p-2 text-slate-400 hover:bg-slate-100 rounded-full transition-colors">
                  <X size={20} />
                </button>
              </div>

              <div className="p-8 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">銀行</label>
                  <input type="text" placeholder="台新, 國泰..." className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 outline-none focus:border-indigo-500 transition-all font-bold" value={newCard.bank ?? ""} onChange={e => setNewCard({...newCard, bank: e.target.value})} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">卡片/名稱</label>
                  <input type="text" placeholder="玫瑰, 英雄聯盟..." className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 outline-none focus:border-indigo-500 transition-all font-bold" value={newCard.name ?? ""} onChange={e => setNewCard({...newCard, name: e.target.value})} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">結帳日</label>
                    <input type="number" min="1" max="31" className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 outline-none focus:border-indigo-500 transition-all font-bold" value={newCard.statementDate ?? 1} onChange={e => setNewCard({...newCard, statementDate: Number(e.target.value)})} />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">付款日</label>
                    <input type="number" min="1" max="31" className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 outline-none focus:border-indigo-500 transition-all font-bold" value={newCard.dueDate ?? 1} onChange={e => setNewCard({...newCard, dueDate: Number(e.target.value)})} />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">信用額度</label>
                  <input type="number" className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 outline-none focus:border-indigo-500 transition-all font-bold" value={newCard.limit ?? 0} onChange={e => setNewCard({...newCard, limit: Number(e.target.value)})} />
                </div>
              </div>

              <div className="p-6 bg-slate-50 border-t border-slate-100 flex gap-3">
                <button onClick={() => setIsAddingCard(false)} className="flex-1 px-6 py-3 font-bold text-slate-600 hover:bg-white rounded-2xl border border-slate-200 transition-all">取消</button>
                <button onClick={handleAddCard} className="flex-1 px-6 py-3 font-bold text-white bg-indigo-600 rounded-2xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100">儲存卡片</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {activeView === 'table' ? (
        <>
          {cards.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 border-2 border-dashed border-slate-200 text-center space-y-4">
          <div className="w-20 h-20 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mx-auto mb-6">
            <CreditCardIcon size={40} />
          </div>
          <h3 className="text-xl font-bold text-slate-800">尚未建立信用卡資料</h3>
          <p className="text-slate-500 max-w-sm mx-auto">請先點擊上方按鈕手動新增卡片資料。</p>
          <button 
            onClick={() => setIsAddingCard(true)}
            className="bg-indigo-600 text-white px-8 py-3 rounded-2xl font-black shadow-xl hover:bg-indigo-700 transition-all transform hover:scale-105"
          >
            立即新增卡片
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="p-3 text-xs font-bold text-slate-500 sticky left-0 z-40 bg-slate-50 w-24 text-center border-r border-slate-200 uppercase tracking-wider">日期</th>
                  {cards.map(card => (
                    <th key={card.id} className="p-3 text-center border-r border-slate-200 min-w-[100px] group relative">
                      <div className="flex flex-col items-center justify-center">
                        <span className="text-[12px] font-black text-slate-800 leading-tight">{card.bank}</span>
                        <span className="text-[10px] font-bold text-slate-400">{card.statementDate}日</span>
                      </div>
                      <button 
                        onClick={() => setDeleteTarget({ type: 'creditCards', id: card.id, name: `${card.bank} ${card.name}` })}
                        className="absolute -top-1 -right-1 p-1 bg-white text-rose-500 rounded-full shadow-md opacity-0 group-hover:opacity-100 transition-opacity z-50 border border-slate-100"
                      >
                        <X size={10} />
                      </button>
                    </th>
                  ))}
                  <th className="p-3 text-xs font-bold text-indigo-500 bg-indigo-50/30 w-32 text-center uppercase tracking-wider">實付 / 未付</th>
                </tr>
              </thead>
              <tbody>
                {months.map(month => {
                  const billMap = new Map<string, CreditCardBill>();
                  cards.forEach(c => {
                    const b = bills.find(bill => bill.cardId === c.id && bill.month === month);
                    if (b) billMap.set(c.id, b);
                  });

                  const monthBillsVisible = Array.from(billMap.values());
                  const paidTotal = monthBillsVisible.filter(b => b.isPaid).reduce((sum, b) => sum + (b.amount || 0), 0);
                  const unpaidTotal = monthBillsVisible.filter(b => !b.isPaid).reduce((sum, b) => sum + (b.amount || 0), 0);
                  const allPaid = cards.length > 0 && monthBillsVisible.length > 0 && monthBillsVisible.every(b => b.isPaid || b.amount === 0);
                  
                  return (
                    <tr key={month} className={`border-b border-slate-100 transition-colors ${allPaid ? 'bg-emerald-50/30' : 'hover:bg-slate-50/50'}`}>
                      <td className="p-3 py-2 text-xs font-bold text-slate-600 border-r border-slate-200 sticky left-0 z-10 bg-white whitespace-nowrap text-center">
                        {toMinguoMonth(month)}
                      </td>
                      {cards.map(card => {
                        const bill = bills.find(b => b.cardId === card.id && b.month === month);
                        const isEditing = editingBill?.cardId === card.id && editingBill?.month === month;
                        
                        return (
                          <td 
                            key={`${card.id}-${month}`} 
                            className={`p-1 px-2 text-right border-r border-slate-100 font-mono transition-all cursor-pointer group relative ${bill?.isPaid ? 'bg-emerald-50/50' : 'hover:bg-indigo-50/30'}`}
                            onClick={() => !isEditing && setEditingBill({ cardId: card.id, month, amount: bill?.amount || 0 })}
                          >
                            <div className="flex flex-col items-end">
                              {isEditing ? (
                                <div className="w-full" onClick={e => e.stopPropagation()}>
                                  <input 
                                    autoFocus
                                    type="number" 
                                    className="w-full bg-white border-2 border-indigo-400 rounded px-1 text-right text-sm font-bold h-7"
                                    value={editingBill.amount}
                                    onChange={e => setEditingBill({ ...editingBill, amount: Number(e.target.value) })}
                                    onKeyDown={e => {
                                      if (e.key === 'Enter') handleSaveBill();
                                      if (e.key === 'Escape') setEditingBill(null);
                                    }}
                                    onBlur={handleSaveBill}
                                  />
                                </div>
                              ) : (
                                <div className="flex items-center justify-end gap-1.5 w-full h-7">
                                  <span className={`font-black text-sm ${bill?.amount ? 'text-slate-800' : 'text-slate-300'}`}>
                                    {bill?.amount !== undefined && bill.amount > 0 ? (Math.round(bill.amount) || 0).toLocaleString() : ""}
                                  </span>
                                  <button 
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleTogglePaid(bill?.id, card.id, month);
                                    }}
                                    className={`p-1 rounded-md transition-colors ${bill?.isPaid ? 'text-emerald-600 bg-emerald-100' : 'text-slate-200 hover:text-indigo-400 hover:bg-slate-100'}`}
                                  >
                                    <Check size={14} strokeWidth={3} />
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>
                        );
                      })}
                      <td className={`p-3 py-2 text-right font-black text-[10px] bg-indigo-50/20 tabular-nums`}>
                        <div className="flex flex-col">
                          <span className="text-emerald-600">${(Math.round(paidTotal) || 0).toLocaleString()}</span>
                          <span className="text-rose-400 text-[9px] border-t border-indigo-100/30 mt-0.5 pt-0.5">${(Math.round(unpaidTotal) || 0).toLocaleString()}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
          )}
        </>
      ) : (
        <CreditCardCharts cards={cards} bills={bills} months={months} selectedYear={selectedYear} />
      )}
      
      <div className="bg-slate-100 p-4 rounded-xl border border-slate-200 flex gap-3 items-start">
        <Info size={20} className="text-slate-400 flex-shrink-0 mt-0.5" />
        <div className="text-xs text-slate-500 space-y-1">
          <p className="font-bold">操作提示：</p>
          <ul className="list-disc list-inside">
            <li>直接點擊金額單元格即可輸入應繳金額，支援整數自動儲存。</li>
            <li>點擊金額旁邊的 <Check size={12} className="inline" /> 勾選框可標記該筆帳單已完成繳費。</li>
            <li>背景呈現 <span className="inline-block w-2 h-2 bg-emerald-100 rounded-sm"></span> 綠色代表該筆或該月帳單已完成繳費。</li>
            <li>您可以透過年份下拉選單切換不同年度的帳單紀錄。</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

const CreditCardCharts = ({ cards, bills, months, selectedYear }: { cards: CreditCard[], bills: CreditCardBill[], months: string[], selectedYear: number }) => {
  const chartData = useMemo(() => {
    // Generate data for each month of the selected year
    return months.map(month => {
      const billMap = new Map<string, CreditCardBill>();
      cards.forEach(c => {
        const b = bills.find(bill => bill.cardId === c.id && bill.month === month);
        if (b) billMap.set(c.id, b);
      });

      const monthBillsVisible = Array.from(billMap.values());
      const data: any = { 
        name: month.split('-', 2)[1] + '月',
        fullMonth: month,
        total: monthBillsVisible.reduce((sum, b) => sum + (b.amount || 0), 0)
      };
      
      cards.forEach(card => {
        const bill = billMap.get(card.id);
        data[card.bank] = bill?.amount || 0;
      });
      
      return data;
    });
  }, [cards, bills, months]);

  const COLORS = [
    '#6366f1', '#ec4899', '#8b5cf6', '#10b981', '#f59e0b', 
    '#3b82f6', '#ef4444', '#06b6d4', '#84cc16', '#a855f7'
  ];

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex flex-col justify-between min-w-0">
          <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mb-4 shrink-0">
            <LayoutDashboard size={20} />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 truncate">年度總支出</p>
            <h4 className="text-xl xl:text-2xl font-black text-slate-800 truncate" title={`$${(chartData.reduce((sum, d) => sum + d.total, 0) || 0).toLocaleString()}`}>
              ${(chartData.reduce((sum, d) => sum + d.total, 0) || 0).toLocaleString()}
            </h4>
          </div>
        </div>
        
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex flex-col justify-between min-w-0">
          <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mb-4 shrink-0">
            <TrendingUp size={20} />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 truncate">平均每月支出</p>
            <h4 className="text-xl xl:text-2xl font-black text-slate-800 truncate" title={`$${(Math.round(chartData.reduce((sum, d) => sum + d.total, 0) / 12) || 0).toLocaleString()}`}>
              ${(Math.round(chartData.reduce((sum, d) => sum + d.total, 0) / 12) || 0).toLocaleString()}
            </h4>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex flex-col justify-between min-w-0">
          <div className="w-10 h-10 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mb-4 shrink-0">
            <CreditCardIcon size={20} />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 truncate">持卡總數</p>
            <h4 className="text-xl xl:text-2xl font-black text-slate-800 truncate">{cards.length} 張</h4>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex flex-col justify-between min-w-0">
          <div className="w-10 h-10 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mb-4 shrink-0">
            <Sparkles size={20} />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 truncate">最高支出月份</p>
            <h4 className="text-xl xl:text-2xl font-black text-slate-800 truncate">
              {chartData.concat().sort((a, b) => b.total - a.total)[0]?.name || 'N/A'}
            </h4>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Total Spending Trend */}
        <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
          <div className="flex justify-between items-center mb-8">
            <div>
              <h3 className="text-lg font-black text-slate-800">總支出趨勢</h3>
              <p className="text-xs text-slate-400 font-bold">{selectedYear} 年度支出走勢</p>
            </div>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 11}} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 11}} tickFormatter={(v) => `$${v}`} />
                <Tooltip 
                  contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontWeight: 'bold' }}
                />
                <Area type="monotone" dataKey="total" stroke="#6366f1" strokeWidth={3} fillOpacity={1} fill="url(#colorTotal)" name="總支出" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Card Comparison */}
        <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
          <div className="flex justify-between items-center mb-8">
            <div>
              <h3 className="text-lg font-black text-slate-800">各卡片支出對比</h3>
              <p className="text-xs text-slate-400 font-bold">不同銀行的每月支出佔比</p>
            </div>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 11}} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 11}} tickFormatter={(v) => `$${v}`} />
                <Tooltip 
                  cursor={{fill: '#f8fafc'}}
                  contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontWeight: 'bold' }}
                />
                <Legend iconType="circle" wrapperStyle={{ paddingTop: '20px', fontSize: '11px', fontWeight: 'bold' }} />
                {cards.map((card, idx) => (
                  <Bar 
                    key={card.id} 
                    dataKey={card.bank} 
                    stackId="a" 
                    fill={COLORS[idx % COLORS.length]} 
                    radius={idx === cards.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]} 
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

const BankPage = ({ user, setDeleteTarget }: { user: User, setDeleteTarget: (target: any) => void }) => {
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newAccount, setNewAccount] = useState<Partial<BankAccount>>({
    name: '', bankName: '', balance: 0, type: 'savings', interestRate: 0, balanceLimit: 0, remark: ''
  });
  const [editingAccount, setEditingAccount] = useState<Partial<BankAccount>>({});

  // AI Scraper state
  const [aiAnalysisUrl, setAiAnalysisUrl] = useState('');
  const [aiAnalysisText, setAiAnalysisText] = useState('');
  const [aiMode, setAiMode] = useState<'url' | 'text'>('url');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [showAiModal, setShowAiModal] = useState(false);
  const [targetForAi, setTargetForAi] = useState<'new' | 'edit'>('new');

  // 利率計算器暫存
  const [calcInterest, setCalcInterest] = useState({ amount: 0, months: 12 });

  useEffect(() => {
    const targetUids = getAppTargetUids(user);
    const q = query(collection(db, 'bankAccounts'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs
        .map(doc => ({ ...doc.data(), id: doc.id } as BankAccount))
        .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid));
      setAccounts(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'bankAccounts');
    });
    return () => unsubscribe();
  }, [user.uid]);

  const handleAdd = async () => {
    try {
      const account = { ...newAccount, uid: user.uid };
      await addDoc(collection(db, 'bankAccounts'), account);
      setIsAdding(false);
      setNewAccount({ name: '', bankName: '', balance: 0, type: 'savings', interestRate: 0, balanceLimit: 0, remark: '' });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'bankAccounts');
    }
  };

  const handleUpdate = async () => {
    if (!editingId) return;
    try {
      await updateDoc(doc(db, 'bankAccounts', editingId), editingAccount);
      setEditingId(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'bankAccounts');
    }
  };

  const handleDelete = async (id: string, name: string) => {
    setDeleteTarget({ type: 'bankAccounts', id, name });
  };

  const startEditing = (acc: BankAccount) => {
    setEditingId(acc.id);
    setEditingAccount(acc);
    setCalcInterest({ amount: 0, months: 12 });
  };

  const syncInterestRate = (type: 'new' | 'edit') => {
    const target = type === 'new' ? newAccount : editingAccount;
    const balance = target.balance || 0;
    if (balance === 0 || calcInterest.amount === 0) return;
    const rate = (calcInterest.amount / balance) * (12 / calcInterest.months) * 100;
    const roundedRate = Math.round(rate * 1000) / 1000;
    if (type === 'new') setNewAccount({...newAccount, interestRate: roundedRate});
    else setEditingAccount({...editingAccount, interestRate: roundedRate});
  };

  const analyzeUrlWithAi = async () => {
    if (aiMode === 'url' && !aiAnalysisUrl) return;
    if (aiMode === 'text' && !aiAnalysisText) return;

    // Use the system-provided key as primary, fallback to localStorage if explicitly managed
    const apiKey = localStorage.getItem('GEMINI_API_KEY');
    
    if (!apiKey) {
      alert("GEMINI_API_KEY is not configured.");
      return;
    }
    
    setIsAnalyzing(true);
    try {
      let text = aiAnalysisText;

      if (aiMode === 'url') {
        const scrapeResp = await fetch(getApiUrl('/api/scrape-url'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: aiAnalysisUrl })
        });
        const scrapeData = await scrapeResp.json();
        if (scrapeData.error) {
          throw new Error(scrapeData.error || "網頁讀取超時或失敗");
        }
        text = scrapeData.text;
      }

      const ai = new GoogleGenAI({ apiKey });
      const prompt = `你是一個專業的金融活動分析師。請分析以下網頁文字內容，提取有關「數位帳戶/高利活存」的優惠資訊：
1. 年度利率 (%) (請提取純數字)
2. 加碼活動條件及限制 (請簡潔總結)
3. 存款上限 (如果有提到，純數字)

網頁內容：
${text}

請嚴格按照以下 JSON 格式回覆：
{
  "rate": number,
  "conditions": "string",
  "limit": number | null
}`;

      const response = await withRetry(() => ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: { parts: [{ text: prompt }] },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              rate: { type: Type.NUMBER },
              conditions: { type: Type.STRING },
              limit: { type: Type.NUMBER, nullable: true }
            },
            required: ["rate", "conditions"]
          }
        }
      }));
      
      const responseText = response.text.replace(/```json/g, '').replace(/```/g, '').trim();
      const result = JSON.parse(responseText || '{}');
      
      if (targetForAi === 'new') {
        setNewAccount({
          ...newAccount, 
          interestRate: result.rate || newAccount.interestRate,
          balanceLimit: result.limit || newAccount.balanceLimit,
          remark: result.conditions || newAccount.remark
        });
      } else {
        setEditingAccount({
          ...editingAccount,
          interestRate: result.rate || editingAccount.interestRate,
          balanceLimit: result.limit || editingAccount.balanceLimit,
          remark: result.conditions || editingAccount.remark
        });
      }
      setShowAiModal(false);
      setAiAnalysisUrl('');
      setAiAnalysisText('');
    } catch (error: any) {
      console.error("AI Analysis failed:", error);
      alert(`AI 分析失敗：${error.message || "請確認網址是否可存取，或嘗試使用「文字貼上」模式。"}`);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const renderNumberInput = (
    label: string, 
    value: number | undefined, 
    onChange: (val: number) => void,
    step?: string
  ) => (
    <div className="space-y-1">
      <label className="text-[10px] font-bold text-slate-400 uppercase">{label}</label>
      <input 
        type="number" 
        step={step}
        className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" 
        value={(value === undefined || value === 0) ? '' : value} 
        placeholder="0"
        onChange={e => onChange(e.target.value === '' ? 0 : Number(e.target.value))} 
      />
    </div>
  );

  const categories = [
    { title: '一般銀行存款', types: ['savings', 'checking', 'fixed'], data: accounts.filter(a => ['savings', 'checking', 'fixed', undefined].includes(a.type)) },
    { title: '高利活存', types: ['high-yield'], data: accounts.filter(a => a.type === 'high-yield') },
    { title: '貸款 / 借貸', types: ['loan'], data: accounts.filter(a => a.type === 'loan') }
  ];

  const totalBalance = accounts.reduce((sum, a) => sum + (a.type === 'loan' ? -a.balance : a.balance), 0);
  const totalLoan = accounts.filter(a => a.type === 'loan').reduce((sum, a) => sum + (a.balance || 0), 0);

  const totalInterest = accounts.reduce((sum, acc) => {
    if (acc.interestRate && acc.balance > 0 && acc.type !== 'loan') {
      return sum + (acc.balance * (acc.interestRate / 100));
    }
    return sum;
  }, 0);

  const maxAgreedDaily = accounts.reduce((sum, a) => sum + (a.agreedTransferDailyLimit || 0), 0);
  const maxNonAgreedDaily = accounts.reduce((sum, a) => sum + (a.nonAgreedTransferDailyLimit || 0), 0);
  const maxAtmDaily = accounts.filter(a => !a.isTransferOnly).reduce((sum, a) => sum + (a.atmWithdrawalDailyLimit || 0), 0);

  return (
    <div className="space-y-8">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">銀行存款</h2>
          <p className="text-sm text-slate-500">管理您的銀行存款、高利活存以及貸款還款進度</p>
        </div>
        <div className="flex gap-3">
          <div className="bg-white px-4 py-2 rounded-xl shadow-sm border border-slate-200 flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center">
              <Calculator size={20} />
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">預計年度領息總計</p>
              <p className="text-lg font-black text-indigo-600">${Math.round(totalInterest).toLocaleString()}</p>
            </div>
          </div>
          {!isAdding && (
            <button onClick={() => setIsAdding(true)} className="flex items-center gap-2 bg-indigo-600 text-white px-6 py-2 rounded-xl hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-100 font-bold">
              <Plus size={20} /> 新增項目
            </button>
          )}
        </div>
      </div>

      {/* Summary Section */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 min-w-0">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1 truncate">存款總額 (不含高利)</p>
          <p className="text-2xl font-black text-slate-800 truncate" title={`$${accounts.filter(a => ['savings', 'checking', 'fixed', undefined].includes(a.type)).reduce((sum, a) => sum + a.balance, 0).toLocaleString()}`}>
            ${accounts.filter(a => ['savings', 'checking', 'fixed', undefined].includes(a.type)).reduce((sum, a) => sum + a.balance, 0).toLocaleString()}
          </p>
        </div>
        <div className="bg-indigo-50 p-6 rounded-2xl border border-indigo-100 min-w-0">
          <p className="text-xs font-bold text-indigo-400 uppercase tracking-widest mb-1 truncate">高利活存總額</p>
          <p className="text-2xl font-black text-indigo-700 truncate" title={`$${accounts.filter(a => a.type === 'high-yield').reduce((sum, a) => sum + a.balance, 0).toLocaleString()}`}>
            ${accounts.filter(a => a.type === 'high-yield').reduce((sum, a) => sum + a.balance, 0).toLocaleString()}
          </p>
        </div>
        <div className="bg-rose-50 p-6 rounded-2xl border border-rose-100 min-w-0">
          <p className="text-xs font-bold text-rose-400 uppercase tracking-widest mb-1 truncate">剩餘貸款總額</p>
          <p className="text-2xl font-black text-rose-700 truncate" title={`$${totalLoan.toLocaleString()}`}>
            ${totalLoan.toLocaleString()}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="lg:col-span-1 bg-white p-4 rounded-2xl border border-indigo-200 flex flex-col justify-center bg-indigo-50/20 shadow-sm">
          <span className="font-bold text-slate-600 mb-1">資產淨值 (存款 - 貸款)</span>
          <span className={`text-2xl font-black ${totalBalance >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
            ${totalBalance.toLocaleString()}
          </span>
        </div>
        <div className="lg:col-span-3 bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap gap-4 items-center shadow-sm">
          <div className="flex items-center gap-3 pr-4 border-r border-slate-100">
            <div className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center text-slate-500">
              <LogOut size={18} className="-translate-y-px -translate-x-px" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">單日約轉上限</p>
              <p className="text-lg font-black text-slate-700">${maxAgreedDaily.toLocaleString()}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 pr-4 border-r border-slate-100">
             <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">單日非約轉上限</p>
              <p className="text-lg font-black text-slate-700">${maxNonAgreedDaily.toLocaleString()}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
             <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">單日 ATM 提領上限</p>
              <p className="text-lg font-black text-slate-700">${maxAtmDaily.toLocaleString()}</p>
            </div>
          </div>
        </div>
      </div>

      {isAdding && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-white p-6 rounded-2xl shadow-lg border border-indigo-100 space-y-4 ring-2 ring-indigo-50">
          <div className="flex justify-between items-center border-b pb-2">
            <h3 className="font-bold text-indigo-900">新增存款項目或貸款</h3>
            <button onClick={() => setIsAdding(false)} className="text-slate-400 hover:text-slate-600"><X size={20}/></button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-1 space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">項目名稱</label>
              <input type="text" placeholder="例如：薪轉戶、房貸" className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" value={newAccount.name || ''} onChange={e => setNewAccount({...newAccount, name: e.target.value})} />
            </div>
            <div className="md:col-span-1 space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">銀行存款</label>
              <input type="text" placeholder="台銀、國泰" className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" value={newAccount.bankName || ''} onChange={e => setNewAccount({...newAccount, bankName: e.target.value})} />
            </div>
            <div className="md:col-span-1 space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">類型</label>
              <select className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" value={newAccount.type || 'savings'} onChange={e => setNewAccount({...newAccount, type: e.target.value as any})}>
                <option value="savings">一般活存</option>
                <option value="high-yield">✨ 高利活存</option>
                <option value="checking">支票帳戶</option>
                <option value="fixed">定期存款</option>
                <option value="loan">貸款 / 借貸</option>
              </select>
            </div>
            {renderNumberInput(newAccount.type === 'loan' ? '剩餘貸款' : '目前餘額', newAccount.balance, val => setNewAccount({...newAccount, balance: val}))}

            {(newAccount.type === 'high-yield' || newAccount.type === 'loan' || newAccount.type === 'fixed' || newAccount.type === 'savings') && (
              <div className="md:col-span-4 bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-4">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider">利率與條件設定</span>
                    {newAccount.type === 'high-yield' && (
                      <button onClick={() => { setTargetForAi('new'); setShowAiModal(true); }} className="flex items-center gap-1.5 px-3 py-1 bg-indigo-600 text-white rounded-full text-xs font-bold hover:bg-indigo-700 transition-all shadow-md">
                        <Sparkles size={12} /> AI 辨識活動網址
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                  {renderNumberInput('年度利率 (%)', newAccount.interestRate, val => setNewAccount({...newAccount, interestRate: val}), "0.001")}
                  {newAccount.type === 'high-yield' && renderNumberInput('優惠存款上限', newAccount.balanceLimit, val => setNewAccount({...newAccount, balanceLimit: val}))}
                  <div className="md:col-span-2 space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">加碼活動條件 / 備註</label>
                    <input type="text" placeholder="例如：需每月轉入2萬、限新戶" className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" value={newAccount.remark || ''} onChange={e => setNewAccount({...newAccount, remark: e.target.value})} />
                  </div>
                </div>
              </div>
            )}
            {newAccount.type === 'loan' && (
              <div className="md:col-span-1">
                {renderNumberInput('每期還款金額', newAccount.monthlyPayment, val => setNewAccount({...newAccount, monthlyPayment: val}))}
              </div>
            )}
            {newAccount.type !== 'loan' && (
              <div className="md:col-span-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-3">額度設定 (轉帳/提領)</span>
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="flex flex-col gap-2 p-3 bg-white rounded border border-slate-100 shadow-sm">
                    <span className="text-[10px] font-bold text-slate-400">約定轉帳</span>
                    {renderNumberInput('單筆', newAccount.agreedTransferPerTxLimit, val => setNewAccount({...newAccount, agreedTransferPerTxLimit: val}))}
                    {renderNumberInput('單日', newAccount.agreedTransferDailyLimit, val => setNewAccount({...newAccount, agreedTransferDailyLimit: val}))}
                    {renderNumberInput('單月', newAccount.agreedTransferMonthlyLimit, val => setNewAccount({...newAccount, agreedTransferMonthlyLimit: val}))}
                  </div>
                  <div className="flex flex-col gap-2 p-3 bg-white rounded border border-slate-100 shadow-sm">
                    <span className="text-[10px] font-bold text-slate-400">非約定轉帳</span>
                    {renderNumberInput('單筆', newAccount.nonAgreedTransferPerTxLimit, val => setNewAccount({...newAccount, nonAgreedTransferPerTxLimit: val}))}
                    {renderNumberInput('單日', newAccount.nonAgreedTransferDailyLimit, val => setNewAccount({...newAccount, nonAgreedTransferDailyLimit: val}))}
                    {renderNumberInput('單月', newAccount.nonAgreedTransferMonthlyLimit, val => setNewAccount({...newAccount, nonAgreedTransferMonthlyLimit: val}))}
                  </div>
                  <div className="flex flex-col gap-2 p-3 bg-white rounded border border-slate-100 shadow-sm relative">
                    <span className="text-[10px] font-bold text-slate-400">ATM 提領</span>
                    <label className="absolute top-3 right-3 flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" className="rounded text-indigo-600 focus:ring-indigo-500 w-3 h-3 cursor-pointer" checked={newAccount.isTransferOnly || false} onChange={e => setNewAccount({...newAccount, isTransferOnly: e.target.checked})} />
                      <span className="text-[9px] font-bold text-rose-500">僅限轉帳(無提款)</span>
                    </label>
                    <div className={`flex flex-col gap-2 ${newAccount.isTransferOnly ? 'opacity-30 pointer-events-none' : ''}`}>
                      {renderNumberInput('單筆', newAccount.atmWithdrawalPerTxLimit, val => setNewAccount({...newAccount, atmWithdrawalPerTxLimit: val}))}
                      {renderNumberInput('單日', newAccount.atmWithdrawalDailyLimit, val => setNewAccount({...newAccount, atmWithdrawalDailyLimit: val}))}
                      {renderNumberInput('單月', newAccount.atmWithdrawalMonthlyLimit, val => setNewAccount({...newAccount, atmWithdrawalMonthlyLimit: val}))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t">
            <button onClick={() => setIsAdding(false)} className="px-4 py-2 text-slate-500 font-medium hover:text-slate-700">取消</button>
            <button onClick={handleAdd} className="bg-indigo-600 text-white px-6 py-2 rounded-lg hover:bg-indigo-700 font-bold shadow-md transition-all active:scale-95">確認儲存</button>
          </div>
        </motion.div>
      )}

      {categories.map((cat, catIdx) => (
        <div key={catIdx} className="space-y-4">
          <div className="flex items-center gap-4 px-2">
            <h3 className="font-black text-slate-400 uppercase tracking-[0.2em] text-xs">{cat.title}</h3>
            <div className="h-px bg-slate-200 flex-1"></div>
            <span className="text-xs font-bold text-slate-400">小計: ${(cat.data.reduce((sum, a) => sum + (a.balance || 0), 0) || 0).toLocaleString()}</span>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[800px]">
              <thead className="bg-slate-50/50 border-b border-slate-200">
                <tr>
                  <th className="p-4 text-[10px] font-black text-slate-400 uppercase tracking-widest w-[25%]">項目名稱</th>
                  <th className="p-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">金額</th>
                  <th className="p-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">利率 / 利息</th>
                  <th className="p-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">備註 / 條件</th>
                  <th className="p-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cat.data.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-300 italic text-sm">此分類暫無資料</td>
                  </tr>
                )}
                {cat.data.map(acc => {
                  const isEditing = editingId === acc.id;
                  const editingType = editingAccount.type || acc.type;
                  const isHighYield = editingType === 'high-yield';
                  const annualInterest = (acc.balance * (acc.interestRate || 0)) / 100;
                  const limitPercent = acc.balanceLimit ? Math.min((acc.balance / acc.balanceLimit) * 100, 100) : 0;

                  if (isEditing) {
                    return (
                      <React.Fragment key={acc.id}>
                        <tr className="bg-indigo-50/30">
                          <td className="p-4">
                            <input className="w-full p-2 border rounded-md mb-1 focus:ring-2 focus:ring-indigo-500 outline-none" type="text" value={editingAccount.name || ''} onChange={e => setEditingAccount({...editingAccount, name: e.target.value})} />
                            <input className="w-full p-1 text-xs border rounded-md mb-1 focus:ring-2 focus:ring-indigo-500 outline-none" type="text" value={editingAccount.bankName || ''} onChange={e => setEditingAccount({...editingAccount, bankName: e.target.value})} />
                            <select className="w-full p-1 text-[10px] border rounded-md focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-slate-500 bg-slate-50" value={editingAccount.type || 'savings'} onChange={e => setEditingAccount({...editingAccount, type: e.target.value as any})}>
                              <option value="savings">一般活存</option>
                              <option value="high-yield">✨ 高利活存</option>
                              <option value="checking">支票帳戶</option>
                              <option value="fixed">定期存款</option>
                              <option value="loan">貸款 / 借貸</option>
                            </select>
                          </td>
                          <td className="p-4 text-right">
                            <input className="p-2 border rounded-md w-full text-right font-black focus:ring-2 focus:ring-indigo-500 outline-none" type="number" value={editingAccount.balance ?? 0} onChange={e => setEditingAccount({...editingAccount, balance: Number(e.target.value)})} />
                            {isHighYield && (
                              <div className="mt-2 text-right">
                                <label className="text-[9px] font-bold text-slate-400 uppercase block mb-1">存款上限</label>
                                <input className="p-1 text-[10px] border rounded w-full text-right focus:ring-2 focus:ring-indigo-500 outline-none" type="number" value={editingAccount.balanceLimit ?? 0} onChange={e => setEditingAccount({...editingAccount, balanceLimit: Number(e.target.value)})} />
                              </div>
                            )}
                          </td>
                          <td className="p-4 text-right">
                            <div className="flex items-center justify-end gap-2 mb-2">
                              <input className="p-1 border rounded w-16 text-right font-bold text-indigo-600 focus:ring-2 focus:ring-indigo-500 outline-none" type="number" step="0.001" value={editingAccount.interestRate ?? 0} onChange={e => setEditingAccount({...editingAccount, interestRate: Number(e.target.value)})} /> %
                            </div>
                            {isHighYield && (
                              <button onClick={() => { setTargetForAi('edit'); setShowAiModal(true); }} className="text-[10px] text-indigo-600 font-bold flex items-center gap-1 justify-end ml-auto hover:underline">
                                <Sparkles size={10} /> AI 重新辨識
                              </button>
                            )}
                          </td>
                          <td className="p-4">
                            <textarea className="w-full p-2 border rounded-md text-xs h-20 bg-white focus:ring-2 focus:ring-indigo-500 outline-none" value={editingAccount.remark || ''} onChange={e => setEditingAccount({...editingAccount, remark: e.target.value})} placeholder="加碼條件或備註" />
                          </td>
                          <td className="p-4 text-center space-y-2 align-top">
                            <button onClick={handleUpdate} className="p-2 bg-indigo-600 text-white rounded-lg block mx-auto hover:bg-indigo-700 shadow-md">
                              <Save size={16} />
                            </button>
                            <button onClick={() => setEditingId(null)} className="p-2 text-slate-400 block mx-auto hover:text-slate-600">
                              <X size={16} />
                            </button>
                          </td>
                        </tr>
                        {editingAccount.type !== 'loan' && (
                          <tr className="bg-indigo-50/10">
                            <td colSpan={5} className="p-4 pt-1 border-b border-indigo-100">
                              <div className="bg-white p-3 border border-indigo-100 rounded-lg">
                                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-2">額度設定 (轉帳/提領)</span>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                  <div className="flex flex-col gap-1.5 p-2 bg-slate-50/50 rounded border border-indigo-50/50">
                                    <span className="text-[10px] font-bold text-slate-400">約定轉帳</span>
                                    {renderNumberInput('單筆', editingAccount.agreedTransferPerTxLimit, val => setEditingAccount({...editingAccount, agreedTransferPerTxLimit: val}))}
                                    {renderNumberInput('單日', editingAccount.agreedTransferDailyLimit, val => setEditingAccount({...editingAccount, agreedTransferDailyLimit: val}))}
                                    {renderNumberInput('單月', editingAccount.agreedTransferMonthlyLimit, val => setEditingAccount({...editingAccount, agreedTransferMonthlyLimit: val}))}
                                  </div>
                                  <div className="flex flex-col gap-1.5 p-2 bg-slate-50/50 rounded border border-indigo-50/50">
                                    <span className="text-[10px] font-bold text-slate-400">非約定轉帳</span>
                                    {renderNumberInput('單筆', editingAccount.nonAgreedTransferPerTxLimit, val => setEditingAccount({...editingAccount, nonAgreedTransferPerTxLimit: val}))}
                                    {renderNumberInput('單日', editingAccount.nonAgreedTransferDailyLimit, val => setEditingAccount({...editingAccount, nonAgreedTransferDailyLimit: val}))}
                                    {renderNumberInput('單月', editingAccount.nonAgreedTransferMonthlyLimit, val => setEditingAccount({...editingAccount, nonAgreedTransferMonthlyLimit: val}))}
                                  </div>
                                  <div className="flex flex-col gap-1.5 p-2 bg-slate-50/50 rounded border border-indigo-50/50 relative">
                                    <span className="text-[10px] font-bold text-slate-400">ATM 提領</span>
                                    <label className="absolute top-2 right-2 flex items-center gap-1 cursor-pointer">
                                      <input type="checkbox" className="rounded text-indigo-600 focus:ring-indigo-500 w-3 h-3 cursor-pointer" checked={editingAccount.isTransferOnly || false} onChange={e => setEditingAccount({...editingAccount, isTransferOnly: e.target.checked})} />
                                      <span className="text-[9px] font-bold text-rose-500">僅限轉帳</span>
                                    </label>
                                    <div className={`flex flex-col gap-1.5 ${editingAccount.isTransferOnly ? 'opacity-30 pointer-events-none' : ''}`}>
                                      {renderNumberInput('單筆', editingAccount.atmWithdrawalPerTxLimit, val => setEditingAccount({...editingAccount, atmWithdrawalPerTxLimit: val}))}
                                      {renderNumberInput('單日', editingAccount.atmWithdrawalDailyLimit, val => setEditingAccount({...editingAccount, atmWithdrawalDailyLimit: val}))}
                                      {renderNumberInput('單月', editingAccount.atmWithdrawalMonthlyLimit, val => setEditingAccount({...editingAccount, atmWithdrawalMonthlyLimit: val}))}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  }

                  return (
                    <tr key={acc.id} className="hover:bg-slate-50 transition-colors group">
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${catIdx === 1 ? 'bg-indigo-100 text-indigo-600' : catIdx === 2 ? 'bg-rose-100 text-rose-600' : 'bg-slate-100 text-slate-600'}`}>
                            {catIdx === 2 ? <TrendingUp className="rotate-180" size={18} /> : <Building2 size={18} />}
                          </div>
                          <div>
                            <p className="font-bold text-slate-800">{acc.name}</p>
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">{acc.bankName}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-4 text-right">
                        <p className={`text-lg font-black ${catIdx === 2 ? 'text-rose-600' : 'text-slate-800'}`}>${(acc.balance || 0).toLocaleString()}</p>
                        {isHighYield && acc.balanceLimit && (
                          <div className="mt-1 w-32 ml-auto">
                            <div className="flex justify-between text-[9px] mb-1 font-bold text-slate-400">
                              <span>進度: {limitPercent.toFixed(0)}%</span>
                              <span>限額: {((acc.balanceLimit || 0) / 10000).toLocaleString()}萬</span>
                            </div>
                            <div className="h-1 w-full bg-slate-100 rounded-full overflow-hidden">
                              <div className={`h-full transition-all duration-500 ${limitPercent >= 100 ? 'bg-amber-400' : 'bg-indigo-500'}`} style={{ width: `${limitPercent}%` }}></div>
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="p-4 text-right">
                        {acc.interestRate ? (
                          <div className="space-y-0.5">
                            <p className="font-bold text-indigo-600">{acc.interestRate}%</p>
                            <p className="text-[10px] text-slate-400 font-bold tracking-tight">預估年{catIdx === 2 ? '利息' : '收益'}: ${(Math.round(annualInterest || 0)).toLocaleString()}</p>
                          </div>
                        ) : '-'}
                      </td>
                      <td className="p-4">
                        {acc.remark ? (
                          <div className="flex gap-1.5 items-start">
                            <Info size={12} className="text-slate-300 mt-0.5 flex-shrink-0" />
                            <p className="text-xs text-slate-500 leading-relaxed font-medium line-clamp-3">{acc.remark}</p>
                          </div>
                        ) : (
                          <p className="text-[10px] text-slate-300 italic font-medium">尚無備註</p>
                        )}
                        {(acc.agreedTransferPerTxLimit || acc.agreedTransferDailyLimit || acc.agreedTransferMonthlyLimit || acc.nonAgreedTransferPerTxLimit || acc.nonAgreedTransferDailyLimit || acc.nonAgreedTransferMonthlyLimit || acc.atmWithdrawalPerTxLimit || acc.atmWithdrawalDailyLimit || acc.atmWithdrawalMonthlyLimit || acc.isTransferOnly) ? (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {acc.isTransferOnly && <span className="px-1.5 py-0.5 bg-rose-50 text-rose-500 rounded text-[10px] font-bold border border-rose-100">僅限轉帳</span>}
                              {acc.agreedTransferPerTxLimit ? <span className="px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded text-[10px]">約筆: {((acc.agreedTransferPerTxLimit)/10000).toFixed(0)}萬</span> : null}
                              {acc.agreedTransferDailyLimit ? <span className="px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded text-[10px]">約日: {((acc.agreedTransferDailyLimit)/10000).toFixed(0)}萬</span> : null}
                              {acc.agreedTransferMonthlyLimit ? <span className="px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded text-[10px]">約月: {((acc.agreedTransferMonthlyLimit)/10000).toFixed(0)}萬</span> : null}
                              {acc.nonAgreedTransferPerTxLimit ? <span className="px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded text-[10px]">非約筆: {((acc.nonAgreedTransferPerTxLimit)/10000).toFixed(0)}萬</span> : null}
                              {acc.nonAgreedTransferDailyLimit ? <span className="px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded text-[10px]">非約日: {((acc.nonAgreedTransferDailyLimit)/10000).toFixed(0)}萬</span> : null}
                              {acc.nonAgreedTransferMonthlyLimit ? <span className="px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded text-[10px]">非約月: {((acc.nonAgreedTransferMonthlyLimit)/10000).toFixed(0)}萬</span> : null}
                              {!acc.isTransferOnly && acc.atmWithdrawalPerTxLimit ? <span className="px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded text-[10px]">ATM筆: {((acc.atmWithdrawalPerTxLimit)/10000).toFixed(0)}萬</span> : null}
                              {!acc.isTransferOnly && acc.atmWithdrawalDailyLimit ? <span className="px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded text-[10px]">ATM日: {((acc.atmWithdrawalDailyLimit)/10000).toFixed(0)}萬</span> : null}
                              {!acc.isTransferOnly && acc.atmWithdrawalMonthlyLimit ? <span className="px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded text-[10px]">ATM月: {((acc.atmWithdrawalMonthlyLimit)/10000).toFixed(0)}萬</span> : null}
                            </div>
                        ) : null}
                      </td>
                      <td className="p-4">
                        <div className="flex justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => startEditing(acc)} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-white rounded-lg shadow-sm border border-transparent hover:border-slate-100 transition-all">
                            <Edit2 size={16} />
                          </button>
                          <button onClick={() => handleDelete(acc.id, acc.name)} className="p-2 text-slate-400 hover:text-rose-600 hover:bg-white rounded-lg shadow-sm border border-transparent hover:border-slate-100 transition-all">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {/* AI Modal with Fallback */}
      {showAiModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-3xl shadow-2xl w-full max-w-lg p-8 space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-indigo-100 rounded-2xl flex items-center justify-center text-indigo-600 shadow-inner">
                <Sparkles size={24} />
              </div>
              <div>
                <h3 className="text-xl font-black text-slate-800">AI 活動自動辨識</h3>
                <p className="text-sm text-slate-500">自動辨識利率與條件</p>
              </div>
            </div>

            <div className="flex bg-slate-100 p-1 rounded-xl gap-1">
              <button 
                onClick={() => setAiMode('url')} 
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${aiMode === 'url' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
              >
                網址讀取
              </button>
              <button 
                onClick={() => setAiMode('text')} 
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${aiMode === 'text' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
              >
                文字貼上
              </button>
            </div>
            
            <div className="space-y-4">
              {aiMode === 'url' ? (
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-widest pl-1">網頁連結 (URL)</label>
                  <div className="relative">
                    <Link size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input 
                      type="url" 
                      placeholder="https://www.bank.com.tw/..." 
                      className="w-full pl-12 pr-4 py-4 bg-slate-50 border-2 border-transparent focus:border-indigo-500 focus:bg-white rounded-2xl outline-none transition-all font-medium" 
                      value={aiAnalysisUrl}
                      onChange={e => setAiAnalysisUrl(e.target.value)}
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-widest pl-1">活動內容文字</label>
                  <textarea 
                    placeholder="請貼上活動網頁的文字內容..." 
                    className="w-full p-4 bg-slate-50 border-2 border-transparent focus:border-indigo-500 focus:bg-white rounded-2xl outline-none transition-all font-medium h-40 resize-none" 
                    value={aiAnalysisText}
                    onChange={e => setAiAnalysisText(e.target.value)}
                  />
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button 
                  onClick={() => setShowAiModal(false)} 
                  disabled={isAnalyzing}
                  className="flex-1 px-4 py-4 text-slate-500 font-bold hover:bg-slate-50 rounded-2xl transition-all disabled:opacity-50"
                >
                  取消
                </button>
                <button 
                  onClick={analyzeUrlWithAi}
                  disabled={isAnalyzing || (aiMode === 'url' ? !aiAnalysisUrl : !aiAnalysisText)}
                  className="flex-[2] px-4 py-4 bg-indigo-600 text-white font-black rounded-2xl hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-200 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isAnalyzing ? <Loader2 className="animate-spin" size={20} /> : <Sparkles size={20} />}
                  {isAnalyzing ? 'AI 分析中...' : '開始分析'}
                </button>
              </div>
            </div>
            
            <div className="bg-amber-50 p-4 rounded-2xl border border-amber-100 flex gap-3">
              <Info size={20} className="text-amber-500 flex-shrink-0 mt-0.5" />
              <p className="text-[11px] text-amber-700 font-medium leading-relaxed">
                提示：若網址讀取失敗（超時或防火牆阻擋），請切換「文字貼上」模式，將網頁內容複製後貼上即可。
              </p>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
};

const InvestmentAnalysisModal = ({ isOpen, onClose, data }: { isOpen: boolean, onClose: () => void, data: any }) => {
  if (!isOpen || !data) return null;

  const COLORS = ['#4f46e5', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899'];

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="flex justify-between items-center p-6 border-b border-slate-100 bg-gradient-to-r from-indigo-50 to-white">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-600 text-white rounded-lg">
              <BarChart3 size={24} />
            </div>
            <div>
              <h3 className="text-xl font-bold text-slate-800">資產結構深度分析報告</h3>
              <p className="text-xs text-slate-500">由 AI 模擬 Python 專業數據分析引擎產出</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-8 bg-slate-50/30">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Country Weight */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
              <div className="flex items-center gap-2 mb-6">
                <PieChart size={20} className="text-indigo-600" />
                <h4 className="font-bold text-slate-800">國家權重分析</h4>
              </div>
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsPieChart>
                    <Pie
                      data={data.countryWeight}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={100}
                      paddingAngle={5}
                      dataKey="value"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    >
                      {data.countryWeight.map((entry: any, index: number) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend verticalAlign="bottom" height={36}/>
                  </RechartsPieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Industry Weight */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
              <div className="flex items-center gap-2 mb-6">
                <BarChart3 size={20} className="text-indigo-600" />
                <h4 className="font-bold text-slate-800">產業類別分佈 (市值 TWD)</h4>
              </div>
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.industryWeight} layout="vertical" margin={{ left: 40, right: 40 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#f1f5f9" />
                    <XAxis type="number" hide />
                    <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} width={100} />
                    <Tooltip 
                      formatter={(value: number) => [`$${Math.floor(value).toLocaleString()}`, '金額']}
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                    />
                    <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                      {data.industryWeight.map((entry: any, index: number) => (
                        <RechartsCell key={`cell-${index}`} fill={COLORS[(index + 2) % COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
             {/* Risk Concentration */}
             <div className="lg:col-span-1 bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col items-center justify-center text-center">
                <div className="w-24 h-24 rounded-full border-8 border-slate-100 flex items-center justify-center relative mb-4">
                   <div className="text-2xl font-bold text-indigo-600">{data.riskConcentration.top5Percentage}%</div>
                   <svg className="absolute inset-0 w-24 h-24 -rotate-90">
                      <circle 
                        cx="48" cy="48" r="40" 
                        fill="none" 
                        stroke="currentColor" 
                        strokeWidth="8" 
                        className="text-indigo-600"
                        strokeDasharray={251.2}
                        strokeDashoffset={251.2 * (1 - data.riskConcentration.top5Percentage / 100)}
                      />
                   </svg>
                </div>
                <h4 className="font-bold text-slate-800">前五大持股總佔比</h4>
                <p className="text-sm text-slate-500 mt-2">
                  {data.riskConcentration.top5Percentage > 60 ? '⚠️ 風險集中度較高' : '✅ 風險分散尚屬良好'}
                </p>
             </div>

             <div className="lg:col-span-2 bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
               <h4 className="font-bold text-slate-800 mb-4">持股集中度明細</h4>
               <div className="overflow-x-auto">
                 <table className="w-full text-sm text-left">
                   <thead className="text-xs text-slate-500 bg-slate-50">
                     <tr>
                       <th className="px-4 py-2">持股名稱</th>
                       <th className="px-4 py-2">佔比</th>
                       <th className="px-4 py-2">風險評估</th>
                     </tr>
                   </thead>
                   <tbody className="divide-y divide-slate-100">
                     {data.riskConcentration.top5Holdings.map((item: any, i: number) => (
                       <tr key={i}>
                         <td className="px-4 py-3 font-medium">{item.name}</td>
                         <td className="px-4 py-3 text-indigo-600 font-bold">{item.percentage}%</td>
                         <td className="px-4 py-3 text-slate-600 italic text-xs">{item.riskComment}</td>
                       </tr>
                     ))}
                   </tbody>
                 </table>
               </div>
             </div>
          </div>

          <div className="bg-white p-8 rounded-2xl shadow-sm border border-indigo-100">
            <div className="flex items-center gap-2 mb-6">
              <Sparkles size={20} className="text-indigo-600" />
              <h4 className="font-bold text-xl text-slate-800">資產配置診斷與 AI 建議</h4>
            </div>
            <div className="prose prose-slate max-w-none text-slate-700 leading-relaxed">
              <div className="markdown-body">
                <Markdown>{data.diagnosis}</Markdown>
              </div>
            </div>
          </div>
        </div>

        <div className="p-6 border-t border-slate-100 bg-slate-50 flex justify-end">
          <button 
            onClick={onClose}
            className="bg-slate-800 text-white px-8 py-3 rounded-xl font-bold hover:bg-slate-900 transition-all shadow-lg shadow-slate-200"
          >
            我已瞭解
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const StockPage = ({ user, setDeleteTarget }: { user: User, setDeleteTarget: (target: any) => void }) => {
  const [stocks, setStocks] = useState<Stock[]>([]);
  const [funds, setFunds] = useState<Fund[]>([]);
  const [selectedSource, setSelectedSource] = useState<'all' | 'Cathay' | 'Firstrade' | 'FundRich'>('all');
  const [selectedStocks, setSelectedStocks] = useState<Set<string>>(new Set());
  const [usdRate, setUsdRate] = useState(32.5); // Default rate

  // AI Recognition State
  const [isAIModalOpen, setIsAIModalOpen] = useState(false);
  const [aiFileData, setAiFileData] = useState<{ url: string, type: string, name: string } | null>(null);
  const [isAIProcessing, setIsAIProcessing] = useState(false);
  const [aiResult, setAiResult] = useState<any[] | null>(null);

  const [isRefreshingPrices, setIsRefreshingPrices] = useState(false);
  const [isRefreshingDividends, setIsRefreshingDividends] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'list' | 'reports' | 'mock-trading'>('list');

  // Portfolio Deep Analysis
  const [isAnalysisModalOpen, setIsAnalysisModalOpen] = useState(false);
  const [isAnalyzingPortfolio, setIsAnalyzingPortfolio] = useState(false);
  const [portfolioAnalysisData, setPortfolioAnalysisData] = useState<any>(null);

  const handleAnalyzePortfolio = async () => {
    if (stocks.length === 0 && funds.length === 0) {
      alert('無可分析的資產資料。');
      return;
    }
    
    setIsAnalyzingPortfolio(true);
    try {
      const result = await analyzePortfolioStructure(stocks, funds, usdRate);
      
      // Save to Firestore
      if (user?.uid) {
        try {
          await addDoc(collection(db, 'portfolioAnalyses'), {
            uid: user.uid,
            createdAt: new Date().toISOString(),
            data: result
          });
        } catch (saveErr) {
          console.error('Failed to save analysis:', saveErr);
        }
      }

      setPortfolioAnalysisData(result);
      setIsAnalysisModalOpen(true);
    } catch (err) {
      console.error('Portfolio Analysis Error:', err);
      alert('資產結構分析失敗，請稍後再試。');
    } finally {
      setIsAnalyzingPortfolio(false);
    }
  };

  const handleRefreshPrices = async () => {
    if (stocks.length === 0) {
      alert('無可更新的股票資料。');
      return;
    }
    
    setIsRefreshingPrices(true);
    setRefreshStatus('準備更新現價...');

    try {
      let successCount = 0;

      const chunkSize = 10;
      for (let i = 0; i < stocks.length; i += chunkSize) {
        const chunk = stocks.slice(i, i + chunkSize);
        setRefreshStatus(`更新中: 第 ${i + 1} 到 ${Math.min(i + chunkSize, stocks.length)} 筆...`);
        
        await Promise.all(chunk.map(async (stock) => {
          try {
            const data = await fetchStockQuoteUniversal(stock.symbol, stock.name);
            const price = data && typeof data.regularMarketPrice === 'number' ? data.regularMarketPrice : null;
            
            if (price !== null && price > 0) {
              await updateDoc(doc(db, 'stocks', stock.id), { 
                currentPrice: price,
                lastPriceUpdate: new Date().toISOString()
              });
              successCount++;
            }
          } catch (e) {
            console.error(`Failed to update ${stock.symbol}:`, e);
          }
        }));
      }

      alert(`現價更新完成！\n成功更新：${successCount} 筆\n失敗：${stocks.length - successCount} 筆`);
    } catch (err) {
      console.error('Refresh error:', err);
      alert('更新現價時發生錯誤，請稍後再試。');
    } finally {
      setIsRefreshingPrices(false);
      setRefreshStatus(null);
    }
  };

  const handleRefreshDividends = async () => {
    const symbols = stocks.map(s => s.symbol.trim()).filter(Boolean);
    if (symbols.length === 0) return;

    setIsRefreshingDividends(true);
    setRefreshStatus('正在抓取歷史股利資料...');
    try {
      const fetchDividends = async (stock: Stock) => {
        const sym = stock.symbol.trim();
        let chartData = null;
        let quote = null;

        try {
          const [qData, cData] = await Promise.all([
            fetchStockQuoteUniversal(sym, stock.name),
            fetchStockDividendsUniversal(sym, stock.name)
          ]);
          quote = qData;
          chartData = cData;
        } catch (e) {
             console.error(`Failed fetching dividends API for ${sym}`, e);
        }

        return { stockId: stock.id, sym, quote, chartData };
      };

      const results = [];
      const batchSize = 10; 
      for (let i = 0; i < stocks.length; i += batchSize) {
        setRefreshStatus(`進度: ${i + 1}/${stocks.length} (正在分析 ${stocks[i].symbol})...`);
        const batch = stocks.slice(i, i + batchSize);
        const batchResults = await Promise.all(batch.map(fetchDividends));
        results.push(...batchResults);
      }

      let successCount = 0;
      const updates = results.map(async (res) => {
        const { stockId, quote, chartData } = res;
        
        let predictedDiv = 0;
        let freqStr = '不定期';

        const dividends = chartData?.events?.dividends;
        if (dividends && Object.keys(dividends).length > 0) {
          const yearDivs: Record<number, any[]> = {};
          Object.values(dividends).forEach((div: any) => {
             const divDateObj = typeof div.date === 'string' ? new Date(div.date) : new Date(div.date * 1000);
             const date = isNaN(divDateObj.getTime()) ? new Date() : divDateObj;
             const year = date.getFullYear();
             if (!yearDivs[year]) yearDivs[year] = [];
             yearDivs[year].push({ amount: div.amount, date: div.date });
          });
          const years = Object.keys(yearDivs).map(Number).sort((a,b) => b - a);
          
          const currentYear = new Date().getFullYear();
          
          let frequencyCount = 0;
          if (years.length > 0) {
            frequencyCount = yearDivs[years[0]].length;
            if (years.length > 1) {
              frequencyCount = Math.max(frequencyCount, yearDivs[years[1]].length);
            }
            if (years.length > 2) {
               frequencyCount = Math.max(frequencyCount, yearDivs[years[2]].length);
            }
          }
          // Some ETFs pay slightly irregularly, making the count vary. 
          if (frequencyCount >= 10) freqStr = '月配';
          else if (frequencyCount >= 5) freqStr = '雙月配';
          else if (frequencyCount >= 3) freqStr = '季配';
          else if (frequencyCount === 2) freqStr = '半年配';
          else if (frequencyCount === 1) freqStr = '年配';

          const targetYear = currentYear - 1;

          if (yearDivs[targetYear]) {
            predictedDiv = yearDivs[targetYear].reduce((sum, d) => sum + d.amount, 0);
          } else if (years.length > 0 && yearDivs[years[0]]) {
            predictedDiv = yearDivs[years[0]].reduce((sum, d) => sum + d.amount, 0);
          }
        }

        if (predictedDiv === 0 && quote?.trailingAnnualDividendRate) {
          predictedDiv = quote.trailingAnnualDividendRate;
        }

        if (predictedDiv > 0) {
          await updateDoc(doc(db, 'stocks', stockId), {
            expectedDividendPerShare: predictedDiv,
            dividendFrequency: freqStr,
            lastDividendUpdate: new Date().toISOString()
          });
          successCount++;
        }
      });

      await Promise.all(updates);
      alert(`股利分析完成！\n成功更新：${successCount} 筆\n(若有誤差可手動修正)`);
    } catch (err) {
      console.error('Refresh error:', err);
      alert('分析失敗，請稍後再試或檢查 API Key。');
    } finally {
      setIsRefreshingDividends(false);
      setRefreshStatus(null);
    }
  };

  useEffect(() => {
    const targetUids = getAppTargetUids(user);
    const q = query(collection(db, 'stocks'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs
        .map(doc => ({ ...doc.data(), id: doc.id } as Stock))
        .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid));
      setStocks(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'stocks');
    });
    return () => unsubscribe();
  }, [user.uid]);

  useEffect(() => {
    const targetUids = getAppTargetUids(user);
    const q = query(collection(db, 'funds'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs
        .map(doc => ({ ...doc.data(), id: doc.id } as Fund))
        .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid));
      setFunds(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'funds');
    });
    return () => unsubscribe();
  }, [user.uid]);

  const handleAIStockRecognition = async () => {
    if (!aiFileData) return;
    setIsAIProcessing(true);
    try {
      const apiKey = getApiKey();
      if (!apiKey) {
        throw new Error("GEMINI_API_KEY is not configured. Please set it in Settings.");
      }
      const ai = new GoogleGenAI({ apiKey });
      const prompt = `這是一份股票或基金庫存明細文件（圖片或 PDF，可能來自國泰證券、Firstrade 或 鉅亨買基金）。請辨識圖中的資訊並以 JSON 格式回傳一個陣列。
      每個物件包含：
      - symbol: 股票代號或基金代號 (例如: 0050, AAPL, 若為基金則填寫代號或 NA)
      - name: 名稱 (例如: 元大台灣50, Apple, 統一黑馬基金)
      - shares: 持有股數或單位數 (數字)
      - averageCost: 平均成本或申購淨值 (數字)
      - currentPrice: 目前股價或最新淨值 (數字)
      - exchangeRate: 匯率 (數字，若無則為 1)
      - totalCost: 總投資成本或付出成本 (數字，請優先讀取畫面中台幣的「付出成本」、「總投資成本」或「投資成本」數值，若無則根據匯率換算為台幣)
      - totalValue: 總價值、市值或現值 (數字，請優先讀取畫面中台幣的「現值」、「約當市值」或「市值」數值，若無則根據匯率換算為台幣)
      
      請注意：鉅亨買基金等平台會有不同幣別，請務必將 totalCost 與 totalValue 設定為「台幣(TWD)」的金額。若圖表上有提供台幣市值與成本請直接讀取。
      請只回傳 JSON 陣列，不要有其他文字。`;

      const response = await withRetry(() => ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: {
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: aiFileData.type,
                data: aiFileData.url.split(',')[1]
              }
            }
          ]
        },
        config: {
          responseMimeType: "application/json"
        }
      }));

      const text = response.text || "";
      const jsonMatch = text.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        const data = JSON.parse(jsonMatch[0]);
        setAiResult(data);
      }
    } catch (error: any) {
      const errorText = typeof error === 'string' ? error : (error?.message || JSON.stringify(error));
      if (errorText.includes('The document has no pages')) {
        console.warn("AI Recognition Error (Expected):", "The document has no pages.");
        alert('辨識失敗: 圖片內容空白或無法讀取。請上傳有效的截圖。');
      } else {
        console.error("AI Recognition Error:", JSON.stringify(error, Object.getOwnPropertyNames(error)));
        alert(`辨識失敗: ${errorText}`);
      }
    } finally {
      setIsAIProcessing(false);
    }
  };

  const handleImportAIResult = async (source: 'Cathay' | 'Firstrade' | 'FundRich') => {
    if (!aiResult) return;
    try {
      if (source === 'FundRich') {
        const q = query(collection(db, 'funds'), where('source', '==', source));
        const snapshot = await getDocs(q);
        const targetUids = getAppTargetUids(user);
        const batchDelete = snapshot.docs
          .filter(d => !d.data().uid || targetUids.includes(d.data().uid))
          .map(fundDoc => deleteDoc(doc(db, 'funds', fundDoc.id)));
        await Promise.all(batchDelete);

        const batchAdd = aiResult.map(item => {
          const calculatedCost = item.totalCost != null ? item.totalCost : (item.averageCost || 0) * (item.shares || 0) * (item.exchangeRate || 1);
          const calculatedValue = item.totalValue != null ? item.totalValue : (item.currentPrice || 0) * (item.shares || 0) * (item.exchangeRate || 1);
          return addDoc(collection(db, 'funds'), {
            name: item.name || '',
            units: item.shares || 0,
            cost: calculatedCost,
            currentValue: calculatedValue,
            source,
            uid: user.uid
          });
        });
        await Promise.all(batchAdd);
      } else {
        const stocksToDelete = stocks.filter(s => s.source === source);
        const batchDelete = stocksToDelete.map(stock => deleteDoc(doc(db, 'stocks', stock.id)));
        await Promise.all(batchDelete);

        const batchAdd = aiResult.map(item => {
          return addDoc(collection(db, 'stocks'), {
            ...item,
            source,
            uid: user.uid
          });
        });
        await Promise.all(batchAdd);
      }
      
      setIsAIModalOpen(false);
      setAiResult(null);
      setAiFileData(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, source === 'FundRich' ? 'funds' : 'stocks');
    }
  };

  const handleDelete = async (id: string, name: string) => {
    setDeleteTarget({ type: 'stocks', id, name });
  };

  const [selectedStock, setSelectedStock] = useState<Stock | null>(null);
  const [stockData, setStockData] = useState<any>(null);
  const [historyData, setHistoryData] = useState<any[]>([]);
  const [dividendData, setDividendData] = useState<any[]>([]);
  const [isFetchingData, setIsFetchingData] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      if (!selectedStock) {
        setStockData(null);
        setHistoryData([]);
        setDividendData([]);
        return;
      }

      setIsFetchingData(true);
      setStockData(null);
      setHistoryData([]);
      setDividendData([]);

      const sym = selectedStock.symbol.trim();
      let quotes: any[] = [];
      let meta: any = {};
      let finalDivRes: any = null;

      // 1. Fetch stock history (parallel)
      const fetchHistoryPromise = (async () => {
        try {
          const data = await fetchStockHistoryUniversal(sym);
          if (Array.isArray(data)) {
            quotes = data;
            const hist = data.map((q: any) => ({
              date: new Date(q.date).getTime(),
              close: q.close
            })).filter((h: any) => h.close !== null && h.close !== undefined).sort((a: any, b: any) => a.date - b.date);
            setHistoryData(hist);
          }
        } catch (e) {
          console.error("Stock history fetch failed:", e);
        }
      })();

      // 2. Fetch stock current quote (parallel)
      const fetchQuotePromise = (async () => {
        try {
          const qData = await fetchStockQuoteUniversal(sym, selectedStock.name);
          if (qData) {
            meta = qData;
          }
        } catch (e) {
          console.error("Stock quote fetch failed:", e);
        }
      })();

      // 3. Fetch stock dividends (parallel)
      const fetchDividendsPromise = (async () => {
        try {
          const data = await fetchStockDividendsUniversal(sym, selectedStock.name);
          if (data && data.meta) {
            meta = { ...meta, ...data.meta };
          }
          if (data && data.events && data.events.dividends) {
            finalDivRes = data.events.dividends;
          }
        } catch (e) {
          console.error("Stock dividends fetch failed:", e);
        }
      })();

      // Wait for all fetches to resolve (even if any of them fails, we catch inside)
      try {
        await Promise.all([fetchHistoryPromise, fetchQuotePromise, fetchDividendsPromise]);
        
        // Calculate price and metrics based on what is available
        const lastValidClose = quotes.length > 0 
          ? (quotes[quotes.length - 1]?.close ?? (meta.regularMarketPrice ?? selectedStock.currentPrice ?? 0))
          : (meta.regularMarketPrice ?? selectedStock.currentPrice ?? 0);

        let changePercent = meta.regularMarketChangePercent ?? 0;
        let openPrice = quotes.length > 0 ? (quotes[quotes.length - 1]?.open ?? meta.regularMarketOpen ?? null) : (meta.regularMarketOpen ?? null);

        if (quotes.length >= 2) {
          const prevClose = quotes[quotes.length - 2]?.close;
          if (prevClose && prevClose > 0) {
            changePercent = ((lastValidClose - prevClose) / prevClose) * 100;
          }
        }

        setStockData({
          regularMarketPrice: lastValidClose,
          currency: meta.currency || 'TWD',
          regularMarketChangePercent: changePercent,
          regularMarketOpen: openPrice,
          regularMarketDayHigh: quotes.length > 0 ? (quotes[quotes.length - 1]?.high ?? meta.regularMarketDayHigh ?? null) : (meta.regularMarketDayHigh ?? null),
          regularMarketDayLow: quotes.length > 0 ? (quotes[quotes.length - 1]?.low ?? meta.regularMarketDayLow ?? null) : (meta.regularMarketDayLow ?? null),
        });

        // Parse dividends
        if (finalDivRes && typeof finalDivRes === 'object') {
          const divArray = Object.values(finalDivRes)
            .filter((d: any) => d && typeof d === 'object' && d.date && d.amount !== undefined)
            .map((d: any) => {
              let parsedDate = typeof d.date === 'string' ? new Date(d.date).getTime() : (d.date > 1e11 ? d.date : d.date * 1000);
              return {
                date: parsedDate,
                amount: d.amount
              };
            })
            .sort((a, b) => b.date - a.date);
          setDividendData(divArray);
        }
      } catch (err) {
        console.error('Stock detail calculations failed:', err);
      } finally {
        setIsFetchingData(false);
      }
    };
    fetchData();
  }, [selectedStock]);


  const filteredStocks = stocks.filter(s => selectedSource === 'all' || s.source === selectedSource);
  const filteredFunds = funds.filter(f => (selectedSource === 'all' || f.source === selectedSource) && f.source === 'FundRich');
  
  const portfolioSummary = [...filteredStocks, ...filteredFunds.map(f => ({
    id: f.id,
    symbol: '基金',
    name: f.name,
    shares: f.units,
    averageCost: f.units > 0 ? f.cost / f.units : 0,
    currentPrice: f.units > 0 ? f.currentValue / f.units : 0,
    totalCost: f.cost,
    totalValue: f.currentValue,
    source: (f as any).source,
    expectedDividendPerShare: 0,
    dividendRatio54C: 0
  } as Stock))].reduce((acc, s) => {
    const isUsd = s.source === 'Firstrade';
    const cost = s.totalCost != null ? s.totalCost : s.shares * s.averageCost;
    const val = s.totalValue != null ? s.totalValue : s.shares * s.currentPrice;
    const profit = val - cost;
    
    const dividend = s.shares * (s.expectedDividendPerShare || 0);
    const div54C = dividend * ((s.dividendRatio54C || 0) / 100);
    
    acc.totalCost += isUsd ? cost * usdRate : cost;
    acc.totalVal += isUsd ? val * usdRate : val;
    acc.totalProfit += isUsd ? profit * usdRate : profit;
    
    // Only calculate TWD dividends or at least foreign dividends in TWD for display
    const divTWD = isUsd ? dividend * usdRate : dividend;
    acc.totalDividend += divTWD;
    if (!isUsd) {
       acc.totalDividend54C += div54C;
    }

    return acc;
  }, { totalCost: 0, totalVal: 0, totalProfit: 0, totalDividend: 0, totalDividend54C: 0 });

  const toggleStockSelection = (id: string) => {
    const next = new Set(selectedStocks);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedStocks(next);
  };

  const handleBatchDelete = async () => {
    try {
      const stockIds = Array.from(selectedStocks).filter(id => stocks.some(s => s.id === id));
      const fundIds = Array.from(selectedStocks).filter(id => funds.some(f => f.id === id));
      
      const batchDeleteStocks = stockIds.map(id => deleteDoc(doc(db, 'stocks', id)));
      const batchDeleteFunds = fundIds.map(id => deleteDoc(doc(db, 'funds', id)));
      
      await Promise.all([...batchDeleteStocks, ...batchDeleteFunds]);
      setSelectedStocks(new Set());
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'items');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 px-4 md:px-0">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">股票 / 基金投資</h2>
          <p className="text-sm text-slate-500">管理您的全球資產與 AI 結構分析</p>
        </div>
        <div className="flex bg-slate-100 p-1 rounded-xl w-full md:w-auto">
          <button 
            onClick={() => setSubTab('list')}
            className={`flex-1 md:flex-none px-6 py-2 rounded-lg text-sm font-bold transition-all ${subTab === 'list' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            資產清單
          </button>
          <button 
            onClick={() => setSubTab('reports')}
            className={`flex-1 md:flex-none px-6 py-2 rounded-lg text-sm font-bold transition-all ${subTab === 'reports' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            分析報告歷史
          </button>
          <button 
            onClick={() => setSubTab('mock-trading')}
            className={`flex-1 md:flex-none px-6 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-1 ${subTab === 'mock-trading' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            <TrendingUp size={16} />
            模擬股市交易
          </button>
        </div>
      </div>

      {subTab === 'list' ? (
        <>
          <div className="flex flex-wrap justify-between items-center gap-4">
            <div className="flex flex-wrap gap-2">
              <select value={selectedSource} onChange={e => setSelectedSource(e.target.value as any)} className="p-2 border rounded-lg text-sm">
                <option value="all">全部來源</option>
                <option value="Cathay">國泰證券</option>
                <option value="Firstrade">Firstrade</option>
                <option value="FundRich">鉅亨買基金</option>
              </select>
              <button onClick={handleBatchDelete} disabled={selectedStocks.size === 0} className="flex items-center gap-2 bg-rose-600 text-white px-4 py-2 rounded-lg hover:bg-rose-700 transition-colors disabled:opacity-50">
                <Trash2 size={20} /> 批次刪除 ({selectedStocks.size})
              </button>
              <button 
                onClick={handleRefreshPrices} 
                disabled={isRefreshingPrices || isRefreshingDividends || stocks.length === 0}
                className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                <RefreshCw size={20} className={isRefreshingPrices ? 'animate-spin' : ''} />
                <div className="flex flex-col items-start leading-tight">
                  <span>{isRefreshingPrices ? '更新中...' : '更新即時現價'}</span>
                  {(isRefreshingPrices && refreshStatus) && <span className="text-[10px] text-blue-100 opacity-80">{refreshStatus}</span>}
                </div>
              </button>
              <button 
                onClick={handleRefreshDividends} 
                disabled={isRefreshingPrices || isRefreshingDividends || stocks.length === 0}
                className="flex items-center gap-2 bg-indigo-500 text-white px-4 py-2 rounded-lg hover:bg-indigo-600 transition-colors disabled:opacity-50"
              >
                <Sparkles size={20} className={isRefreshingDividends ? 'animate-spin' : ''} />
                <div className="flex flex-col items-start leading-tight">
                  <span>{isRefreshingDividends ? '分析中...' : '抓取歷史股利'}</span>
                  {(isRefreshingDividends && refreshStatus) && <span className="text-[10px] text-indigo-100 opacity-80">{refreshStatus}</span>}
                </div>
              </button>
              <button 
                onClick={handleAnalyzePortfolio} 
                disabled={isAnalyzingPortfolio || (stocks.length === 0 && funds.length === 0)}
                className="flex items-center gap-2 bg-gradient-to-r from-indigo-600 to-violet-600 text-white px-4 py-2 rounded-lg hover:from-indigo-700 hover:to-violet-700 transition-all shadow-md shadow-indigo-100 disabled:opacity-50"
              >
                <PieChart size={20} className={isAnalyzingPortfolio ? 'animate-pulse' : ''} />
                <div className="flex flex-col items-start leading-tight text-left">
                   <span className="font-bold text-sm">分析投資結構</span>
                   <span className="text-[10px] opacity-80">AI 深度診斷報告</span>
                </div>
              </button>
              <button 
                onClick={() => setIsAIModalOpen(true)} 
                className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-lg hover:bg-emerald-700 transition-colors"
              >
                <Camera size={20} /> AI 掃描匯入
              </button>
            </div>
          </div>

      {/* Summary Table & Portfolio Total */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
        <div className="flex flex-col md:flex-row md:justify-between md:items-center mb-4 gap-4">
          <div>
             <h3 className="font-bold text-slate-800">投資組合損益表</h3>
             <p className="text-xs text-slate-500 mt-1">※ 點擊「更新即時現價」將自動從 Yahoo Finance 抓取「預估每股股利」。(54C 比例須手動設定)</p>
          </div>
          <div className="flex flex-col md:items-end gap-1 text-sm bg-slate-50 p-3 rounded-lg md:bg-transparent md:p-0">
             <div className="flex flex-col md:flex-row gap-2 md:gap-4">
              <div className="text-slate-500">總成本: <span className="font-bold text-slate-800">${(Math.floor(portfolioSummary.totalCost) || 0).toLocaleString()} TWD</span></div>
              <div className="text-slate-500">總市值: <span className="font-bold text-slate-800">${(Math.floor(portfolioSummary.totalVal) || 0).toLocaleString()} TWD</span></div>
              <div className={`font-bold ${portfolioSummary.totalProfit >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                總損益: ${(Math.floor(portfolioSummary.totalProfit) || 0).toLocaleString()} TWD
              </div>
            </div>
            {(portfolioSummary.totalDividend > 0) && (
              <div className="flex gap-4 mt-1 border-t border-slate-100 pt-1">
                <div className="text-slate-500">預估年度總股利: <span className="font-bold text-indigo-600">${Math.floor(portfolioSummary.totalDividend).toLocaleString()} TWD</span></div>
                <div className="text-slate-500">預估 54C 總額: <span className="font-bold text-indigo-600">${Math.floor(portfolioSummary.totalDividend54C).toLocaleString()} TWD</span></div>
              </div>
            )}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-slate-500 uppercase bg-slate-50">
              <tr>
                <th className="px-4 py-3 w-10">
                  <input 
                    type="checkbox" 
                    onChange={(e) => {
                      if (e.target.checked) {
                        const allIds = new Set([...stocks.map(s => s.id), ...funds.map(f => f.id)]);
                        setSelectedStocks(allIds);
                      } else {
                        setSelectedStocks(new Set());
                      }
                    }}
                    checked={selectedStocks.size > 0 && selectedStocks.size === (stocks.length + funds.length)}
                  />
                </th>
                <th className="px-4 py-3">股票/基金</th>
                <th className="px-4 py-3">來源</th>
                <th className="px-4 py-3">股數/單位</th>
                <th className="px-4 py-3">成本</th>
                <th className="px-4 py-3 text-indigo-500">目前淨值</th>
                <th className="px-4 py-3">市值</th>
                <th className="px-4 py-3">預估股利</th>
                <th className="px-4 py-3">發放頻率</th>
                <th className="px-4 py-3">損益</th>
              </tr>
            </thead>
            <tbody>
              {filteredStocks.sort((a,b) => (a.source || '').localeCompare(b.source || '')).map(stock => {
                const isUsd = stock.source === 'Firstrade';
                const cost = stock.totalCost != null ? stock.totalCost : stock.shares * stock.averageCost;
                const val = stock.totalValue != null ? stock.totalValue : stock.shares * stock.currentPrice;
                const profit = val - cost;
                return (
                  <tr key={stock.id} className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer">
                    <td className="px-4 py-3">
                      <input 
                        type="checkbox" 
                        checked={selectedStocks.has(stock.id)}
                        onChange={(e) => {
                          e.stopPropagation();
                          toggleStockSelection(stock.id);
                        }}
                      />
                    </td>
                    <td className="px-4 py-3 font-medium text-indigo-600 hover:underline" onClick={() => setSelectedStock(stock)}>{stock.symbol} ({stock.name})</td>
                    <td className="px-4 py-3">{stock.source}</td>
                    <td className="px-4 py-3">{(stock.shares || 0).toLocaleString()}</td>
                    <td className="px-4 py-3">${Math.floor(cost).toLocaleString()} {isUsd ? 'USD' : 'TWD'}</td>
                    <td className="px-4 py-3 text-indigo-600 font-bold">${stock.currentPrice}</td>
                    <td className="px-4 py-3">${Math.floor(val).toLocaleString()} {isUsd ? 'USD' : 'TWD'}</td>
                    <td className="px-4 py-3 font-medium text-indigo-500">
                      {(stock.expectedDividendPerShare && stock.expectedDividendPerShare > 0) ? (
                        <div className="flex flex-col">
                          <span>${Math.floor(stock.shares * stock.expectedDividendPerShare).toLocaleString()} {isUsd ? 'USD' : 'TWD'}</span>
                          <span className="text-[10px] text-slate-400 font-normal">(${stock.expectedDividendPerShare.toFixed(2)} / 股)</span>
                        </div>
                      ) : '-'}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {stock.dividendFrequency || '-'}
                    </td>
                    <td className={`px-4 py-3 font-bold ${profit >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                      ${Math.floor(profit).toLocaleString()} {isUsd ? 'USD' : 'TWD'}
                      {isUsd && <span className="text-xs text-slate-400 ml-1">(${Math.floor(profit * usdRate).toLocaleString()} TWD)</span>}
                    </td>
                  </tr>
                );
              })}
              {filteredFunds.map(fund => {
                const isUsd = false;
                const cost = fund.cost;
                const val = fund.currentValue;
                const profit = val - cost;
                return (
                  <tr key={fund.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <input 
                        type="checkbox" 
                        checked={selectedStocks.has(fund.id)}
                        onChange={(e) => {
                          e.stopPropagation();
                          toggleStockSelection(fund.id);
                        }}
                      />
                    </td>
                    <td className="px-4 py-3 font-medium text-indigo-600">基金 ({fund.name})</td>
                    <td className="px-4 py-3">{fund.source}</td>
                    <td className="px-4 py-3">{fund.units.toLocaleString()}</td>
                    <td className="px-4 py-3">${Math.floor(cost).toLocaleString()} TWD</td>
                    <td className="px-4 py-3 text-indigo-600 font-bold">${fund.units > 0 ? (fund.currentValue / fund.units).toFixed(4) : 0}</td>
                    <td className="px-4 py-3">${Math.floor(val).toLocaleString()} TWD</td>
                    <td className="px-4 py-3">-</td>
                    <td className="px-4 py-3">-</td>
                    <td className={`px-4 py-3 font-bold ${profit >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                      ${Math.floor(profit).toLocaleString()} TWD
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Stock Detail Modal */}
      <AnimatePresence>
        {selectedStock && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
            >
              <div className="flex justify-between items-center p-6 border-b border-slate-100 shrink-0">
                <h3 className="text-2xl font-bold text-slate-800 truncate pr-4">{selectedStock.symbol} - {selectedStock.name}</h3>
                <button onClick={() => setSelectedStock(null)} className="p-2 -mr-2 bg-slate-50 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors shrink-0"><X size={20}/></button>
              </div>
              <div className="p-6 overflow-y-auto flex-1 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-slate-50 p-4 rounded-lg">
                    <div className="text-sm text-slate-500">目前價格</div>
                    <div className="font-bold text-xl">
                      {stockData ? (
                        `${stockData.regularMarketPrice ?? 'N/A'} ${stockData.currency ?? ''}`
                      ) : isFetchingData ? (
                        <span className="text-slate-300 animate-pulse">載入中...</span>
                      ) : (selectedStock.currentPrice || 'N/A')}
                    </div>
                  </div>
                  <div className="bg-slate-50 p-4 rounded-lg">
                    <div className="text-sm text-slate-500">漲跌幅</div>
                    <div className={`font-bold text-xl ${stockData ? ((stockData.regularMarketChangePercent ?? 0) >= 0 ? 'text-emerald-600' : 'text-rose-500') : 'text-slate-400'}`}>
                      {stockData ? (
                        `${(stockData.regularMarketChangePercent ?? 0).toFixed(2)}%`
                      ) : isFetchingData ? (
                        <span className="text-slate-300 animate-pulse">載入中...</span>
                      ) : '--'}
                    </div>
                  </div>
                </div>
                <div className="h-[300px] w-full mt-4">
                  {historyData && historyData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={historyData}>
                        <defs>
                          <linearGradient id="colorClose" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#4f46e5" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis 
                          dataKey="date" 
                          tickFormatter={(date) => {
                            const d = new Date(date);
                            return `${d.getMonth() + 1}/${d.getDate()}`;
                          }} 
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 10, fill: '#64748b' }}
                        />
                        <YAxis 
                          domain={['auto', 'auto']} 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fontSize: 10, fill: '#64748b' }}
                          orientation="right"
                        />
                        <Tooltip 
                          labelFormatter={(date) => new Date(date).toLocaleDateString()}
                          contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                        />
                        <Area 
                          type="monotone" 
                          dataKey="close" 
                          stroke="#4f46e5" 
                          strokeWidth={3}
                          fillOpacity={1} 
                          fill="url(#colorClose)" 
                          name="收盤價" 
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : isFetchingData ? (
                    <div className="h-full w-full flex items-center justify-center bg-slate-50 rounded-lg text-slate-400 animate-pulse">趨勢圖載入中...</div>
                  ) : (
                    <div className="h-full w-full flex items-center justify-center bg-slate-50 rounded-lg text-slate-400">暫無趨勢圖資料</div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-slate-50 p-4 rounded-lg">
                    <div className="text-sm text-slate-500">開盤價</div>
                    <div className="font-bold">{stockData?.regularMarketOpen ?? 'N/A'}</div>
                  </div>
                  <div className="bg-slate-50 p-4 rounded-lg">
                    <div className="text-sm text-slate-500">最高價</div>
                    <div className="font-bold">{stockData?.regularMarketDayHigh ?? 'N/A'}</div>
                  </div>
                </div>

                {dividendData.length > 0 && (
                  <div className="border-t border-slate-100 pt-6 mt-6">
                    <h4 className="font-bold text-slate-800 mb-4">歷史配息紀錄 (過去五年)</h4>
                    <div className="max-h-48 overflow-y-auto w-full border border-slate-100 rounded-lg">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 sticky top-0">
                          <tr>
                            <th className="px-3 py-2 text-slate-500 font-medium">除息日</th>
                            <th className="px-3 py-2 text-slate-500 font-medium text-right">配息金額</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {Array.isArray(dividendData) && dividendData.map((d: any, idx: number) => {
                            const dDate = d?.date ? new Date(d.date) : null;
                            const dateStr = dDate && !isNaN(dDate.getTime()) ? dDate.toLocaleDateString() : 'N/A';
                            const amountNum = Number(d?.amount);
                            const amountStr = !isNaN(amountNum) ? amountNum.toFixed(4).replace(/\.?0+$/, '') : 'N/A';
                            return (
                              <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                                <td className="px-3 py-2">{dateStr}</td>
                                <td className="px-3 py-2 text-right font-medium text-emerald-600">${amountStr}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div className="border-t border-slate-100 pt-6 mt-6">
                  <h4 className="font-bold text-slate-800 mb-4">庫存資訊與設定</h4>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div className="space-y-1">
                      <label className="text-slate-500">預估每股股利 (TWD/USD)</label>
                      <input 
                        type="number" 
                        value={selectedStock.expectedDividendPerShare ?? ''} 
                        onChange={async (e) => {
                          const val = Number(e.target.value);
                          const updated = { ...selectedStock, expectedDividendPerShare: val };
                          setSelectedStock(updated);
                          await updateDoc(doc(db, 'stocks', selectedStock.id), { expectedDividendPerShare: val });
                        }}
                        className="w-full p-2 border rounded-md"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-slate-500">54C 占比 (%)</label>
                      <input 
                        type="number" 
                        value={selectedStock.dividendRatio54C ?? ''} 
                        onChange={async (e) => {
                          const val = Number(e.target.value);
                          const updated = { ...selectedStock, dividendRatio54C: val };
                          setSelectedStock(updated);
                          await updateDoc(doc(db, 'stocks', selectedStock.id), { dividendRatio54C: val });
                        }}
                        className="w-full p-2 border rounded-md"
                      />
                    </div>
                  </div>
                  <div className="mt-4 flex justify-between items-center bg-indigo-50 p-3 rounded-lg">
                    <div>
                      <div className="text-xs text-indigo-600">預估年度總股利</div>
                      <div className="font-bold text-indigo-700">${Math.floor(selectedStock.shares * (selectedStock.expectedDividendPerShare || 0)).toLocaleString()}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-indigo-600">發放頻率</div>
                      <div className="font-bold text-indigo-700">{selectedStock.dividendFrequency || '不定期'}</div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* AI Recognition Modal */}
      <AnimatePresence>
        {isAIModalOpen && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col"
            >
              <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-emerald-50">
                <h3 className="text-xl font-bold text-emerald-800 flex items-center gap-2">
                  <Camera className="text-emerald-600" /> AI 股票庫存掃描
                </h3>
                <button onClick={() => setIsAIModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                  <X size={24} />
                </button>
              </div>

              <div className="p-6 overflow-y-auto flex-1 space-y-6" onPaste={(e) => {
                const item = e.clipboardData.items[0];
                if (item?.type.startsWith('image')) {
                  const file = item.getAsFile();
                  if (file) {
                    const reader = new FileReader();
                    reader.onloadend = () => setAiFileData({ url: reader.result as string, type: file.type, name: file.name || 'pasted-image.png' });
                    reader.readAsDataURL(file);
                  }
                }
              }}>
                {!aiFileData ? (
                  <div className="border-2 border-dashed border-slate-200 rounded-xl p-12 text-center">
                    <input 
                      type="file" 
                      accept="image/*,application/pdf" 
                      className="hidden" 
                      id="stock-ai-upload" 
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onloadend = () => setAiFileData({ url: reader.result as string, type: file.type, name: file.name });
                          reader.readAsDataURL(file);
                        }
                      }}
                    />
                    <label htmlFor="stock-ai-upload" className="cursor-pointer flex flex-col items-center gap-4">
                      <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center">
                        <Plus size={32} />
                      </div>
                      <div>
                        <p className="font-bold text-slate-700">上傳或貼上庫存截圖</p>
                        <p className="text-sm text-slate-500">支援國泰證券、Firstrade 等券商截圖</p>
                      </div>
                    </label>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="relative rounded-xl overflow-hidden border border-slate-200 flex items-center justify-center bg-slate-50 min-h-[200px]">
                      {aiFileData.type === 'application/pdf' ? (
                        <div className="flex flex-col items-center gap-3 p-8">
                          <FileText size={64} className="text-rose-500" />
                          <p className="text-sm font-bold text-slate-600">{aiFileData.name}</p>
                        </div>
                      ) : (
                        <img src={aiFileData.url} alt="Preview" className="w-full h-auto max-h-64 object-contain" />
                      )}
                      <button 
                        onClick={() => { setAiFileData(null); setAiResult(null); }}
                        className="absolute top-2 right-2 bg-white/80 backdrop-blur p-1 rounded-full text-rose-500 shadow-sm"
                      >
                        <X size={20} />
                      </button>
                    </div>

                    {!aiResult && (
                      <button 
                        onClick={handleAIStockRecognition}
                        disabled={isAIProcessing}
                        className="w-full bg-emerald-600 text-white py-3 rounded-xl font-bold hover:bg-emerald-700 disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        {isAIProcessing ? (
                          <>
                            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            AI 辨識中...
                          </>
                        ) : (
                          <>開始辨識</>
                        )}
                      </button>
                    )}

                    {aiResult && (
                      <div className="space-y-4">
                        <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-100">
                          <h4 className="font-bold text-emerald-800 mb-2">辨識結果</h4>
                          <div className="space-y-2 max-h-60 overflow-y-auto">
                            {aiResult.map((item, idx) => (
                              <div key={idx} className="bg-white p-3 rounded-lg border border-emerald-100 text-sm flex justify-between items-center">
                                <div>
                                  <span className="font-bold text-slate-800">{item.symbol}</span>
                                  <span className="text-slate-500 ml-2">{item.name}</span>
                                </div>
                                <div className="text-right flex flex-col items-end">
                                  <div className="font-medium text-slate-700">{(item.shares || 0).toLocaleString()} <span className="text-xs font-normal">單位</span></div>
                                  <div className="text-xs text-slate-400 font-mono">
                                    {(item.totalCost || item.totalValue) ? (
                                      <span>總成本: ${Math.round(item.totalCost != null ? item.totalCost : (item.averageCost || 0) * (item.shares || 0) * (item.exchangeRate || 1)).toLocaleString()} TWD</span>
                                    ) : (
                                      <span>均價: ${item.averageCost || 0}</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                        <button 
                          onClick={() => handleImportAIResult('Cathay')}
                          className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 flex items-center justify-center gap-2"
                        >
                          <Save size={20} /> 匯入為國泰證券資料
                        </button>
                        <button 
                          onClick={() => handleImportAIResult('Firstrade')}
                          className="w-full bg-emerald-600 text-white py-3 rounded-xl font-bold hover:bg-emerald-700 flex items-center justify-center gap-2"
                        >
                          <Save size={20} /> 匯入為 Firstrade 資料
                        </button>
                        <button 
                          onClick={() => handleImportAIResult('FundRich')}
                          className="w-full bg-amber-600 text-white py-3 rounded-xl font-bold hover:bg-amber-700 flex items-center justify-center gap-2"
                        >
                          <Save size={20} /> 匯入為鉅亨買基金資料
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredStocks.map(stock => {
          const totalCost = stock.totalCost != null ? stock.totalCost : stock.shares * stock.averageCost;
          const currentVal = stock.totalValue != null ? stock.totalValue : stock.shares * stock.currentPrice;
          const profit = currentVal - totalCost;
          const roi = totalCost !== 0 ? (profit / totalCost) * 100 : 0;
          return (
            <div key={stock.id} className={`bg-white p-6 rounded-xl shadow-sm border ${selectedStocks.has(stock.id) ? 'border-indigo-500 ring-1 ring-indigo-500' : 'border-slate-200'} relative group`}>
              <input type="checkbox" checked={selectedStocks.has(stock.id)} onChange={() => toggleStockSelection(stock.id)} className="absolute top-4 left-4" />
              <button onClick={() => handleDelete(stock.id, `${stock.symbol} ${stock.name}`)} className="absolute top-4 right-4 text-slate-300 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity">
                <Trash2 size={18} />
              </button>
              <div className="flex justify-between items-start mb-4 ml-6">
                <div>
                  <h3 className="text-xl font-bold text-slate-800">{stock.symbol}</h3>
                  <p className="text-sm text-slate-500">{stock.name} ({stock.source})</p>
                </div>
                <div className={`text-right ${profit >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                  <p className="text-lg font-bold">{Math.floor(roi)}%</p>
                  <p className="text-xs font-medium">{profit >= 0 ? '+' : ''}{Math.floor(profit).toLocaleString()}</p>
                </div>
              </div>
              <div className="space-y-2 pt-4 border-t border-slate-100">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">持有股數</span>
                  <span className="text-slate-800 font-medium">{Math.floor(stock.shares).toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">平均成本</span>
                  <span className="text-slate-800 font-medium">${Math.floor(stock.averageCost)} {stock.source === 'Firstrade' ? 'USD' : 'TWD'}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-indigo-500 font-medium select-all">目前淨值</span>
                  <span className="text-indigo-600 font-bold">${stock.currentPrice}</span>
                </div>
                <div className="flex justify-between text-sm border-t border-slate-50 pt-1 mt-1">
                  <span className="text-slate-500">目前市值</span>
                  <span className="text-slate-800 font-bold">${Math.floor(currentVal).toLocaleString()} {stock.source === 'Firstrade' ? 'USD' : 'TWD'}</span>
                </div>
                {(stock.expectedDividendPerShare || 0) > 0 && (
                  <div className="flex justify-between text-sm mt-2 pt-2 border-t border-slate-50 border-dashed">
                    <span className="text-slate-500 text-xs mt-1">預估股利/54C</span>
                    <div className="text-right">
                      <div className="text-indigo-600 font-bold">${Math.floor(stock.shares * (stock.expectedDividendPerShare || 0)).toLocaleString()}</div>
                      <div className="text-indigo-400 text-xs text-opacity-80">${Math.floor(stock.shares * (stock.expectedDividendPerShare || 0) * ((stock.dividendRatio54C || 0) / 100)).toLocaleString()}</div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <InvestmentAnalysisModal 
        isOpen={isAnalysisModalOpen} 
        onClose={() => setIsAnalysisModalOpen(false)} 
        data={portfolioAnalysisData} 
      />
        </>
      ) : subTab === 'reports' ? (
        <PortfolioAnalysisView user={user} setDeleteTarget={setDeleteTarget} />
      ) : (
        <MockTradingPage user={user} />
      )}
    </div>
  );
};

const PortfolioAnalysisView = ({ user, setDeleteTarget }: { user: User, setDeleteTarget: (target: any) => void }) => {
  const [reports, setReports] = useState<any[]>([]);
  const [selectedReport, setSelectedReport] = useState<any>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    const targetUids = getAppTargetUids(user);
    const q = query(collection(db, 'portfolioAnalyses'));
    const unsub = onSnapshot(q, (snap) => {
      let recs: any[] = [];
      snap.forEach(d => {
        const data = d.data();
        if (user?.email === 'guest@example.com' || !data.uid || targetUids.includes(data.uid)) {
          recs.push({ ...data, id: d.id });
        }
      });
      recs.sort((a,b) => b.createdAt.localeCompare(a.createdAt));
      setReports(recs);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'portfolioAnalyses');
    });
    return () => unsub();
  }, [user.uid]);

  return (
    <div className="space-y-6">
      {reports.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl shadow-sm border border-slate-200 text-center space-y-4">
          <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto text-slate-300">
            <BarChart3 size={32} />
          </div>
          <div>
            <h3 className="text-lg font-medium text-slate-700">尚未有分析報告</h3>
            <p className="text-slate-500 max-w-sm mx-auto">請在「資產清單」頁面點擊「分析投資結構」按鈕產出您的第一份深度診斷報告。</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 px-4 md:px-0">
          {reports.map((report) => (
            <motion.div 
              key={report.id}
              whileHover={{ y: -4 }}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 hover:shadow-md transition-all cursor-pointer group"
              onClick={() => {
                setSelectedReport(report.data);
                setIsModalOpen(true);
              }}
            >
              <div className="flex justify-between items-start mb-4">
                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                  <BarChart3 size={20} />
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{new Date(report.createdAt).toLocaleDateString()}</p>
                  <p className="text-[10px] font-mono text-slate-300">{new Date(report.createdAt).toLocaleTimeString()}</p>
                </div>
              </div>
              <h4 className="font-bold text-slate-800 text-lg mb-2">資產架構分析報告</h4>
              <div className="space-y-2 mb-4">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">主要國家</span>
                  <span className="font-bold text-slate-700">{report.data.countryWeight?.[0]?.name || 'N/A'}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">風險集中度</span>
                  <span className={`font-bold ${report.data.riskConcentration?.top5Percentage > 60 ? 'text-rose-500' : 'text-emerald-500'}`}>
                    {report.data.riskConcentration?.top5Percentage}%
                  </span>
                </div>
              </div>
              <div className="pt-4 border-t border-slate-50 flex justify-between items-center">
                <span className="text-xs font-bold text-indigo-600">檢視詳情</span>
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteTarget({ type: 'portfolioAnalyses', id: report.id, name: `報告 ${new Date(report.createdAt).toLocaleString()}` });
                  }}
                  className="p-1.5 text-slate-300 hover:text-rose-500 transition-colors"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <InvestmentAnalysisModal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        data={selectedReport} 
      />
    </div>
  );
};

const DashboardPage = ({ user, summary }: { user: User, summary: any }) => {
  const [data, setData] = useState({
    banks: [] as BankAccount[],
    stocks: [] as Stock[],
    funds: [] as Fund[],
    cards: [] as CreditCard[]
  });
  const [usdRate] = useState(32.5); // Default rate if not fetched
  const [isTransferring, setIsTransferring] = useState(false);

  useEffect(() => {
    const targetUids = getAppTargetUids(user);
    
    const unsubBanks = onSnapshot(query(collection(db, 'bankAccounts')), s => 
      setData(prev => ({ 
        ...prev, 
        banks: s.docs
          .map(d => ({ ...d.data(), id: d.id } as BankAccount))
          .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid))
      }))
    );
    const unsubStocks = onSnapshot(query(collection(db, 'stocks')), s => 
      setData(prev => ({ 
        ...prev, 
        stocks: s.docs
          .map(d => ({ ...d.data(), id: d.id } as Stock))
          .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid))
      }))
    );
    const unsubFunds = onSnapshot(query(collection(db, 'funds')), s => 
      setData(prev => ({ 
        ...prev, 
        funds: s.docs
          .map(d => ({ ...d.data(), id: d.id } as Fund))
          .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid))
      }))
    );
    const unsubCards = onSnapshot(query(collection(db, 'creditCards')), s => 
      setData(prev => ({ 
        ...prev, 
        cards: s.docs
          .map(d => ({ ...d.data(), id: d.id } as CreditCard))
          .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid))
      }))
    );
    return () => { unsubBanks(); unsubStocks(); unsubFunds(); unsubCards(); };
  }, [user.uid]);

  // Use values directly from the pre-calculated global summary for consistency
  const bankTotal = summary.banks;
  const stockTotal = summary.stocks;
  const fundTotal = summary.funds;
  const cardDebt = summary.debt;
  const totalLoan = summary.loans;
  
  const totalAssets = bankTotal + stockTotal + fundTotal - cardDebt - totalLoan;

  const chartData = [
    { name: '銀行存款', value: Math.max(0, bankTotal), color: '#64748b' }, // slate-500
    { name: '股票投資', value: Math.max(0, stockTotal), color: '#3b82f6' }, // blue-500
    { name: '基金投資', value: Math.max(0, fundTotal), color: '#10b981' }, // emerald-500
    { name: '負債總計', value: Math.max(0, cardDebt + totalLoan), color: '#f43f5e' }, // rose-500
  ].filter(d => d.value > 0);

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-black text-slate-800">總資產概況</h2>
          <p className="text-sm text-slate-500 font-medium mt-1">所有財務帳戶的匯總資訊</p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 lg:gap-6">
        <div className="col-span-2 lg:col-span-1 bg-gradient-to-br from-slate-800 to-slate-900 p-6 rounded-3xl shadow-lg border border-slate-700 text-white flex flex-col justify-center min-w-0">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 truncate">淨資產總額</p>
          <p className="text-2xl xl:text-3xl font-black truncate" title={`$${Math.round(totalAssets).toLocaleString()}`}>${Math.round(totalAssets).toLocaleString()}</p>
          <div className="mt-4 flex items-center gap-2 text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded w-fit whitespace-nowrap">
            <TrendingUp size={14} />
            <span>資產健康</span>
          </div>
        </div>
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex flex-col justify-center relative overflow-hidden group hover:border-slate-300 transition-colors min-w-0">
          <div className="absolute -right-4 -top-4 w-16 h-16 bg-slate-50 rounded-full group-hover:scale-150 transition-transform duration-500 ease-out" />
          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 relative z-10 truncate">銀行存款</p>
          <p className="text-xl xl:text-2xl font-black text-slate-700 relative z-10 truncate" title={`$${Math.round(bankTotal).toLocaleString()}`}>${Math.round(bankTotal).toLocaleString()}</p>
        </div>
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex flex-col justify-center relative overflow-hidden group hover:border-blue-200 transition-colors min-w-0">
          <div className="absolute -right-4 -top-4 w-16 h-16 bg-blue-50 rounded-full group-hover:scale-150 transition-transform duration-500 ease-out" />
          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 relative z-10 truncate">投資總值 (股/基)</p>
          <p className="text-xl xl:text-2xl font-black text-blue-600 relative z-10 truncate" title={`$${Math.round(stockTotal + fundTotal).toLocaleString()}`}>${Math.round(stockTotal + fundTotal).toLocaleString()}</p>
        </div>
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex flex-col justify-center relative overflow-hidden group hover:border-rose-200 transition-colors min-w-0">
          <div className="absolute -right-4 -top-4 w-16 h-16 bg-rose-50 rounded-full group-hover:scale-150 transition-transform duration-500 ease-out" />
          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 relative z-10 truncate">負債總額 (卡/貸)</p>
          <p className="text-xl xl:text-2xl font-black text-rose-500 relative z-10 truncate" title={`$${Math.round(cardDebt + totalLoan).toLocaleString()}`}>${Math.round(cardDebt + totalLoan).toLocaleString()}</p>
        </div>
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex flex-col justify-center relative overflow-hidden group hover:border-amber-200 transition-colors min-w-0">
          <div className="absolute -right-4 -top-4 w-16 h-16 bg-amber-50 rounded-full group-hover:scale-150 transition-transform duration-500 ease-out" />
          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 relative z-10 truncate">預估年度領息</p>
          <p className="text-xl xl:text-2xl font-black text-amber-500 relative z-10 truncate" title={`$${Math.round(data.banks.reduce((sum, acc) => (acc.interestRate && acc.balance > 0 && acc.type !== 'loan') ? sum + (acc.balance * (acc.interestRate / 100)) : sum, 0)).toLocaleString()}`}>${Math.round(data.banks.reduce((sum, acc) => (acc.interestRate && acc.balance > 0 && acc.type !== 'loan') ? sum + (acc.balance * (acc.interestRate / 100)) : sum, 0)).toLocaleString()}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100 lg:col-span-1 flex flex-col">
          <div className="flex justify-between items-center mb-6">
            <h3 className="font-black text-slate-800 flex items-center gap-2">
              <PieChart className="text-indigo-600" size={20} /> 資產佔比
            </h3>
          </div>
          <div className="h-[280px] w-full relative flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <RechartsPieChart>
                <Pie 
                  data={chartData} 
                  dataKey="value" 
                  innerRadius={70} 
                  outerRadius={100} 
                  paddingAngle={8}
                  stroke="none"
                  cornerRadius={8}
                >
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)', padding: '12px 16px' }}
                  itemStyle={{ fontWeight: 'bold', color: '#1e293b' }}
                  formatter={(value: number) => [`$${Math.round(value).toLocaleString()}`, '金額']}
                />
              </RechartsPieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-[10px] font-bold text-slate-400">總計</span>
              <span className="text-xl font-black text-slate-800">
                ${Math.round(totalAssets / 1000) > 0 ? `${Math.round(totalAssets / 1000)}k` : totalAssets}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-slate-900 p-8 rounded-3xl shadow-xl lg:col-span-2 relative overflow-hidden flex flex-col">
          <div className="absolute top-0 right-0 -mr-20 -mt-20 w-64 h-64 rounded-full bg-slate-800 opacity-50 blur-3xl pointer-events-none" />
          
          <div className="relative z-10 flex justify-between items-center mb-8">
            <h3 className="font-black text-white flex items-center gap-2">
              <BarChart3 className="text-indigo-400" size={20} /> 各分類規模比較
            </h3>
          </div>
          
          <div className="relative z-10 flex-1 h-[280px] min-h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ top: 0, right: 30, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#334155" />
                <XAxis type="number" stroke="#475569" tickFormatter={(v) => `$${v.toLocaleString()}`} />
                <YAxis dataKey="name" type="category" stroke="#cbd5e1" width={90} tick={{ fill: '#cbd5e1', fontSize: 12, fontWeight: 'bold' }} tickLine={false} axisLine={false} />
                <Tooltip 
                  cursor={{ fill: '#1e293b' }}
                  contentStyle={{ backgroundColor: '#0f172a', borderRadius: '12px', border: '1px solid #334155', color: '#f8fafc' }}
                  itemStyle={{ color: '#e2e8f0', fontWeight: 'bold' }}
                  formatter={(value: number) => [`$${Math.round(value).toLocaleString()}`, '金額']}
                />
                <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={24}>
                  {chartData.map((entry, index) => (
                    <RechartsCell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      
      <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100 mb-8">
        <h3 className="font-black text-slate-800 mb-6 flex items-center gap-2">
          <TrendingUp className="text-indigo-600" size={20} /> 資產明細
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {chartData.map((item, i) => {
            const totalGross = bankTotal + stockTotal + fundTotal;
            const pct = totalGross > 0 ? Math.round((item.value / totalGross) * 100) : 0;
            return (
              <div key={i} className="flex items-center gap-4 bg-slate-50/50 p-4 rounded-2xl border border-slate-100">
                <div className="w-1 h-12 rounded-full" style={{ backgroundColor: item.color }} />
                <div className="flex-1">
                  <p className="text-xs font-bold text-slate-400 mb-1">{item.name}</p>
                  <p className="text-lg font-black text-slate-700">${Math.round(item.value).toLocaleString()}</p>
                </div>
                {item.name !== '負債總計' && (
                  <div className="text-right">
                    <span className="text-[10px] font-black bg-white px-2 py-1 rounded text-slate-500 shadow-sm border border-slate-100">{pct}%</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

const PRESET_TAX_STANDARDS: TaxStandard[] = [
  {
    id: 'preset-110', year: 110, uid: 'system',
    exemptionBase: 88000, exemptionSenior: 132000, standardDeductionSingle: 120000, standardDeductionMarried: 240000,
    salaryDeductionUnit: 200000, savingsDeductionLimit: 270000, disabilityDeductionUnit: 200000, educationDeductionUnit: 25000,
    preschoolDeductionUnit: 120000, longTermCareDeductionUnit: 120000, basicLivingExpenseUnit: 192000,
    taxBrackets: [
      { limit: 540000, rate: 0.05, adjustment: 0 },
      { limit: 1210000, rate: 0.12, adjustment: 37800 },
      { limit: 2420000, rate: 0.20, adjustment: 134600 },
      { limit: 4530000, rate: 0.30, adjustment: 376600 },
      { limit: Infinity, rate: 0.40, adjustment: 829600 },
    ]
  },
  {
    id: 'preset-111', year: 111, uid: 'system',
    exemptionBase: 92000, exemptionSenior: 138000, standardDeductionSingle: 124000, standardDeductionMarried: 248000,
    salaryDeductionUnit: 207000, savingsDeductionLimit: 270000, disabilityDeductionUnit: 207000, educationDeductionUnit: 25000,
    preschoolDeductionUnit: 120000, longTermCareDeductionUnit: 120000, basicLivingExpenseUnit: 196000,
    taxBrackets: [
      { limit: 560000, rate: 0.05, adjustment: 0 },
      { limit: 1260000, rate: 0.12, adjustment: 39200 },
      { limit: 2520000, rate: 0.20, adjustment: 140000 },
      { limit: 4720000, rate: 0.30, adjustment: 392000 },
      { limit: Infinity, rate: 0.40, adjustment: 864000 },
    ]
  },
  {
    id: 'preset-112', year: 112, uid: 'system',
    exemptionBase: 92000, exemptionSenior: 138000, standardDeductionSingle: 124000, standardDeductionMarried: 248000,
    salaryDeductionUnit: 207000, savingsDeductionLimit: 270000, disabilityDeductionUnit: 207000, educationDeductionUnit: 25000,
    preschoolDeductionUnit: 120000, longTermCareDeductionUnit: 120000, basicLivingExpenseUnit: 202000,
    taxBrackets: [
      { limit: 560000, rate: 0.05, adjustment: 0 },
      { limit: 1260000, rate: 0.12, adjustment: 39200 },
      { limit: 2520000, rate: 0.20, adjustment: 140000 },
      { limit: 4720000, rate: 0.30, adjustment: 392000 },
      { limit: Infinity, rate: 0.40, adjustment: 864000 },
    ]
  },
  {
    id: 'preset-113', year: 113, uid: 'system',
    exemptionBase: 97000, exemptionSenior: 145500, standardDeductionSingle: 131000, standardDeductionMarried: 262000,
    salaryDeductionUnit: 218000, savingsDeductionLimit: 270000, disabilityDeductionUnit: 218000, educationDeductionUnit: 25000,
    preschoolDeductionUnit: 120000, longTermCareDeductionUnit: 120000, basicLivingExpenseUnit: 209000,
    taxBrackets: [
      { limit: 590000, rate: 0.05, adjustment: 0 },
      { limit: 1330000, rate: 0.12, adjustment: 41300 },
      { limit: 2660000, rate: 0.20, adjustment: 147700 },
      { limit: 4980000, rate: 0.30, adjustment: 413700 },
      { limit: Infinity, rate: 0.40, adjustment: 911700 },
    ]
  },
  {
    id: 'preset-114', year: 114, uid: 'system',
    exemptionBase: 97000, exemptionSenior: 145500, standardDeductionSingle: 131000, standardDeductionMarried: 262000,
    salaryDeductionUnit: 218000, savingsDeductionLimit: 270000, disabilityDeductionUnit: 218000, educationDeductionUnit: 25000,
    preschoolDeductionUnit: 120000, longTermCareDeductionUnit: 120000, basicLivingExpenseUnit: 209000,
    taxBrackets: [
      { limit: 590000, rate: 0.05, adjustment: 0 },
      { limit: 1330000, rate: 0.12, adjustment: 41300 },
      { limit: 2660000, rate: 0.20, adjustment: 147700 },
      { limit: 4980000, rate: 0.30, adjustment: 413700 },
      { limit: Infinity, rate: 0.40, adjustment: 911700 },
    ]
  },
  {
    id: 'preset-115', year: 115, uid: 'system',
    exemptionBase: 97000, exemptionSenior: 145500, standardDeductionSingle: 131000, standardDeductionMarried: 262000,
    salaryDeductionUnit: 218000, savingsDeductionLimit: 270000, disabilityDeductionUnit: 218000, educationDeductionUnit: 25000,
    preschoolDeductionUnit: 120000, longTermCareDeductionUnit: 120000, basicLivingExpenseUnit: 209000,
    taxBrackets: [
      { limit: 590000, rate: 0.05, adjustment: 0 },
      { limit: 1330000, rate: 0.12, adjustment: 41300 },
      { limit: 2660000, rate: 0.20, adjustment: 147700 },
      { limit: 4980000, rate: 0.30, adjustment: 413700 },
      { limit: Infinity, rate: 0.40, adjustment: 911700 },
    ]
  }
];

const DEFAULT_TAX_STANDARDS: Partial<TaxStandard> = PRESET_TAX_STANDARDS[3]; // Default to 113

const INITIAL_TAX_RECORD: Partial<TaxRecord> = {
  year: new Date().getFullYear() - 1912,
  parameterYear: new Date().getFullYear() - 1912,
  salaryUser: 0,
  salarySpouse: 0,
  profitIncome: 0,
  interestIncome: 0,
  otherIncome: 0,
  exemptionsCount: 1,
  exemptionsSeniorCount: 0,
  isMarried: false,
  propertyLossDeduction: 0,
  savingsDeduction: 0,
  disabilityCount: 0,
  educationCount: 0,
  preschoolCount: 0,
  longTermCareCount: 0,
  startupInvestmentDeduction: 0,
  investmentCredits: 0,
  homePurchaseCredits: 0,
  withholding: 0,
  dividendCredits: 0,
  mainlandTaxCredits: 0,
  itemizedDeduction: 0, // 列舉扣除額
};

// --- Tax Calculation Display Component ---
const CalculationBreakdown = ({ 
  tax, 
  result, 
  std, 
  optimalDividend,
  onApplyDividend 
}: { 
  tax: Partial<TaxRecord>, 
  result: any, 
  std: TaxStandard,
  optimalDividend?: { bestDiv: number, minTax: number, saving: number },
  onApplyDividend?: (val: number) => void
}) => {
  return (
    <div className="space-y-8 bg-slate-50/50 p-6 rounded-3xl border border-slate-100 overflow-x-auto">
      <h3 className="text-xl font-black text-slate-800 flex items-center gap-3">
        <Calculator size={24} className="text-indigo-600" />
          {tax.year} 年度稅額計算詳解
      </h3>

      {/* 1. 薪資所得計算式 */}
      <section className="space-y-3">
        <h4 className="text-sm font-bold text-slate-700 bg-slate-200/50 px-3 py-1 rounded-md inline-block">★ 薪資所得計算式</h4>
        <table className="w-full text-xs text-left border-collapse border border-slate-200 bg-white">
          <thead className="bg-slate-50">
            <tr>
              <th className="border border-slate-200 p-2">對象</th>
              <th className="border border-slate-200 p-2 text-right">薪資收入總額</th>
              <th className="border border-slate-200 p-2 text-right">薪資所得特別扣除額</th>
              <th className="border border-slate-200 p-2 text-right">薪資所得</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-slate-200 p-2 font-medium">本人</td>
              <td className="border border-slate-200 p-2 text-right">${(tax.salaryUser || 0).toLocaleString()}</td>
              <td className="border border-slate-200 p-2 text-right text-rose-500">-${(result.salaryUserDeduction || 0).toLocaleString()}</td>
              <td className="border border-slate-200 p-2 text-right font-bold">${(result.salaryUserAfterDeduction || 0).toLocaleString()}</td>
            </tr>
            {tax.isMarried && (
              <tr>
                <td className="border border-slate-200 p-2 font-medium">配偶</td>
                <td className="border border-slate-200 p-2 text-right">${(tax.salarySpouse || 0).toLocaleString()}</td>
                <td className="border border-slate-200 p-2 text-right text-rose-500">-${(result.salarySpouseDeduction || 0).toLocaleString()}</td>
                <td className="border border-slate-200 p-2 text-right font-bold">${(result.salarySpouseAfterDeduction || 0).toLocaleString()}</td>
              </tr>
            )}
            <tr className="bg-slate-50 font-black">
              <td className="border border-slate-200 p-2 text-center" colSpan={3}>合 計</td>
              <td className="border border-slate-200 p-2 text-right text-indigo-600">${((result.salaryUserAfterDeduction || 0) + (result.salarySpouseAfterDeduction || 0)).toLocaleString()}</td>
            </tr>
            <tr>
              <td className="border border-slate-200 p-2 font-medium" colSpan={3}>其他所得 (租賃/執業/中獎等)</td>
              <td className="border border-slate-200 p-2 text-right font-bold">${(tax.otherIncome || 0).toLocaleString()}</td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* 2. 免稅額 */}
      <section className="space-y-3">
        <h4 className="text-sm font-bold text-slate-700 bg-slate-200/50 px-3 py-1 rounded-md inline-block">★ 免稅額詳情</h4>
        <table className="w-full text-xs text-left border-collapse border border-slate-200 bg-white">
          <thead className="bg-slate-50">
            <tr>
              <th className="border border-slate-200 p-2">類別</th>
              <th className="border border-slate-200 p-2 text-right">單價</th>
              <th className="border border-slate-200 p-2 text-center">人數</th>
              <th className="border border-slate-200 p-2 text-right">免稅額</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-slate-200 p-2">一般免稅額 (本人/配偶/扶養)</td>
              <td className="border border-slate-200 p-2 text-right">${std.exemptionBase.toLocaleString()}</td>
              <td className="border border-slate-200 p-2 text-center">{tax.exemptionsCount || 0}</td>
              <td className="border border-slate-200 p-2 text-right font-bold">${((tax.exemptionsCount || 0) * std.exemptionBase).toLocaleString()}</td>
            </tr>
            <tr>
              <td className="border border-slate-200 p-2">70歲以上扶養親屬</td>
              <td className="border border-slate-200 p-2 text-right">${std.exemptionSenior.toLocaleString()}</td>
              <td className="border border-slate-200 p-2 text-center">{tax.exemptionsSeniorCount || 0}</td>
              <td className="border border-slate-200 p-2 text-right font-bold">${((tax.exemptionsSeniorCount || 0) * std.exemptionSenior).toLocaleString()}</td>
            </tr>
            <tr className="bg-slate-50 font-black">
              <td className="border border-slate-200 p-2 text-center" colSpan={3}>合 計</td>
              <td className="border border-slate-200 p-2 text-right text-indigo-600">${result.totalExemptions.toLocaleString()}</td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* 3. 扣除額 */}
      <section className="space-y-3">
        <h4 className="text-sm font-bold text-slate-700 bg-slate-200/50 px-3 py-1 rounded-md inline-block">★ 扣除額合計</h4>
        <table className="w-full text-xs text-left border-collapse border border-slate-200 bg-white">
          <thead className="bg-slate-50">
            <tr>
              <th className="border border-slate-200 p-2">項目</th>
              <th className="border border-slate-200 p-2 text-right">金額</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-slate-200 p-2">一般扣除額 ({tax.isMarried ? (tax.filingMethod === 'salary_user_separate' ? '有配偶(本人薪資分開)' : tax.filingMethod === 'salary_spouse_separate' ? '有配偶(配偶薪資分開)' : '有配偶(合併申報)') : '單身'})</td>
              <td className="border border-slate-200 p-2 text-right">
                <div className="flex flex-col items-end">
                  <span className={result.isItemized ? 'text-slate-400 line-through' : 'font-bold'}>標扣: ${result.standardDeduction.toLocaleString()}</span>
                  <span className={result.isItemized ? 'font-bold text-emerald-600' : 'text-slate-400'}>列舉: ${(tax.itemizedDeduction || 0).toLocaleString()}</span>
                </div>
              </td>
            </tr>
            <tr>
              <td className="border border-slate-200 p-2">儲蓄投資特別扣除額 (限額27萬)</td>
              <td className="border border-slate-200 p-2 text-right">${(result.savingsDeduction || 0).toLocaleString()}</td>
            </tr>
            <tr>
              <td className="border border-slate-200 p-2">身心障礙特別扣除額 ({tax.disabilityCount}人)</td>
              <td className="border border-slate-200 p-2 text-right">${((tax.disabilityCount || 0) * std.disabilityDeductionUnit).toLocaleString()}</td>
            </tr>
            <tr>
              <td className="border border-slate-200 p-2">教育學費特別扣除額 ({tax.educationCount}人)</td>
              <td className="border border-slate-200 p-2 text-right">${((tax.educationCount || 0) * std.educationDeductionUnit).toLocaleString()}</td>
            </tr>
            <tr>
              <td className="border border-slate-200 p-2">幼兒學前特別扣除額 ({tax.preschoolCount}人)</td>
              <td className="border border-slate-200 p-2 text-right">${((tax.preschoolCount || 0) * std.preschoolDeductionUnit).toLocaleString()}</td>
            </tr>
             <tr>
              <td className="border border-slate-200 p-2">長期照顧特別扣除額 ({tax.longTermCareCount}人)</td>
              <td className="border border-slate-200 p-2 text-right">${((tax.longTermCareCount || 0) * std.longTermCareDeductionUnit).toLocaleString()}</td>
            </tr>
            <tr>
              <td className="border border-slate-200 p-2">財產交易損失扣除額</td>
              <td className="border border-slate-200 p-2 text-right">${(tax.propertyLossDeduction || 0).toLocaleString()}</td>
            </tr>
            <tr className="bg-slate-50 font-black">
              <td className="border border-slate-200 p-2">合 計</td>
              <td className="border border-slate-200 p-2 text-right text-indigo-600">${result.specialDeductionsTotalPlusGeneral.toLocaleString()}</td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* 4. 基本生活費差額 */}
      <section className="space-y-3">
        <h4 className="text-sm font-bold text-slate-700 bg-slate-200/50 px-3 py-1 rounded-md inline-block">★ 基本生活費差額計算</h4>
        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="bg-slate-100 p-2 rounded-lg">(基礎金額 ${std.basicLivingExpenseUnit.toLocaleString()} × 人數 {result.headcount})</span>
            <span className="font-bold text-slate-400">－</span>
            <span className="bg-slate-100 p-2 rounded-lg">(免稅額 + 標扣 + 特扣合計 ${result.bleComparison.toLocaleString()})</span>
            <span className="font-bold text-slate-400">＝</span>
            <span className={`p-2 rounded-lg font-bold ${result.bleDifference > 0 ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-400'}`}>
              基本生活費差額: ${result.bleDifference.toLocaleString()}
            </span>
          </div>
          <p className="text-[10px] text-slate-400 italic font-medium">※ 特扣合計包含：儲蓄、身障、教育、幼兒、長照特別扣除額</p>
        </div>
      </section>

      {/* 5. 股利抵減 */}
      <section className="space-y-3">
        <h4 className="text-sm font-bold text-slate-700 bg-slate-200/50 px-3 py-1 rounded-md inline-block">★ 股利及盈餘可抵減稅額</h4>
        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-4">
           <div className="flex items-center gap-3 text-xs">
              <span className="bg-slate-100 p-2 rounded-lg">股利總額 ${ (tax.profitIncome || 0).toLocaleString() }</span>
              <span className="font-bold text-slate-400">×</span>
              <span className="bg-slate-100 p-2 rounded-lg">8.5%</span>
              <span className="font-bold text-slate-400">＝</span>
              <span className="bg-indigo-100 p-2 rounded-lg font-bold text-indigo-700">${ result.divCreditRaw.toLocaleString() }</span>
              <span className="text-[10px] text-slate-400">(上限8萬元)</span>
              <span className="font-bold text-slate-400">等於</span>
              <span className="bg-emerald-100 p-2 rounded-lg font-bold text-emerald-700">${ result.divCredit.toLocaleString() }</span>
           </div>

           {optimalDividend && optimalDividend.saving > 0 && (
             <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-xl space-y-2">
               <div className="flex justify-between items-center">
                 <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest">💡 稅務優化建議</p>
                 <button 
                  onClick={() => onApplyDividend?.(optimalDividend.bestDiv)}
                  className="text-[10px] font-bold text-white bg-emerald-600 px-3 py-1 rounded-lg hover:bg-emerald-700 transition-colors shadow-sm"
                 >
                   套用建議金額
                 </button>
               </div>
               <div className="text-xs text-slate-600 leading-relaxed">
                 若將營利所得 (含股利) 調整為 <span className="font-black text-emerald-700">${optimalDividend.bestDiv.toLocaleString()}</span>，
                 預估應補(退)稅額將降至 <span className="font-black text-emerald-700">${Math.round(optimalDividend.minTax).toLocaleString()}</span>，
                 較目前可節省 <span className="underline decoration-2 underline-offset-2 font-black text-emerald-700">${Math.round(optimalDividend.saving).toLocaleString()}</span>。
               </div>
             </div>
           )}
        </div>
      </section>

      {/* 6. 最終稅額計算 */}
      <section className="space-y-6 pt-4 border-t border-slate-200">
        <h4 className="text-sm font-black text-indigo-600 border-l-4 border-indigo-600 pl-3">★ 稅額總結計算式</h4>
        
        <div className="space-y-4">
          {(!tax.isMarried || !tax.filingMethod || tax.filingMethod === 'joint') ? (
            <>
              <div className="bg-white p-5 rounded-2xl border border-indigo-100 space-y-4 shadow-sm">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">第一階段：課稅所得額</p>
                <div className="flex flex-wrap items-center gap-2 text-sm leading-relaxed">
                  <span className="bg-white px-3 py-2 rounded-xl border border-indigo-50">本薪所得 ${Math.round((result.salaryUserAfterDeduction || 0) + (result.salarySpouseAfterDeduction || 0)).toLocaleString()}</span>
                  <span className="text-slate-400 font-bold">＋</span>
                  <span className="bg-white px-3 py-2 rounded-xl border border-indigo-50">營利所得 ${Math.round(tax.profitIncome || 0).toLocaleString()}</span>
                  <span className="text-slate-400 font-bold">＋</span>
                  <span className="bg-white px-3 py-2 rounded-xl border border-indigo-50">利息所得 ${Math.round(tax.interestIncome || 0).toLocaleString()}</span>
                  <span className="text-slate-400 font-bold">＋</span>
                  <span className="bg-white px-3 py-2 rounded-xl border border-indigo-50">其他所得 ${Math.round(tax.otherIncome || 0).toLocaleString()}</span>
                  <span className="text-slate-400 font-bold">＝</span>
                  <span className="bg-slate-50 px-3 py-2 rounded-xl border border-indigo-100">所得總額 ${result.totalIncome.toLocaleString()}</span>
                  
                  <div className="w-full h-0 border-t border-dashed border-slate-200 my-1"></div>
                  
                  <span className="bg-slate-50 px-3 py-2 rounded-xl">所得總額 ${result.totalIncome.toLocaleString()}</span>
                  <span className="text-slate-400 font-bold">－</span>
                  <span className="bg-slate-50 px-3 py-2 rounded-xl">免稅額 ${result.totalExemptions.toLocaleString()}</span>
                  <span className="text-slate-400 font-bold">－</span>
                  <span className="bg-slate-50 px-3 py-2 rounded-xl">扣除額及差額 ${(result.specialDeductionsTotalPlusGeneral + (result.bleDifference || 0)).toLocaleString()}</span>
                  {tax.startupInvestmentDeduction && (
                     <>
                       <span className="text-slate-400 font-bold">－</span>
                       <span className="bg-slate-50 px-3 py-2 rounded-xl">新創減除 ${tax.startupInvestmentDeduction.toLocaleString()}</span>
                     </>
                  )}
                  <span className="text-slate-400 font-bold">＝</span>
                  <span className="bg-indigo-600 text-white px-4 py-2 rounded-xl font-black">課稅所得額 ${result.netTaxableIncome.toLocaleString()}</span>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-indigo-100 space-y-4 shadow-sm">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">第二階段：應納稅額</p>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                   <span className="bg-slate-50 px-3 py-2 rounded-xl">所得 ${result.netTaxableIncome.toLocaleString()}</span>
                   <span className="text-slate-400 font-bold">×</span>
                   <span className="bg-slate-50 px-3 py-2 rounded-xl">稅率 {result.bracket.rate * 100}%</span>
                   <span className="text-slate-400 font-bold">－</span>
                   <span className="bg-slate-50 px-3 py-2 rounded-xl">累進差額 ${result.bracket.adjustment.toLocaleString()}</span>
                   <span className="text-slate-400 font-bold">＝</span>
                   <span className="bg-indigo-600 text-white px-4 py-2 rounded-xl font-black">應納稅額 ${result.taxPayable.toLocaleString()}</span>
                </div>
              </div>
            </>
          ) : (
            <>
              {result.sepResult && (
                <div className="bg-white p-5 rounded-2xl border border-indigo-100 space-y-4 shadow-sm">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">第一階段：獨立計稅 ({result.sepResult.title})</p>
                  <p className="text-xs text-slate-500 font-bold mb-2">規則：僅能扣除本人免稅額與本人薪資扣除額。</p>
                  <div className="flex flex-wrap items-center gap-2 text-sm leading-relaxed">
                    <span className="bg-slate-50 px-3 py-2 rounded-xl">薪資總額 ${result.sepResult.grossSalary.toLocaleString()}</span>
                    <span className="text-slate-400 font-bold">－</span>
                    <span className="bg-slate-50 px-3 py-2 rounded-xl">免稅額 ${result.sepResult.exemption.toLocaleString()}</span>
                    <span className="text-slate-400 font-bold">－</span>
                    <span className="bg-slate-50 px-3 py-2 rounded-xl">薪資特扣 ${result.sepResult.salaryDed.toLocaleString()}</span>
                    <span className="text-slate-400 font-bold">＝</span>
                    <span className="bg-indigo-50 text-indigo-700 px-3 py-1.5 rounded-xl font-bold">淨額 ${result.sepResult.taxable.toLocaleString()}</span>
                    
                    <div className="w-full h-0 border-t border-dashed border-slate-200 my-1"></div>
                    
                    <span className="bg-slate-50 px-3 py-2 rounded-xl">淨額 ${result.sepResult.taxable.toLocaleString()}</span>
                    <span className="text-slate-400 font-bold">×</span>
                    <span className="bg-slate-50 px-3 py-2 rounded-xl">稅率 {(result.sepResult.bracket.rate || 0) * 100}%</span>
                    <span className="text-slate-400 font-bold">－</span>
                    <span className="bg-slate-50 px-3 py-2 rounded-xl">累差 ${result.sepResult.bracket.adjustment.toLocaleString()}</span>
                    <span className="text-slate-400 font-bold">＝</span>
                    <span className="bg-indigo-600 text-white px-4 py-2 rounded-xl font-black">獨立應納稅額 ${result.sepResult.tax.toLocaleString()}</span>
                  </div>
                </div>
              )}
              {result.priResult && (
                <div className="bg-white p-5 rounded-2xl border border-indigo-100 space-y-4 shadow-sm">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">第二階段：主申報戶計稅 ({result.priResult.title})</p>
                  <p className="text-xs text-slate-500 font-bold mb-2">規則：包含其餘所得，並減除其餘「所有」剩餘之免稅額與扣除額。</p>
                  <div className="flex flex-wrap items-center gap-2 text-sm leading-relaxed">
                    <span className="bg-slate-50 px-3 py-2 rounded-xl">主所得總計 ${result.priResult.totalIncome.toLocaleString()}</span>
                    <span className="text-slate-400 font-bold">－</span>
                    <span className="bg-slate-50 px-3 py-2 rounded-xl">剩餘免稅額 ${result.priResult.exemptions.toLocaleString()}</span>
                    <span className="text-slate-400 font-bold">－</span>
                    <span className="bg-slate-50 px-3 py-2 rounded-xl">標/列扣 ${result.priResult.general.toLocaleString()}</span>
                    <span className="text-slate-400 font-bold">－</span>
                    <span className="bg-slate-50 px-3 py-2 rounded-xl">特扣/差額 ${(result.priResult.special + result.priResult.ble).toLocaleString()}</span>
                    <span className="text-slate-400 font-bold">＝</span>
                    <span className="bg-indigo-50 text-indigo-700 px-3 py-1.5 rounded-xl font-bold">主淨額 ${result.priResult.taxable.toLocaleString()}</span>
                    
                    <div className="w-full h-0 border-t border-dashed border-slate-200 my-1"></div>
                    
                    <span className="bg-slate-50 px-3 py-2 rounded-xl">主淨額 ${result.priResult.taxable.toLocaleString()}</span>
                    <span className="text-slate-400 font-bold">×</span>
                    <span className="bg-slate-50 px-3 py-2 rounded-xl">稅率 {(result.priResult.bracket.rate || 0) * 100}%</span>
                    <span className="text-slate-400 font-bold">－</span>
                    <span className="bg-slate-50 px-3 py-2 rounded-xl">累差 ${result.priResult.bracket.adjustment.toLocaleString()}</span>
                    <span className="text-slate-400 font-bold">＝</span>
                    <span className="bg-indigo-600 text-white px-4 py-2 rounded-xl font-black">主應納稅額 ${result.priResult.tax.toLocaleString()}</span>
                  </div>
                </div>
              )}
            </>
          )}

          <div className="bg-white p-5 rounded-2xl border border-indigo-100 space-y-4 shadow-sm">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">第三階段：實際退補</p>
            <div className="flex flex-wrap items-center gap-2 text-sm leading-relaxed">
              <span className="bg-slate-50 px-3 py-2 rounded-xl">應納稅額合計 ${result.taxPayable.toLocaleString()}</span>
              <span className="text-slate-400 font-bold">－</span>
              <span className="bg-slate-50 px-3 py-2 rounded-xl text-emerald-600">扣繳稅額 ${tax.withholding?.toLocaleString() || 0}</span>
              <span className="text-slate-400 font-bold">－</span>
              <span className="bg-slate-50 px-3 py-2 rounded-xl text-emerald-600">股利抵減 ${result.divCredit.toLocaleString()}</span>
              {(tax.investmentCredits || 0) > 0 && <><span className="text-slate-400 font-bold">－</span><span className="bg-slate-50 px-3 py-2 rounded-xl text-emerald-600">投資抵減 ${tax.investmentCredits?.toLocaleString()}</span></>}
              {(tax.homePurchaseCredits || 0) > 0 && <><span className="text-slate-400 font-bold">－</span><span className="bg-slate-50 px-3 py-2 rounded-xl text-emerald-600">房貸利息抵減 ${tax.homePurchaseCredits?.toLocaleString()}</span></>}
              {(tax.mainlandTaxCredits || 0) > 0 && <><span className="text-slate-400 font-bold">－</span><span className="bg-slate-50 px-3 py-2 rounded-xl text-emerald-600">大陸地區可扣抵 ${tax.mainlandTaxCredits?.toLocaleString()}</span></>}
              <span className="text-slate-400 font-bold">＝</span>
              <span className="bg-indigo-600 text-white px-4 py-2 rounded-xl font-black">應補(退)稅額 ${result.finalTaxDue.toLocaleString()}</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

const TaxPage = ({ user, setDeleteTarget }: { user: User, setDeleteTarget: (target: any) => void }) => {
  const [viewMode, setViewMode] = useState<'calculator' | 'records' | 'standards' | 'analytics'>('records');
  const [taxes, setTaxes] = useState<TaxRecord[]>([]);
  const [standards, setStandards] = useState<TaxStandard[]>([]);
  const [salaryRecords, setSalaryRecords] = useState<SalaryRecord[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [newTax, setNewTax] = useState<Partial<TaxRecord>>(INITIAL_TAX_RECORD);
  const [isAddingStandard, setIsAddingStandard] = useState(false);
  const [newStandard, setNewStandard] = useState<Partial<TaxStandard>>(DEFAULT_TAX_STANDARDS);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isAnalyzingStandard, setIsAnalyzingStandard] = useState(false);
  const [aiScanYear, setAiScanYear] = useState<number>(new Date().getFullYear() - 1912); // 民國年

  useEffect(() => {
    const targetUids = getAppTargetUids(user);
    const unsubTaxes = onSnapshot(query(collection(db, 'taxes')), s => {
      const data = s.docs
        .map(d => ({ ...d.data(), id: d.id } as TaxRecord))
        .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid))
        .sort((a,b) => b.year - a.year);
      setTaxes(data);
    });
    const unsubStds = onSnapshot(query(collection(db, 'taxStandards')), s => {
      const data = s.docs
        .map(d => ({ ...d.data(), id: d.id } as TaxStandard))
        .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid))
        .sort((a,b) => b.year - a.year);
      setStandards(data);
    });

    const unsubSalary = onSnapshot(query(collection(db, 'salaryRecords')), s => {
      const data = s.docs
        .map(doc => ({ ...doc.data(), id: doc.id } as SalaryRecord))
        .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid));
      setSalaryRecords(data);
    });

    const unsubBanks = onSnapshot(query(collection(db, 'bankAccounts')), s => {
      const data = s.docs
        .map(doc => ({ ...doc.data(), id: doc.id } as BankAccount))
        .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid));
      setBankAccounts(data);
    });

    return () => { unsubTaxes(); unsubStds(); unsubSalary(); unsubBanks(); };
  }, [user.uid]);

  const fetchSalaryFromRecords = (year: number) => {
    const westernYearPrefix = (year + 1911).toString();
    const rocYearPrefix = year.toString();
    const annualTaxableSalary = salaryRecords
      .filter(r => r.date.startsWith(westernYearPrefix + '-') || r.date.startsWith(rocYearPrefix + '-'))
      .reduce((sum, r) => sum + calculateTaxableIncome(r), 0);
    
    if (annualTaxableSalary > 0) {
      setNewTax(prev => ({ ...prev, salaryUser: annualTaxableSalary }));
    } else {
      alert(`找不到 ${year} 年度的薪資應稅所得紀錄。`);
    }
  };

  const fetchWithholdingFromRecords = (year: number) => {
    const westernYearPrefix = (year + 1911).toString();
    const rocYearPrefix = year.toString();
    const annualWithholding = salaryRecords
      .filter(r => r.date.startsWith(westernYearPrefix + '-') || r.date.startsWith(rocYearPrefix + '-'))
      .reduce((sum, r) => sum + (r.withholdingTax || 0), 0);
    
    if (annualWithholding > 0) {
      setNewTax(prev => ({ ...prev, withholding: annualWithholding }));
    } else {
      alert(`找不到 ${year} 年度的薪資扣繳稅額紀錄。`);
    }
  };

  const fetchInterestFromBanks = () => {
    const totalExpectedInterest = bankAccounts.reduce((sum, acc) => {
      if (acc.interestRate && acc.balance > 0 && acc.type !== 'loan') {
        return sum + (acc.balance * (acc.interestRate / 100));
      }
      return sum;
    }, 0);

    if (totalExpectedInterest > 0) {
      setNewTax(prev => ({ ...prev, interestIncome: Math.round(totalExpectedInterest) }));
    } else {
      alert(`目前帳戶中無預估利息資料（請檢查銀行存款中的利率與餘額設定）。`);
    }
  };

  const handleAIUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsAnalyzing(true);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = reader.result as string;
        try {
          const result = await analyzeTaxDocument(base64, file.type);
          if (result) {
            // Use the selected year if provided, otherwise use the one detected by AI
            const finalYear = aiScanYear || (result.year || 113);
            setNewTax({
              ...newTax,
              ...result,
              year: finalYear,
              uid: user.uid
            });
            setIsAdding(true);
          }
        } catch (err: any) {
          const errorText = typeof err === 'string' ? err : (err?.message || JSON.stringify(err));
          if (errorText.includes('The document has no pages')) {
            console.warn("Tax document AI failed (Expected):", "The document has no pages.");
            alert('辨識失敗: 文件內容空白或為無法讀取的格式。請確保您上傳的是清晰的圖片或有效的 PDF 文件。');
          } else {
            console.error("Tax document AI failed:", JSON.stringify(err, Object.getOwnPropertyNames(err)));
            alert(`辨識失敗: ${errorText}`);
          }
        } finally {
          setIsAnalyzing(false);
        }
      };
      reader.readAsDataURL(file);
    } catch (err) {
      alert('檔案讀取失敗');
      setIsAnalyzing(false);
    }
  };

  const handleStandardUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsAnalyzingStandard(true);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = reader.result as string;
        try {
          const result = await analyzeTaxStandards(base64, file.type);
          if (result) {
            setNewStandard({
              ...newStandard,
              ...result,
              uid: user.uid
            });
            setIsAddingStandard(true);
          }
        } catch (err: any) {
          const errorText = typeof err === 'string' ? err : (err?.message || JSON.stringify(err));
          if (errorText.includes('The document has no pages')) {
            console.warn("Tax standard AI failed (Expected):", "The document has no pages.");
            alert('辨識失敗: 文件內容空白或為無法讀取的格式。請確保您上傳的是清晰的圖片或有效的 PDF 文件。');
          } else {
            console.error("Tax standard AI failed:", JSON.stringify(err, Object.getOwnPropertyNames(err)));
            alert(`辨識失敗: ${errorText}`);
          }
        } finally {
          setIsAnalyzingStandard(false);
        }
      };
      reader.readAsDataURL(file);
    } catch (err) {
      alert('檔案讀取失敗');
      setIsAnalyzingStandard(false);
    }
  };

  const handleSaveStandard = async () => {
    try {
      if (newStandard.id) {
        await updateDoc(doc(db, 'taxStandards', newStandard.id), { ...newStandard, uid: user.uid });
      } else {
        await addDoc(collection(db, 'taxStandards'), { ...newStandard, uid: user.uid });
      }
      setIsAddingStandard(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'taxStandards');
    }
  };

  const handleSaveTax = async () => {
    try {
      if (newTax.id) {
        await updateDoc(doc(db, 'taxes', newTax.id), { ...newTax, updatedAt: new Date() });
        alert('稅務紀錄已更新');
      } else {
        await addDoc(collection(db, 'taxes'), { ...newTax, uid: user.uid, createdAt: new Date() });
        alert('稅務紀錄已儲存');
      }
      setIsAdding(false);
      setViewMode('records');
    } catch (err) {
      handleFirestoreError(err, newTax.id ? OperationType.UPDATE : OperationType.CREATE, 'taxes');
    }
  };

  const handleDeleteTax = async (id: string, name: string, e: React.MouseEvent | React.TouchEvent) => {
    e?.stopPropagation();
    console.log('Delete button clicked for ID:', id);
    if (!id) {
      window.alert('錯誤：無法獲取紀錄 ID');
      return;
    }
    
    setDeleteTarget({ type: 'taxes', id, name: `${name} 年度稅務紀錄` });
  };

  const handleDeleteStandard = async (id: string, year: string | number) => {
    if (!id) {
      window.alert('錯誤：無法獲取參數 ID');
      return;
    }
    setDeleteTarget({ type: 'taxStandards', id, name: `${year} 年度稅務參數` });
  };

  const calculateResult = (record: Partial<TaxRecord>) => {
    const targetYear = record.parameterYear || record.year || 113;
    const std = standards.find(s => s.year === targetYear) || (PRESET_TAX_STANDARDS.find(s => s.year === targetYear) || (DEFAULT_TAX_STANDARDS as TaxStandard));
    
    const computeTaxAmount = (taxableIncome: number, standard: TaxStandard) => {
      const bracketIndex = standard.taxBrackets?.findIndex((b, i) => taxableIncome <= b.limit) ?? -1;
      const computedBracket = bracketIndex !== -1 ? standard.taxBrackets[bracketIndex] : (standard.taxBrackets?.[standard.taxBrackets.length - 1] || { rate: 0, adjustment: 0 });
      return {
          bracket: computedBracket,
          taxPayable: Math.max(0, taxableIncome * computedBracket.rate - computedBracket.adjustment)
      };
    };

    // 1. 薪資所得計算 (薪資所得 = 薪資收入 - 薪資所得特別扣除額)
    const salaryUserDeduction = Math.min(record.salaryUser || 0, std.salaryDeductionUnit);
    const salaryUserAfterDeduction = (record.salaryUser || 0) - salaryUserDeduction;
    const salarySpouseDeduction = record.isMarried ? Math.min(record.salarySpouse || 0, std.salaryDeductionUnit) : 0;
    const salarySpouseAfterDeduction = record.isMarried ? (record.salarySpouse || 0) - salarySpouseDeduction : 0;

    // 2. 總所得 (薪資所得 + 營利所得 + 利息所得 + 其他所得)
    const totalIncome = salaryUserAfterDeduction + salarySpouseAfterDeduction + (record.profitIncome || 0) + (record.interestIncome || 0) + (record.otherIncome || 0);

    // 3. 免稅額
    const totalExemptions = (record.exemptionsCount || 0) * std.exemptionBase + (record.exemptionsSeniorCount || 0) * std.exemptionSenior;

    // 4. 扣除額 (標準 vs 列舉)
    const standardDeduction = record.isMarried ? std.standardDeductionMarried : std.standardDeductionSingle;
    const generalDeduction = Math.max(standardDeduction, record.itemizedDeduction || 0);
    const isItemized = (record.itemizedDeduction || 0) > standardDeduction;

    // 5. 特別扣除額 (儲蓄、身障、教育、幼兒、長照)
    const savingsDeduction = Math.min(record.interestIncome || 0, std.savingsDeductionLimit);
    const disabilityTotal = (record.disabilityCount || 0) * std.disabilityDeductionUnit;
    const educationTotal = (record.educationCount || 0) * std.educationDeductionUnit;
    const preschoolTotal = (record.preschoolCount || 0) * std.preschoolDeductionUnit;
    const longTermCareTotal = (record.longTermCareCount || 0) * std.longTermCareDeductionUnit;
    const specialDeductionsTotal = savingsDeduction + disabilityTotal + educationTotal + preschoolTotal + longTermCareTotal;
    const specialDeductionsTotalPlusGeneral = specialDeductionsTotal + generalDeduction;

    // 6. 基本生活費差額
    const headcount = (record.exemptionsCount || 0) + (record.exemptionsSeniorCount || 0);
    const bleTotal = headcount * std.basicLivingExpenseUnit;
    const bleComparison = totalExemptions + generalDeduction + savingsDeduction + disabilityTotal + educationTotal + preschoolTotal + longTermCareTotal;
    const bleDifference = Math.max(0, bleTotal - bleComparison);

    // 7. 課稅所得額 & 8. 應納稅額
    let netTaxableIncome = 0;
    let taxPayable = 0;
    let bracket = { rate: 0, adjustment: 0 };
    let sepResult: any = null;
    let priResult: any = null;
    
    const method = record.filingMethod || 'joint';

    if (!record.isMarried || method === 'joint') {
        netTaxableIncome = Math.max(0, totalIncome - totalExemptions - generalDeduction - specialDeductionsTotal - bleDifference - (record.startupInvestmentDeduction || 0));
        const computed = computeTaxAmount(netTaxableIncome, std);
        taxPayable = computed.taxPayable;
        bracket = computed.bracket;
    } else {
        const isUserSeparate = method === 'salary_user_separate';
        
        const sepSalaryAfterDed = isUserSeparate ? salaryUserAfterDeduction : salarySpouseAfterDeduction;
        const priSalaryAfterDed = isUserSeparate ? salarySpouseAfterDeduction : salaryUserAfterDeduction;
        const sepGrossSalary = isUserSeparate ? (record.salaryUser || 0) : (record.salarySpouse || 0);
        const sepSalaryDed = isUserSeparate ? salaryUserDeduction : salarySpouseDeduction;
        
        // 分開計稅者 (僅減除免稅額)
        const sepExemption = std.exemptionBase; 
        const sepTaxable = Math.max(0, sepSalaryAfterDed - sepExemption);
        const sepComputed = computeTaxAmount(sepTaxable, std);
        sepResult = { 
            title: isUserSeparate ? '本人薪資' : '配偶薪資',
            grossSalary: sepGrossSalary,
            salaryDed: sepSalaryDed,
            salaryAfterDed: sepSalaryAfterDed,
            exemption: sepExemption,
            taxable: sepTaxable, 
            tax: sepComputed.taxPayable, 
            bracket: sepComputed.bracket 
        };
        
        // 主申報者 (減除剩餘免稅額、一般扣除額、特別扣除額、基本生活費差額等)
        const priOtherIncome = (record.profitIncome || 0) + (record.interestIncome || 0) + (record.otherIncome || 0);
        const priIncome = priSalaryAfterDed + priOtherIncome;
        const priExemptions = Math.max(0, totalExemptions - sepExemption);
        const priTotalDeductions = priExemptions + generalDeduction + specialDeductionsTotal + bleDifference + (record.startupInvestmentDeduction || 0);
        const priTaxable = Math.max(0, priIncome - priExemptions - generalDeduction - specialDeductionsTotal - bleDifference - (record.startupInvestmentDeduction || 0));
        const priComputed = computeTaxAmount(priTaxable, std);
        priResult = { 
            title: isUserSeparate ? '配偶薪資＋其他家庭所得' : '本人薪資＋其他家庭所得',
            salaryAfterDed: priSalaryAfterDed,
            otherIncome: priOtherIncome,
            totalIncome: priIncome,
            exemptions: priExemptions,
            general: generalDeduction,
            special: specialDeductionsTotal,
            ble: bleDifference,
            startup: record.startupInvestmentDeduction || 0,
            totalDeductions: priTotalDeductions,
            taxable: priTaxable, 
            tax: priComputed.taxPayable, 
            bracket: priComputed.bracket 
        };

        netTaxableIncome = sepTaxable + priTaxable;
        taxPayable = sepComputed.taxPayable + priComputed.taxPayable;
        bracket = priComputed.bracket; // 供顯示參考
    }

    // 9. 退補稅額
    const divCreditRaw = (record.profitIncome || 0) * 0.085;
    const divCredit = Math.min(divCreditRaw, 80000);
    const finalTaxDue = taxPayable - (record.investmentCredits || 0) - (record.homePurchaseCredits || 0) - (record.withholding || 0) - divCredit - (record.mainlandTaxCredits || 0);

    return {
      salaryUserDeduction: Math.round(salaryUserDeduction), 
      salaryUserAfterDeduction: Math.round(salaryUserAfterDeduction), 
      salarySpouseDeduction: Math.round(salarySpouseDeduction), 
      salarySpouseAfterDeduction: Math.round(salarySpouseAfterDeduction),
      totalIncome: Math.round(totalIncome), 
      totalExemptions: Math.round(totalExemptions), 
      generalDeduction: Math.round(generalDeduction), 
      standardDeduction: Math.round(standardDeduction), 
      isItemized,
      savingsDeduction: Math.round(savingsDeduction),
      specialDeductionsTotal: Math.round(specialDeductionsTotal),
      specialDeductionsTotalPlusGeneral: Math.round(specialDeductionsTotalPlusGeneral),
      headcount,
      bleComparison: Math.round(bleComparison),
      bleDifference: Math.round(bleDifference),
      netTaxableIncome: Math.round(netTaxableIncome),
      bracket,
      taxPayable: Math.round(taxPayable),
      sepResult,
      priResult,
      divCreditRaw: Math.round(divCreditRaw),
      divCredit: Math.round(divCredit),
      finalTaxDue: Math.round(finalTaxDue),
      totalDeductions: Math.round(totalExemptions + generalDeduction + specialDeductionsTotal + bleDifference),
      applicableRate: bracket.rate,
      progressiveAdjustment: Math.round(bracket.adjustment),
      netTaxDue: Math.round(taxPayable),
      withholding: Math.round(record.withholding || 0)
    };
  };

  const currentResult = calculateResult(newTax);

  const optimalDividendInfo = useMemo(() => {
    let bestDiv = 0;
    let minTax = Infinity;
    
    // Iterate to find the dividend amount that minimizes tax due
    // Range: 0 to 1,500,000 (enough to cover the 80k credit cap and some room)
    // Using a reasonably granular step for performance vs accuracy
    for (let d = 0; d <= 1500000; d += 1000) {
      const res = calculateResult({ ...newTax, profitIncome: d });
      if (res.finalTaxDue < minTax) {
        minTax = res.finalTaxDue;
        bestDiv = d;
      }
    }
    
    const saving = currentResult.finalTaxDue - minTax;
    return {
      bestDiv,
      minTax,
      saving: saving > 1 ? saving : 0
    };
  }, [newTax, standards]); // Re-calculate when data or standards change

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">所得稅管理</h2>
          <p className="text-sm text-slate-500">預測與分析年度所得稅負</p>
        </div>
        <div className="flex gap-2 bg-slate-100 p-1 rounded-xl">
          <button onClick={() => setViewMode('records')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${viewMode === 'records' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-500'}`}>紀錄</button>
          <button onClick={() => setViewMode('calculator')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${viewMode === 'calculator' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-500'}`}>計算器</button>
          <button onClick={() => setViewMode('standards')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${viewMode === 'standards' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-500'}`}>參數設定</button>
          <button onClick={() => setViewMode('analytics')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${viewMode === 'analytics' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-500'}`}>圖表分析</button>
        </div>
      </div>

      {viewMode === 'standards' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-slate-800 text-lg">年度稅務參數</h3>
            <div className="flex gap-3">
              <button 
                onClick={async () => {
                  if(!confirm('確定要載入 110-115 年度的預設稅務參數嗎？')) return;
                  try {
                    for (const preset of PRESET_TAX_STANDARDS) {
                      // Check if already exists
                      const existing = standards.find(s => s.year === preset.year);
                      if (!existing) {
                        const { id, ...data } = preset;
                        await addDoc(collection(db, 'taxStandards'), { ...data, uid: user.uid });
                      }
                    }
                    alert('預設參數載入完成！');
                  } catch (err) {
                    alert('載入失敗，請確認網路連線。');
                  }
                }}
                className="text-sm font-bold text-emerald-600 bg-emerald-50 px-4 py-2 rounded-xl hover:bg-emerald-100 transition-all flex items-center gap-2"
              >
                <Save size={16} /> 載入 110-115 預設參數
              </button>
              <label className="flex items-center gap-2 bg-indigo-50 text-indigo-600 px-4 py-2 rounded-xl border border-indigo-100 cursor-pointer hover:bg-indigo-100 transition-all font-bold text-sm">
                <Sparkles size={16} /> {isAnalyzingStandard ? '辨識中...' : 'AI 辨識參數'}
                <input type="file" className="hidden" accept=".pdf,image/*" onChange={handleStandardUpload} disabled={isAnalyzingStandard} />
              </label>
              <button onClick={() => { setNewStandard({...DEFAULT_TAX_STANDARDS, year: 113}); setIsAddingStandard(true); }} className="text-sm font-bold text-indigo-600 bg-indigo-50 px-4 py-2 rounded-xl">新增年度參數</button>
            </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {standards.map(std => (
              <div key={std.id} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                <div className="flex justify-between items-start">
                  <span className="text-2xl font-black text-slate-800">{std.year}年</span>
                  <div className="flex gap-2">
                    <button onClick={() => { setNewStandard(std); setIsAddingStandard(true); }} className="p-2 text-slate-400 hover:text-indigo-600">
                      <Edit2 size={18} />
                    </button>
                    <button onClick={() => handleDeleteStandard(std.id, std.year)} className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all" title="刪除年度參數">
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <p className="text-slate-400 font-bold uppercase tracking-widest mb-1">一般免稅額</p>
                    <p className="font-bold text-slate-700">${std.exemptionBase.toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-bold uppercase tracking-widest mb-1">標準扣除(單)</p>
                    <p className="font-bold text-slate-700">${std.standardDeductionSingle.toLocaleString()}</p>
                  </div>
                </div>
              </div>
            ))}
            {standards.length === 0 && <p className="text-slate-400 text-sm">目前使用系統預設參數 (112年度)。</p>}
          </div>

          <AnimatePresence>
            {isAddingStandard && (
              <motion.div 
                initial={{ opacity: 0 }} 
                animate={{ opacity: 1 }} 
                className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
              >
                <div className="bg-white rounded-3xl w-full max-w-4xl max-h-[90vh] overflow-y-auto shadow-2xl p-8">
                   <div className="flex justify-between items-center mb-8">
                    <h3 className="text-2xl font-black text-slate-800">編輯年度參數</h3>
                    <button onClick={() => setIsAddingStandard(false)} className="p-2 hover:bg-slate-50 rounded-full"><X /></button>
                   </div>
                   
                   <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                     <div className="space-y-2">
                       <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">年度 (民國)</label>
                       <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newStandard.year ?? 0} onChange={e => setNewStandard({...newStandard, year: Number(e.target.value)})} />
                     </div>
                     <div className="space-y-2">
                       <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">一般免稅額</label>
                       <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newStandard.exemptionBase ?? 0} onChange={e => setNewStandard({...newStandard, exemptionBase: Number(e.target.value)})} />
                     </div>
                     <div className="space-y-2">
                       <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">免稅額 (70歲+)</label>
                       <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newStandard.exemptionSenior ?? 0} onChange={e => setNewStandard({...newStandard, exemptionSenior: Number(e.target.value)})} />
                     </div>
                     <div className="space-y-2">
                       <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">標扣 (單身)</label>
                       <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newStandard.standardDeductionSingle ?? 0} onChange={e => setNewStandard({...newStandard, standardDeductionSingle: Number(e.target.value)})} />
                     </div>
                     <div className="space-y-2">
                       <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">標扣 (有配偶)</label>
                       <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newStandard.standardDeductionMarried ?? 0} onChange={e => setNewStandard({...newStandard, standardDeductionMarried: Number(e.target.value)})} />
                     </div>
                     <div className="space-y-2">
                       <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">薪資扣除額</label>
                       <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newStandard.salaryDeductionUnit ?? 0} onChange={e => setNewStandard({...newStandard, salaryDeductionUnit: Number(e.target.value)})} />
                     </div>
                     <div className="space-y-2">
                       <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">儲蓄扣除額上限</label>
                       <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newStandard.savingsDeductionLimit ?? 0} onChange={e => setNewStandard({...newStandard, savingsDeductionLimit: Number(e.target.value)})} />
                     </div>
                     <div className="space-y-2">
                       <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">基本生活費</label>
                       <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newStandard.basicLivingExpenseUnit ?? 0} onChange={e => setNewStandard({...newStandard, basicLivingExpenseUnit: Number(e.target.value)})} />
                     </div>
                     <div className="space-y-2">
                       <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">身障特扣</label>
                       <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newStandard.disabilityDeductionUnit ?? 0} onChange={e => setNewStandard({...newStandard, disabilityDeductionUnit: Number(e.target.value)})} />
                     </div>
                     <div className="space-y-2">
                       <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">教育學費特扣</label>
                       <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newStandard.educationDeductionUnit ?? 0} onChange={e => setNewStandard({...newStandard, educationDeductionUnit: Number(e.target.value)})} />
                     </div>
                     <div className="space-y-2">
                       <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">幼兒學前特扣</label>
                       <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newStandard.preschoolDeductionUnit ?? 0} onChange={e => setNewStandard({...newStandard, preschoolDeductionUnit: Number(e.target.value)})} />
                     </div>
                     <div className="space-y-2">
                       <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">長期照顧特扣</label>
                       <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newStandard.longTermCareDeductionUnit ?? 0} onChange={e => setNewStandard({...newStandard, longTermCareDeductionUnit: Number(e.target.value)})} />
                     </div>
                   </div>

                   <div className="mt-8 space-y-4">
                     <div className="flex justify-between items-center">
                       <h4 className="text-sm font-black text-slate-800 flex items-center gap-2">
                         <CreditCardIcon size={18} className="text-indigo-600" />
                         課稅級距設定
                       </h4>
                       <button 
                         onClick={() => setNewStandard({
                           ...newStandard, 
                           taxBrackets: [...(newStandard.taxBrackets || []), { limit: 0, rate: 0, adjustment: 0 }]
                         })}
                         className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-3 py-1 rounded-lg hover:bg-indigo-100 transition-colors"
                       >
                         + 新增級距
                       </button>
                     </div>
                     <div className="overflow-x-auto">
                       <table className="w-full text-left border-collapse">
                         <thead>
                           <tr className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                             <th className="pb-3 px-2">淨所得上限 (含)</th>
                             <th className="pb-3 px-2">稅率 (0~1)</th>
                             <th className="pb-3 px-2">累進差額</th>
                             <th className="pb-3 px-2 w-10"></th>
                           </tr>
                         </thead>
                         <tbody className="divide-y divide-slate-100">
                           {newStandard.taxBrackets?.map((bracket, bIdx) => (
                             <tr key={bIdx} className="group">
                               <td className="py-2 px-2">
                                 <input 
                                   type="number" 
                                   className="w-full p-2 bg-slate-50 border rounded-lg text-sm" 
                                   value={bracket.limit === Infinity ? 999999999 : bracket.limit} 
                                   onChange={e => {
                                      const brackets = [...(newStandard.taxBrackets || [])];
                                      brackets[bIdx].limit = Number(e.target.value) >= 999999999 ? Infinity : Number(e.target.value);
                                      setNewStandard({...newStandard, taxBrackets: brackets});
                                   }} 
                                   placeholder="上限"
                                 />
                               </td>
                               <td className="py-2 px-2">
                                 <input 
                                   type="number" 
                                   step="0.01"
                                   className="w-full p-2 bg-slate-50 border rounded-lg text-sm" 
                                   value={bracket.rate} 
                                   onChange={e => {
                                      const brackets = [...(newStandard.taxBrackets || [])];
                                      brackets[bIdx].rate = Number(e.target.value);
                                      setNewStandard({...newStandard, taxBrackets: brackets});
                                   }} 
                                 />
                               </td>
                               <td className="py-2 px-2">
                                 <input 
                                   type="number" 
                                   className="w-full p-2 bg-slate-50 border rounded-lg text-sm" 
                                   value={bracket.adjustment} 
                                   onChange={e => {
                                      const brackets = [...(newStandard.taxBrackets || [])];
                                      brackets[bIdx].adjustment = Number(e.target.value);
                                      setNewStandard({...newStandard, taxBrackets: brackets});
                                   }} 
                                 />
                               </td>
                               <td className="py-2 px-2">
                                 <button 
                                   onClick={() => {
                                     const brackets = [...(newStandard.taxBrackets || [])];
                                     brackets.splice(bIdx, 1);
                                     setNewStandard({...newStandard, taxBrackets: brackets});
                                   }}
                                   className="p-2 text-slate-300 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-all"
                                   title="刪除級距"
                                 >
                                   <Trash2 size={16} />
                                 </button>
                               </td>
                             </tr>
                           ))}
                         </tbody>
                       </table>
                     </div>
                   </div>
                    <div className="grid grid-cols-2 gap-4 mt-8">
                      <button 
                        onClick={handleSaveStandard}
                        className="col-span-2 py-4 bg-indigo-600 text-white font-black rounded-2xl shadow-xl shadow-indigo-100 hover:bg-slate-700 transition-all flex items-center justify-center gap-2"
                      >
                        <Save size={20} /> 儲存年度參數
                      </button>
                    </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {viewMode === 'records' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-slate-800 text-lg">申報紀錄</h3>
            <div className="flex items-center gap-4">
              <button 
                onClick={() => { 
                  setNewTax({ ...INITIAL_TAX_RECORD, year: 113, parameterYear: 113 }); 
                  setIsAdding(true); 
                  setViewMode('calculator'); 
                }} 
                className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100 font-bold text-sm"
              >
                <Calculator size={16} /> 開啟計算器
              </button>
            </div>
          </div>
          
          <div className="grid grid-cols-1 gap-4">
            {taxes.map(tax => {
              const res = calculateResult(tax);
              return (
                <div key={tax.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between group hover:border-indigo-200 transition-all overflow-hidden">
                  <div 
                    className="flex-1 p-6 flex items-center gap-6 cursor-pointer hover:bg-slate-50 transition-colors" 
                    onClick={() => { setNewTax(tax); setIsAdding(true); setViewMode('calculator'); }}
                  >
                    <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center font-black text-lg group-hover:bg-indigo-100 transition-colors">
                      {tax.year}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-800">{tax.year} 年度申報 (選用{tax.parameterYear || tax.year}參數)</p>
                      <p className="text-xs text-slate-400">總所得: ${res.totalIncome.toLocaleString()} / 課稅所得: ${res.netTaxableIncome.toLocaleString()}</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-8 pr-6">
                    <div className="text-right">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">應補(退)稅額</p>
                      <p className={`text-xl font-black ${res.finalTaxDue > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                        {res.finalTaxDue > 0 ? '+' : ''}${Math.round(res.finalTaxDue).toLocaleString()}
                      </p>
                    </div>
                    <button 
                      type="button"
                      onClick={(e) => handleDeleteTax(tax.id, String(tax.year), e)} 
                      className="p-3 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all"
                      title="刪除紀錄"
                    >
                      <Trash2 size={20} />
                    </button>
                  </div>
                </div>
              );
            })}
            {taxes.length === 0 && <p className="text-center py-20 text-slate-400 bg-slate-50 rounded-3xl border-2 border-dashed border-slate-100">尚無申報紀錄，請點擊上方按鈕開始計算或匯入。</p>}
          </div>
        </div>
      )}

      {(viewMode === 'calculator' || isAdding) && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm space-y-8">
              <div className="flex justify-between items-center">
                <h3 className="text-xl font-black text-slate-800">稅務試算表</h3>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <input type="checkbox" checked={newTax.isMarried} onChange={e => setNewTax({...newTax, isMarried: e.target.checked, filingMethod: e.target.checked ? 'joint' : undefined})} className="w-4 h-4 rounded text-indigo-600" />
                    <span className={newTax.isMarried ? "text-slate-800" : ""}>夫妻申報</span>
                  </div>
                  {newTax.isMarried && (
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">報稅方式</span>
                      <select className="bg-slate-50 p-2 rounded-xl text-xs font-bold ring-2 ring-indigo-500/20" value={newTax.filingMethod || 'joint'} onChange={e => setNewTax({...newTax, filingMethod: e.target.value as any})}>
                        <option value="joint">全部合併計稅</option>
                        <option value="salary_user_separate">本人薪資分開計稅</option>
                        <option value="salary_spouse_separate">配偶薪資分開計稅</option>
                      </select>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">所得年度</span>
                    <select className="bg-slate-50 p-2 rounded-xl text-xs font-bold" value={newTax.year} onChange={e => setNewTax({...newTax, year: Number(e.target.value)})}>
                      {[115, 114, 113, 112, 111, 110].map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">選用參數</span>
                    <select className="bg-slate-50 p-2 rounded-xl text-xs font-bold ring-2 ring-indigo-500/20" value={newTax.parameterYear || 113} onChange={e => setNewTax({...newTax, parameterYear: Number(e.target.value)})}>
                      {[115, 114, 113, 112, 111, 110].map(y => <option key={y} value={y}>{y}年度參數</option>)}
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-6">
                <section className="space-y-4">
                  <h4 className="text-xs font-black text-indigo-600 uppercase tracking-widest border-l-4 border-indigo-600 pl-3">所得來源 (年收入)</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <div className="flex justify-between items-end">
                        <label className="text-[10px] font-bold text-slate-400">本人薪資總額</label>
                        <button 
                          onClick={() => fetchSalaryFromRecords(newTax.parameterYear || newTax.year || 113)}
                          className="text-[10px] font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded transition-colors"
                          title="從薪資紀錄帶入"
                        >
                          帶入 {newTax.parameterYear || newTax.year || 113} 年薪資
                        </button>
                      </div>
                      <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newTax.salaryUser ?? 0} onChange={e => setNewTax({...newTax, salaryUser: Number(e.target.value)})} />
                    </div>
                    {newTax.isMarried && (
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400">配偶薪資總額</label>
                        <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newTax.salarySpouse ?? 0} onChange={e => setNewTax({...newTax, salarySpouse: Number(e.target.value)})} />
                      </div>
                    )}
                    <div className="space-y-1">
                      <div className="flex justify-between items-end">
                        <label className="text-[10px] font-bold text-slate-400">營利所得 (含股利 54C)</label>
                      </div>
                      <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newTax.profitIncome ?? 0} onChange={e => setNewTax({...newTax, profitIncome: Number(e.target.value)})} />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between items-end">
                        <label className="text-[10px] font-bold text-slate-400">利息所得 (金融機構)</label>
                        <button 
                          onClick={fetchInterestFromBanks}
                          className="text-[10px] font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded transition-colors"
                          title="帶入銀行預計年度利息"
                        >
                          帶入預計利息
                        </button>
                      </div>
                      <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newTax.interestIncome ?? 0} onChange={e => setNewTax({...newTax, interestIncome: Number(e.target.value)})} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400">其他所得 (租賃/執業/中獎等)</label>
                      <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newTax.otherIncome ?? 0} onChange={e => setNewTax({...newTax, otherIncome: Number(e.target.value)})} />
                    </div>
                  </div>
                </section>

                <section className="space-y-4">
                  <h4 className="text-xs font-black text-indigo-600 uppercase tracking-widest border-l-4 border-indigo-600 pl-3">免稅額與撫養</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400">一般免稅人數 (含本人/配偶/70歲以下)</label>
                      <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newTax.exemptionsCount ?? 0} onChange={e => setNewTax({...newTax, exemptionsCount: Number(e.target.value)})} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400">70歲以上扶養人數</label>
                      <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newTax.exemptionsSeniorCount ?? 0} onChange={e => setNewTax({...newTax, exemptionsSeniorCount: Number(e.target.value)})} />
                    </div>
                  </div>
                </section>

                <section className="space-y-4">
                  <h4 className="text-xs font-black text-indigo-600 uppercase tracking-widest border-l-4 border-indigo-600 pl-3">特別扣除與扺減</h4>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400">身障人數</label>
                      <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl text-center" value={newTax.disabilityCount ?? 0} onChange={e => setNewTax({...newTax, disabilityCount: Number(e.target.value)})} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400">幼兒人數</label>
                      <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl text-center" value={newTax.preschoolCount ?? 0} onChange={e => setNewTax({...newTax, preschoolCount: Number(e.target.value)})} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400">教育人數</label>
                      <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl text-center" value={newTax.educationCount ?? 0} onChange={e => setNewTax({...newTax, educationCount: Number(e.target.value)})} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400">長照人數</label>
                      <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl text-center" value={newTax.longTermCareCount ?? 0} onChange={e => setNewTax({...newTax, longTermCareCount: Number(e.target.value)})} />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400">列舉扣除額 (如保險、醫療、捐贈等)</label>
                      <div className="relative">
                        <input type="number" className={`w-full p-3 bg-slate-50 border rounded-xl ${currentResult.isItemized ? 'border-emerald-500 ring-2 ring-emerald-100' : ''}`} value={newTax.itemizedDeduction ?? 0} onChange={e => setNewTax({...newTax, itemizedDeduction: Number(e.target.value)})} />
                        {currentResult.isItemized && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded shadow-sm">已採用</span>}
                      </div>
                      <p className="text-[9px] text-slate-400 mt-1">
                        系統將自動比對標扣 (${currentResult.standardDeduction.toLocaleString()})，並套用較高者。
                      </p>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between items-end">
                        <label className="text-[10px] font-bold text-slate-400">扣繳稅額 (各項收入已扣)</label>
                        <button 
                          onClick={() => fetchWithholdingFromRecords(newTax.parameterYear || newTax.year || 113)}
                          className="text-[10px] font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded transition-colors"
                          title="從薪資紀錄帶入"
                        >
                          帶入 {newTax.parameterYear || newTax.year || 113} 年扣繳稅
                        </button>
                      </div>
                      <input type="number" className="w-full p-3 bg-slate-50 border rounded-xl" value={newTax.withholding ?? 0} onChange={e => setNewTax({...newTax, withholding: Number(e.target.value)})} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400">備註</label>
                      <input type="text" className="w-full p-3 bg-slate-50 border rounded-xl" value={newTax.note ?? ""} onChange={e => setNewTax({...newTax, note: e.target.value})} placeholder="例如：112年度申報結果" />
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="bg-indigo-600 p-8 rounded-3xl shadow-xl shadow-indigo-200 text-white space-y-6">
              <div>
                <p className="text-indigo-200 text-[10px] font-bold uppercase tracking-widest mb-1">預估應補 (退) 稅額</p>
                <h3 className="text-4xl font-black">
                  {currentResult.finalTaxDue > 0 ? '+' : ''}${Math.round(currentResult.finalTaxDue).toLocaleString()}
                </h3>
                <p className="mt-2 text-xs text-indigo-200 font-medium opacity-80">
                  {currentResult.finalTaxDue < 0 ? '恭喜！您預計可獲得稅務退還。' : '請預留稅款以備申報期繳納。'}
                </p>
              </div>

              <div className="space-y-3 pt-6 border-t border-indigo-400 text-xs">
                <div className="flex justify-between">
                  <span className="opacity-75">綜合所得總額</span>
                  <span className="font-bold">${currentResult.totalIncome.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-75">免稅額與扣除額</span>
                  <span className="font-bold">-${currentResult.totalDeductions.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-75">所得淨額</span>
                  <span className="font-bold">${currentResult.netTaxableIncome.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-75">適用稅率</span>
                  <span className="font-bold">{currentResult.applicableRate * 100}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-75">累進差額</span>
                  <span className="font-bold">${currentResult.progressiveAdjustment.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-75">應納稅額</span>
                  <span className="font-bold">${Math.round(currentResult.netTaxDue).toLocaleString()}</span>
                </div>
                <div className="flex justify-between border-t border-indigo-400 pt-2">
                  <span className="opacity-75">扣繳稅額</span>
                  <span className="font-bold">-${currentResult.withholding.toLocaleString()}</span>
                </div>
              </div>
            </div>

            <button 
              onClick={handleSaveTax}
              className="w-full py-4 bg-indigo-600 hover:bg-slate-700 text-white font-black rounded-2xl shadow-xl shadow-indigo-100 transition-all flex items-center justify-center gap-2"
            >
              <Save size={20} /> 儲存此筆紀錄
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const XHR_BENEFITS: Record<string, { ward: number, surgery: number, medical: number, dailySelect: number, accDevice: number }> = {
  "計畫一": { ward: 500, surgery: 27500, medical: 25000, dailySelect: 280, accDevice: 2000 },
  "計畫二": { ward: 1000, surgery: 35000, medical: 50000, dailySelect: 560, accDevice: 3000 },
  "計畫三": { ward: 1500, surgery: 40000, medical: 65000, dailySelect: 840, accDevice: 4000 },
  "計畫四": { ward: 2000, surgery: 45000, medical: 70000, dailySelect: 1120, accDevice: 5000 },
  "計畫五": { ward: 3000, surgery: 55000, medical: 120000, dailySelect: 1680, accDevice: 6000 },
  "計畫六": { ward: 4000, surgery: 65000, medical: 135000, dailySelect: 2240, accDevice: 7000 }
};

const XHR_MALE_RATES: number[][] = [
  [755, 1345, 1756, 2059, 3147, 3731], // 0-4
  [451, 802, 1047, 1226, 1876, 2224],  // 5-9
  [400, 714, 932, 1092, 1668, 1976],   // 10-14
  [414, 735, 959, 1125, 1719, 2038],   // 15-19
  [472, 840, 1096, 1284, 1965, 2328],  // 20-24
  [561, 1001, 1307, 1532, 2340, 2774], // 25-29
  [687, 1226, 1598, 1874, 2864, 3394], // 30-34
  [845, 1505, 1964, 2301, 3519, 4171], // 35-39
  [1038, 1848, 2413, 2828, 4324, 5126], // 40-44
  [1278, 2274, 2969, 3478, 5319, 6305], // 45-49
  [1567, 2789, 3641, 4268, 6524, 7733], // 50-54
  [1909, 3400, 4438, 5200, 7952, 9425], // 55-59
  [2249, 4005, 5227, 6127, 9366, 11102], // 60-64
  [2538, 4519, 5899, 6914, 10569, 12529], // 65-69
  [3012, 5365, 7002, 8206, 12547, 14872], // 70-74
  [3246, 5781, 7547, 8845, 13522, 16027]  // 75-80
];

const XHR_FEMALE_RATES: number[][] = [
  [674, 1200, 1567, 1835, 2805, 3326], // 0-4
  [466, 831, 1084, 1269, 1941, 2302],  // 5-9
  [607, 1081, 1413, 1655, 2531, 3000], // 10-14
  [898, 1599, 2085, 2445, 3738, 4431], // 15-19
  [1041, 1856, 2424, 2840, 4344, 5148], // 20-24
  [1119, 1991, 2598, 3045, 4654, 5518], // 25-29
  [1147, 2042, 2666, 3124, 4775, 5662], // 30-34
  [1151, 2048, 2674, 3134, 4791, 5678], // 35-39
  [1151, 2049, 2675, 3135, 4794, 5682], // 40-44
  [1171, 2086, 2721, 3189, 4876, 5780], // 45-49
  [1227, 2185, 2852, 3342, 5109, 6055], // 50-54
  [1328, 2367, 3091, 3621, 5535, 6561], // 55-59
  [1460, 2600, 3393, 3978, 6081, 7208], // 60-64
  [1927, 3433, 4480, 5251, 8028, 9516], // 65-69
  [3185, 5672, 7402, 8675, 13264, 15721], // 70-74
  [4984, 8874, 11582, 13575, 20754, 24600] // 75-80
];

const isPlanBased = (ins: any) => {
  const coverageStr = String(ins?.planCoverage || '').trim();
  const options = ins?.planOptions || [];
  const rateTableStr = ins?.rateTableJSON || '';
  
  const hasPlanInCoverage = coverageStr.includes('計畫') || coverageStr.includes('計劃') || /plan/i.test(coverageStr);
  const hasPlanInOptions = options.some((opt: string) => opt.includes('計畫') || opt.includes('計劃') || /plan/i.test(opt));
  const hasPlanInRateTable = rateTableStr.includes('計畫') || rateTableStr.includes('計劃') || /plan/i.test(rateTableStr);
  
  return hasPlanInCoverage || hasPlanInOptions || hasPlanInRateTable;
};

const normalizeName = (s: string) => {
  return String(s || '')
    .toLowerCase()
    .replace(/性/g, '')
    .replace(/[　\s\-_:\(\)]/g, '')
    .replace(/畫/g, '划')
    .replace(/划/g, '劃')
    .trim();
};

const getPlanNormalizedKey = (s: string) => {
  let str = String(s || '').toLowerCase()
    .replace(/[畫活]/g, '劃')
    .replace(/[　\s\-_:\(\)計畫別計劃別plan]/g, '')
    .trim();
  
  const chineseToNum: Record<string, string> = {
    '一': '1', '壹': '1',
    '二': '2', '貳': '2',
    '三': '3', '參': '3',
    '四': '4', '肆': '4',
    '五': '5', '伍': '5',
    '六': '6', '陸': '6',
    '七': '7', '柒': '7',
    '八': '8', '捌': '8',
    '九': '9', '玖': '9',
    '十': '10', '拾': '10'
  };
  
  for (const [cn, num] of Object.entries(chineseToNum)) {
    str = str.replace(new RegExp(cn, 'g'), num);
  }
  return str;
};

const extractNum = (str: string) => {
  const cnNums: Record<string, string> = { '一':'1', '二':'2', '三':'3', '四':'4', '五':'5', '六':'6', '七':'7', '八':'8', '九':'10' };
  let normalized = str;
  for (const [key, val] of Object.entries(cnNums)) {
    normalized = normalized.replace(new RegExp(key, 'g'), val);
  }
  const match = normalized.match(/\d+/);
  return match ? match[0] : null;
};

const isTermOrPlanMatch = (a: string, b: string) => {
  const normA = normalizeName(a);
  const normB = normalizeName(b);
  if (!normA || !normB) return false;
  
  if (normA === normB || normA.includes(normB) || normB.includes(normA)) return true;
  
  const numA = extractNum(normA);
  const numB = extractNum(normB);
  if (numA && numB && numA === numB) return true;
  
  const keyA = getPlanNormalizedKey(normA);
  const keyB = getPlanNormalizedKey(normB);
  if (keyA && keyB && (keyA === keyB || keyA.includes(keyB) || keyB.includes(keyA))) {
    return true;
  }
  
  return false;
};

const CircularProgress = ({ percent, colorClass, ringColorClass, label }: { percent: number, colorClass: string, ringColorClass: string, label: string }) => {
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, percent)) / 100) * circumference;
  
  return (
    <div className="flex flex-col items-center">
      <div className="relative w-20 h-20 flex items-center justify-center">
        <svg className="w-full h-full transform -rotate-90">
          <circle
            cx="40"
            cy="40"
            r={radius}
            className="stroke-slate-100"
            strokeWidth="6"
            fill="transparent"
          />
          <circle
            cx="40"
            cy="40"
            r={radius}
            className={`stroke-current ${colorClass}`}
            strokeWidth="6"
            fill="transparent"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
        </svg>
        <span className="absolute font-black text-slate-700 text-sm">{Math.round(percent)}%</span>
      </div>
      <span className="text-xs font-bold text-slate-400 mt-2">{label}</span>
    </div>
  );
};

const CoverageOverview = ({ insurances }: { insurances: Insurance[] }) => {
  const cancerItems: any[] = [];
  const medicalItems: any[] = [];
  const deathItems: any[] = [];

  insurances.forEach(ins => {
    const isXhr = normalizeName(ins.name).includes('xhr') || normalizeName(ins.name).includes('醫療費用');
    if (ins.name.includes('癌症') || ins.type?.includes('癌症') || ins.name.includes('XDC')) {
      cancerItems.push({ name: ins.name, coverage: ins.planCoverage || '50萬' });
    } else if (ins.name.includes('壽') || ins.type?.includes('壽') || ins.name.includes('FI4') || ins.type?.includes('身故')) {
      deathItems.push({ name: ins.name, coverage: ins.planCoverage || '10萬' });
    } else {
      medicalItems.push({ name: ins.name, coverage: ins.planCoverage || (isXhr ? '計畫五' : '無資訊') });
    }
  });

  const cancerPct = cancerItems.length > 0 ? 100 : 0;
  const medicalPct = medicalItems.length > 0 ? 100 : 0;
  const deathPct = deathItems.length > 0 ? 100 : 0;

  const getAmountStr = (item: any) => {
    return item.coverage || '無資訊';
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm flex flex-col">
          <CircularProgress percent={cancerPct} colorClass="text-rose-400" ringColorClass="border-rose-400" label="重度癌症" />
          <div className="mt-8 bg-rose-50/30 rounded-2xl p-4 flex-1">
            <ul className="space-y-2 text-sm text-slate-600 font-medium">
              {cancerItems.length > 0 ? cancerItems.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <div className="w-1 h-4 bg-rose-400 rounded-full shrink-0 mt-0.5"></div>
                  <span>{item.name} <span className="text-slate-400 ml-1">{getAmountStr(item)}</span></span>
                </li>
              )) : (
                <li className="text-slate-400 italic text-center py-4">尚無相關理賠項目</li>
              )}
            </ul>
          </div>
        </div>

        {/* Medical */}
        <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm flex flex-col">
          <CircularProgress percent={medicalPct} colorClass="text-sky-500" ringColorClass="border-sky-500" label="醫療" />
          <div className="mt-8 bg-sky-50/30 rounded-2xl p-4 flex-1">
            <ul className="space-y-2 text-sm text-slate-600 font-medium">
              {medicalItems.length > 0 ? medicalItems.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <div className="w-1 h-4 bg-sky-400 rounded-full shrink-0 mt-0.5"></div>
                  <span>{item.name} <span className="text-slate-400 ml-1">{getAmountStr(item)}</span></span>
                </li>
              )) : (
                <li className="text-slate-400 italic text-center py-4">尚無相關理賠項目</li>
              )}
            </ul>
          </div>
        </div>

        {/* Death */}
        <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm flex flex-col">
          <CircularProgress percent={deathPct} colorClass="text-emerald-500" ringColorClass="border-emerald-500" label="身故" />
          <div className="mt-8 bg-emerald-50/30 rounded-2xl p-4 flex-1">
            <ul className="space-y-2 text-sm text-slate-600 font-medium">
              {deathItems.length > 0 ? deathItems.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <div className="w-1 h-4 bg-emerald-400 rounded-full shrink-0 mt-0.5"></div>
                  <span>{item.name} <span className="text-slate-400 ml-1">{getAmountStr(item)}</span></span>
                </li>
              )) : (
                <li className="text-slate-400 italic text-center py-4">尚無相關理賠項目</li>
              )}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

const PlanSettingsForm = ({ insurance, onUpdate, currentAge, onGenerate, isGenerating }: any) => {
  const isPlanStyle = isPlanBased(insurance);
  const [localAge, setLocalAge] = useState<number>(insurance.planAge || currentAge);
  const [localGender, setLocalGender] = useState<string>(insurance.planGender || '');
  const [localTerm, setLocalTerm] = useState<string>(insurance.planTerm || '');
  const [localCoverage, setLocalCoverage] = useState<string>(insurance.planCoverage || '');

  useEffect(() => {
    if (insurance.id) {
      setLocalAge(insurance.planAge || currentAge);
      setLocalGender(insurance.planGender || '');
      setLocalTerm(insurance.planTerm || '');
      setLocalCoverage(insurance.planCoverage || '');
    }
  }, [insurance.id, currentAge]);

  const handleUpdateField = (field: string, value: any) => {
    onUpdate(insurance.id, { [field]: value });
  };

  const isFormValid = localAge && localGender && (isPlanStyle ? true : localTerm) && localCoverage;

  return (
    <div className="bg-slate-50 p-6 rounded-2xl mb-8">
      <h5 className="text-sm font-bold text-slate-500 mb-4 uppercase tracking-widest flex items-center justify-between">
        <span>目前方案設定 (填寫後自動儲存)</span>
        {!isFormValid && <span className="text-[10px] text-amber-600 animate-pulse bg-amber-100 px-2 py-0.5 rounded-lg font-black">請填寫所有欄位以產生額度表</span>}
      </h5>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div>
          <label className="text-xs font-bold text-slate-400 block mb-1">起保年齡</label>
          <input 
            type="number" 
            value={localAge} 
            onChange={(e) => setLocalAge(parseInt(e.target.value) || 0)}
            onBlur={() => handleUpdateField('planAge', localAge)}
            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-indigo-500 font-medium text-sm text-slate-700"
            placeholder="例: 32"
          />
        </div>
        <div>
          <label className="text-xs font-bold text-slate-400 block mb-1">性別</label>
          <select 
            value={localGender} 
            onChange={(e) => {
              const val = e.target.value;
              setLocalGender(val);
              handleUpdateField('planGender', val);
            }}
            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-indigo-500 font-medium text-sm text-slate-700"
          >
            <option value="">請選擇</option>
            <option value="男性">男性</option>
            <option value="女性">女性</option>
          </select>
        </div>
        {!isPlanStyle && (
          <div>
            <label className="text-xs font-bold text-slate-400 block mb-1">繳費年期</label>
            <input 
              type="text" 
              value={localTerm} 
              onChange={(e) => setLocalTerm(e.target.value)}
              onBlur={() => handleUpdateField('planTerm', localTerm)}
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-indigo-500 font-medium text-sm text-slate-700"
              placeholder="例: 20年期"
            />
          </div>
        )}
        <div>
          <label className="text-xs font-bold text-slate-400 block mb-1">保額 / 計畫別</label>
          {isPlanStyle && insurance.planOptions && insurance.planOptions.length > 0 ? (
            <select
              value={localCoverage}
              onChange={(e) => setLocalCoverage(e.target.value)}
              onBlur={() => handleUpdateField('planCoverage', localCoverage)}
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-indigo-500 font-medium text-sm text-slate-700 appearance-none"
            >
              <option value="" disabled>請選擇</option>
              {insurance.planOptions.map((opt: string, idx: number) => (
                <option key={idx} value={opt}>{opt}</option>
              ))}
            </select>
          ) : (
            <input 
              type="text" 
              value={localCoverage} 
              onChange={(e) => setLocalCoverage(e.target.value)}
              onBlur={() => handleUpdateField('planCoverage', localCoverage)}
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-indigo-500 font-medium text-sm text-slate-700"
              placeholder="例: 20萬 或 計畫5"
            />
          )}
        </div>
      </div>

      {insurance.planCalculatedPremium && (
        <div className="mt-6 bg-amber-50/50 border border-amber-100 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-col">
            <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider mb-0.5">當年度預估保費</span>
            <p className="text-xs text-amber-600 font-medium leading-relaxed">
              適用：【定期續約型費率】無繳費年限，隨年齡增長滾動調整。目前以現行年齡 {(insurance.planAge || currentAge)} 歲對應「{insurance.planCoverage || '計畫五'}」計算。
            </p>
          </div>
          <span className="text-lg font-black text-amber-600 shrink-0">{insurance.planCalculatedPremium}</span>
        </div>
      )}

      <div className="mt-6 flex justify-end">
        <button
          onClick={() => onGenerate(insurance.id)}
          disabled={!isFormValid || isGenerating}
          className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold px-6 py-2.5 rounded-xl transition-all shadow-sm flex items-center gap-2 text-sm"
        >
          {isGenerating ? '正在產生中...' : '重新分析計算此方案'}
        </button>
      </div>
    </div>
  );
};

const InsurancePage = ({ user, setDeleteTarget }: { user: User, setDeleteTarget: (target: any) => void }) => {
  const [insurances, setInsurances] = useState<Insurance[]>([]);
  const [premiums, setPremiums] = useState<InsurancePremium[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [newInsurance, setNewInsurance] = useState<Partial<Insurance>>({ name: '', provider: '', type: '' });
  
  const [isAIModalOpen, setIsAIModalOpen] = useState(false);
  const [aiFileDatas, setAiFileDatas] = useState<{ url: string, type: string, name: string }[]>([]);
  const [isAIProcessing, setIsAIProcessing] = useState(false);
  const [isGeneratingTable, setIsGeneratingTable] = useState(false);
  const [aiMode, setAiMode] = useState<'premium' | 'contract' | 'new_insurance'>('premium'); // New state for AI mode
  const [confirmClearId, setConfirmClearId] = useState<string | null>(null);
  const [isClearing, setIsClearing] = useState(false);

  // Coverage Analysis States
  const [selectedInsuranceId, setSelectedInsuranceId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'table' | 'overview' | 'detail' | 'combo'>('overview');
  const [chatMessage, setChatMessage] = useState('');
  const [isChatting, setIsChatting] = useState(false);
  const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'assistant', content: string }[]>([]);

  const BIRTHDAY = new Date('1988-09-27');
  const currentAge = useMemo(() => {
    const today = new Date();
    let age = today.getFullYear() - BIRTHDAY.getFullYear();
    const m = today.getMonth() - BIRTHDAY.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < BIRTHDAY.getDate())) {
      age--;
    }
    return age;
  }, []);

  const handleUpdatePlanInfo = async (id: string, updates: Partial<Insurance>) => {
    try {
      const ins = insurances.find(i => i.id === id);
      if (ins) {
        let finalUpdates = { ...updates };
        const current = { ...ins, ...updates };

        const isXHR = normalizeName(current.name).includes('xhr') || normalizeName(current.name).includes('醫療費用');
        const isPlanStyle = isPlanBased(current);

        if (isXHR) {
          // XHR Custom Precise Calculation
          const ageToUse = Number(current.planAge || currentAge || 37);
          const gender = String(current.planGender || '男性');
          const coverage = String(current.planCoverage || '計畫五');
          
          let bracketIdx = 0;
          if (ageToUse <= 4) bracketIdx = 0;
          else if (ageToUse <= 9) bracketIdx = 1;
          else if (ageToUse <= 14) bracketIdx = 2;
          else if (ageToUse <= 19) bracketIdx = 3;
          else if (ageToUse <= 24) bracketIdx = 4;
          else if (ageToUse <= 29) bracketIdx = 5;
          else if (ageToUse <= 34) bracketIdx = 6;
          else if (ageToUse <= 39) bracketIdx = 7;
          else if (ageToUse <= 44) bracketIdx = 8;
          else if (ageToUse <= 49) bracketIdx = 9;
          else if (ageToUse <= 54) bracketIdx = 10;
          else if (ageToUse <= 59) bracketIdx = 11;
          else if (ageToUse <= 64) bracketIdx = 12;
          else if (ageToUse <= 69) bracketIdx = 13;
          else if (ageToUse <= 74) bracketIdx = 14;
          else bracketIdx = 15;

          let planIdx = 4; // default to Plan 5 (計畫五)
          const matchPlan = coverage.match(/([一二三四五六]|\d+)/);
          if (matchPlan) {
            const numMap: Record<string, number> = { '一':1, '二':2, '三':3, '四':4, '五':5, '六':6 };
            const mVal = numMap[matchPlan[1]] || parseInt(matchPlan[1]) || 1;
            planIdx = Math.max(0, Math.min(5, mVal - 1));
          }

          const isFemale = gender.includes('女');
          const ratesTable = isFemale ? XHR_FEMALE_RATES : XHR_MALE_RATES;
          const rateBlock = ratesTable[bracketIdx] || ratesTable[7];
          const exactPremium = rateBlock[planIdx];

          finalUpdates.firstYearPremium = exactPremium;
          finalUpdates.planCalculatedPremium = `${exactPremium.toLocaleString()} 元`;

          // Predict level premium trend
          const trend = [];
          for (let i = 0; i < 55; i++) {
            const tempAge = ageToUse + i;
            if (tempAge > 85) break;
            let tempBracket = 0;
            if (tempAge <= 4) tempBracket = 0;
            else if (tempAge <= 9) tempBracket = 1;
            else if (tempAge <= 14) tempBracket = 2;
            else if (tempAge <= 19) tempBracket = 3;
            else if (tempAge <= 24) tempBracket = 4;
            else if (tempAge <= 29) tempBracket = 5;
            else if (tempAge <= 34) tempBracket = 6;
            else if (tempAge <= 39) tempBracket = 7;
            else if (tempAge <= 44) tempBracket = 8;
            else if (tempAge <= 49) tempBracket = 9;
            else if (tempAge <= 54) tempBracket = 10;
            else if (tempAge <= 59) tempBracket = 11;
            else if (tempAge <= 64) tempBracket = 12;
            else if (tempAge <= 69) tempBracket = 13;
            else if (tempAge <= 74) tempBracket = 14;
            else tempBracket = 15;

            const tempRateBlock = ratesTable[tempBracket] || ratesTable[7];
            trend.push({ age: tempAge, premium: tempRateBlock[planIdx] });
          }
          finalUpdates.premiumTrendJSON = JSON.stringify(trend);

          const planKey = ["計畫一", "計畫二", "計畫三", "計畫四", "計畫五", "計畫六"][planIdx];
          const benefits = XHR_BENEFITS[planKey] || XHR_BENEFITS["計畫五"];

          const calculatedTemplate = [
            {
              category: `每日病房費用保險金 (以${planKey}為準)`,
              items: [
                {
                  name: "每日病房費用限額",
                  amount: `${benefits.ward.toLocaleString()} 元`,
                  note: "入住加護或燒燙傷病房限額提高為原限額之三倍"
                },
                {
                  name: "加護病房/燒燙傷病房限額",
                  amount: `${(benefits.ward * 3).toLocaleString()} 元`,
                  note: "加護病房及燒燙傷病房每日病房費用保險金限額提高為原限額之三倍"
                }
              ]
            },
            {
              category: `醫療與手術費用保險金 (以${planKey}為準)`,
              items: [
                {
                  name: "住院醫療費用保險金限額 (雜費)",
                  amount: `${benefits.medical.toLocaleString()} 元`,
                  note: "住院31-60天增為2倍，61-90天增為3倍，91-180天增為4倍，181-365天增為5倍"
                },
                {
                  name: "每次手術費用保險金限額",
                  amount: `${benefits.surgery.toLocaleString()} 元`,
                  note: "每次手術最高給付金額 = 每次手術費用保險金限額 乘以 手術名稱百分率"
                },
                {
                  name: "每日保險日額 (日額選擇權)",
                  amount: `${benefits.dailySelect.toLocaleString()} 元`,
                  note: "被保險人得選擇申請每日費用或申請日額保險金"
                },
                {
                  name: "意外傷害輔助器裝設限額",
                  amount: `${benefits.accDevice.toLocaleString()} 元`,
                  note: "義齒、義肢、義眼、眼鏡、助聽器。限遭受意外事故，裝設以一次為限"
                }
              ]
            }
          ];

          finalUpdates.planCalculatedCoverage = JSON.stringify(calculatedTemplate);
        } else if (current.rateTableJSON && (current.planAge || currentAge) && current.planGender && current.planCoverage) {
          try {
            const rateTable = JSON.parse(current.rateTableJSON);
            const rateEntry: any = rateTable.find((r: any) => {
               const rGender = String(r.gender || '').trim().replace('性', '');
               const currGender = String(current.planGender || '').trim().replace('性', '');
               const isGenderMatch = !rGender || rGender === currGender || rGender.includes('不分') || currGender.includes('不分');
               
               const rTermStr = String(r.term || '').trim();
               const isPlanInTerm = rTermStr.includes('計畫') || rTermStr.includes('計劃');
               const currCovStr = String(current.planCoverage || '').trim();
               
               let isTermMatch = false;
               if (isPlanInTerm) {
                  isTermMatch = rTermStr.replace('計畫', '計劃') === currCovStr.replace('計畫', '計劃');
               } else {
                  const rTermMatch = rTermStr.match(/\d+/);
                  const rTermNum = rTermMatch ? rTermMatch[0] : null;
                  const currTermMatch = String(current.planTerm || '').match(/\d+/);
                  const currTermNum = currTermMatch ? currTermMatch[0] : null;
                  
                  if (!rTermNum) {
                     isTermMatch = true; // Rate table doesn't specify a numeric term, applies universally
                  } else {
                     isTermMatch = rTermNum === currTermNum;
                     if (!currTermNum) isTermMatch = true; // Fallback if user hasn't selected a term
                  }
               }
               
               // Support flat format (age in root) or compact format (age inside rates map/array)
               let hasAgeMatch = false;
               const planAgeNum = Number(current.planAge || currentAge);
               if (r.rates && !Array.isArray(r.rates)) {
                  const keys = Object.keys(r.rates);
                  if (keys.length > 0) {
                     let minDiff = 999;
                     for (const k of keys) {
                        let diff = 999;
                        if (k.includes('-')) {
                           const [minAge, maxAge] = k.split('-').map(Number);
                           if (planAgeNum >= minAge && planAgeNum <= maxAge) {
                              diff = 0;
                           } else {
                              diff = Math.min(Math.abs(planAgeNum - minAge), Math.abs(planAgeNum - maxAge));
                           }
                        } else {
                           diff = Math.abs(Number(k) - planAgeNum);
                        }
                        if (diff < minDiff) minDiff = diff;
                     }
                     hasAgeMatch = minDiff <= 10; // Allow finding closest within 10 years if AI skipped
                  }
               } else if (r.rates && Array.isArray(r.rates)) {
                  if (r.rates.length > 0) {
                     const minDiff = Math.min(...r.rates.map((rt:any) => Math.abs(Number(rt.age) - Number(current.planAge || currentAge))));
                     hasAgeMatch = minDiff <= 10;
                  }
               } else {
                  hasAgeMatch = Math.abs(Number(r.age) - Number(current.planAge || currentAge)) <= 10;
               }
               
               return isGenderMatch && isTermMatch && hasAgeMatch;
            });
            console.log("rateTableJSON:", current.rateTableJSON);
            console.log("Found rateEntry:", rateEntry, "for age", current.planAge || currentAge);
            
            if (rateEntry) {
              // Extract rate from either compact 'rates' map or flat fields
              let rawRate: string | number = 0;
              const planAgeNum = Number(current.planAge || currentAge);
              if (rateEntry.rates && !Array.isArray(rateEntry.rates)) {
                const keys = Object.keys(rateEntry.rates);
                if (keys.length > 0) {
                  let closestKey = keys.reduce((a, b) => {
                     let diffA = 999, diffB = 999;
                     if (a.includes('-')) {
                        const [minA, maxA] = a.split('-').map(Number);
                        diffA = (planAgeNum >= minA && planAgeNum <= maxA) ? 0 : Math.min(Math.abs(planAgeNum - minA), Math.abs(planAgeNum - maxA));
                     } else {
                        diffA = Math.abs(Number(a) - planAgeNum);
                     }
                     if (b.includes('-')) {
                        const [minB, maxB] = b.split('-').map(Number);
                        diffB = (planAgeNum >= minB && planAgeNum <= maxB) ? 0 : Math.min(Math.abs(planAgeNum - minB), Math.abs(planAgeNum - maxB));
                     } else {
                        diffB = Math.abs(Number(b) - planAgeNum);
                     }
                     return diffB < diffA ? b : a;
                  });
                  if (closestKey) rawRate = rateEntry.rates[closestKey];
                }
              } else if (rateEntry.rates && Array.isArray(rateEntry.rates)) {
                if (rateEntry.rates.length > 0) {
                  const ageObj = rateEntry.rates.reduce((a:any, b:any) => Math.abs(Number(b.age) - Number(current.planAge || currentAge)) < Math.abs(Number(a.age) - Number(current.planAge || currentAge)) ? b : a, rateEntry.rates[0]);
                  if (ageObj) rawRate = ageObj.rate || ageObj.premium || ageObj.amount || ageObj.price;
                }
              } else {
                rawRate = rateEntry.rate || rateEntry.premium || rateEntry.amount || rateEntry.price || 0;
              }
              // Handle string with commas e.g. "1,234"
              if (typeof rawRate === 'string') rawRate = rawRate.replace(/,/g, '').trim();
              const rate = Number(rawRate);
              let covValue = 0;
              const covStr = String(current.planCoverage).replace(/,/g, '').trim();
              if (covStr.includes('計畫') || covStr.includes('計畫別') || covStr.includes('計劃')) {
                 covValue = 1; // Basic plan logic, standard rates don't scale by default if it's plan-based
                 // Try to see if rate scales by plan number
                 const match = covStr.match(/([一二三四五六七八九十]|\d+)/);
                 if (match) {
                   const numMap: Record<string, number> = { '一':1, '二':2, '三':3, '四':4, '五':5, '六':6, '七':7, '八':8, '九':9, '十':10 };
                   covValue = numMap[match[1]] || parseInt(match[1]) || 1;
                 }
              } else if (covStr.includes('萬')) {
                 covValue = parseFloat(covStr) * 10000;
              } else {
                 covValue = parseFloat(covStr) || 0;
              }

              let premium = 0;
              const unit = current.rateUnit || '每千元';
              if (covStr.includes('計畫') || covStr.includes('計畫別') || covStr.includes('計劃')) {
                 // For plan-based policies, the rate table is usually per plan
                 const isRateAlreadyPerPlan = String(rateEntry.term || '').includes('計畫') || String(rateEntry.term || '').includes('計劃');
                 premium = isRateAlreadyPerPlan ? Math.round(rate) : Math.round(covValue * rate);
              } else if (unit.includes('每千元') || unit.includes('千元')) {
                 premium = Math.round((covValue / 1000) * rate);
              } else if (unit.includes('每萬元') || unit.includes('萬元') || unit.includes('每萬')) {
                 premium = Math.round((covValue / 10000) * rate);
              } else {
                 premium = Math.round(covValue * rate);
              }

              if (!isNaN(premium) && premium > 0) {
                 finalUpdates.firstYearPremium = premium;
                 finalUpdates.planCalculatedPremium = `${premium.toLocaleString()} 元`;
                 
                 // Predict level premium trend based on term
                 const termStr = String(current.planTerm || '');
                 const termMatch = termStr.match(/(\d+)/);
                 const terms = termMatch ? parseInt(termMatch[1]) : 1;
                 if (terms > 0) {
                    const trend = [];
                    if (terms <= 1 && rateEntry.rates && !Array.isArray(rateEntry.rates)) {
                      // Natural premium over 55 years
                      for(let i=0; i<55; i++) {
                        const tempAge = Number(current.planAge || currentAge) + i;
                        if (tempAge > 85) break; // Most 1YR end at ~80-85
                        let keys = Object.keys(rateEntry.rates);
                        if (keys.length > 0) {
                          let closestKey = keys.reduce((a, b) => {
                             let diffA = 999, diffB = 999;
                             if (a.includes('-')) {
                                const [minA, maxA] = a.split('-').map(Number);
                                diffA = (tempAge >= minA && tempAge <= maxA) ? 0 : Math.min(Math.abs(tempAge - minA), Math.abs(tempAge - maxA));
                             } else {
                                diffA = Math.abs(Number(a) - tempAge);
                             }
                             if (b.includes('-')) {
                                const [minB, maxB] = b.split('-').map(Number);
                                diffB = (tempAge >= minB && tempAge <= maxB) ? 0 : Math.min(Math.abs(tempAge - minB), Math.abs(tempAge - maxB));
                             } else {
                                diffB = Math.abs(Number(b) - tempAge);
                             }
                             return diffB < diffA ? b : a;
                          });
                          let rawRate = rateEntry.rates[closestKey];
                          if (typeof rawRate === 'string') rawRate = rawRate.replace(/,/g, '');
                          const currRate = Number(rawRate);
                          let tempPrem = 0;
                          if (covStr.includes('計畫') || covStr.includes('計畫別') || covStr.includes('計劃')) {
                             const isRateAlreadyPerPlan = String(rateEntry.term || '').includes('計畫') || String(rateEntry.term || '').includes('計劃');
                             tempPrem = isRateAlreadyPerPlan ? Math.round(currRate) : Math.round(covValue * currRate);
                          } else if (unit.includes('每千元') || unit.includes('千元')) {
                             tempPrem = Math.round((covValue / 1000) * currRate);
                          } else if (unit.includes('每萬元') || unit.includes('萬元') || unit.includes('每萬')) {
                             tempPrem = Math.round((covValue / 10000) * currRate);
                          } else {
                             tempPrem = Math.round(covValue * currRate);
                          }
                          trend.push({ age: tempAge, premium: tempPrem });
                        }
                      }
                    } else {
                      // Level premium
                      for(let i=0; i<terms; i++) {
                         trend.push({ age: Number(current.planAge || currentAge) + i, premium: premium });
                      }
                    }
                    finalUpdates.premiumTrendJSON = JSON.stringify(trend);
                 }
              }
            } else {
              finalUpdates.firstYearPremium = 0;
              if (!current.rateTableJSON || current.rateTableJSON === "[]" || current.rateTableJSON.length <= 10) {
                 finalUpdates.planCalculatedPremium = '欠缺費率表(請重新分析)';
              } else {
                 finalUpdates.planCalculatedPremium = '無對應費率(查無當年齡年期)';
              }
              finalUpdates.premiumTrendJSON = "[]";
            }
          } catch(err) {
            console.warn('Failed local premium calculation:', err);
          }
        }
        
        // Local coverage table calculation
        if (!isXHR && current.coverageTemplateJSON && current.planCoverage) {
          try {
            const template = JSON.parse(current.coverageTemplateJSON);
            const baseUnit = current.coverageBaseUnit || 1;
            
            let userCovValue = 1;
            const covStr = String(current.planCoverage).replace(/,/g, '');
            if (covStr.includes('計畫') || covStr.includes('計劃')) {
               const match = covStr.match(/([一二三四五六七八九十]|\d+)/);
               if (match) {
                 const numMap: Record<string, number> = { '一':1, '二':2, '三':3, '四':4, '五':5, '六':6, '七':7, '八':8, '九':9, '十':10 };
                 userCovValue = numMap[match[1]] || parseInt(match[1]) || 1;
               }
            } else if (covStr.includes('萬')) {
               userCovValue = parseFloat(covStr) * 10000;
            } else {
               userCovValue = parseFloat(covStr) || 1;
            }

            const ratio = userCovValue / baseUnit;

            const calculatedTemplate = template.map((cat: any) => ({
               category: cat.category,
               items: cat.items.map((item: any) => {
                  let finalAmount = item.amount;
                  if (item.scalable) {
                    finalAmount = Math.round(item.amount * ratio);
                  }
                  return {
                     name: item.name,
                     amount: `${finalAmount.toLocaleString()} 元`,
                     note: item.note
                  };
               })
            }));

            finalUpdates.planCalculatedCoverage = JSON.stringify(calculatedTemplate);
          } catch (err) {
            console.warn('Failed local coverage calculation:', err);
          }
        }

        await updateDoc(doc(db, 'insurances', id), finalUpdates);
      }
    } catch (e) {
      console.error(e);
      alert('更新方案設定失敗');
    }
  };

  const handleGenerateCoverageTable = async (insId: string) => {
    setIsGeneratingTable(true);
    try {
      const ins = insurances.find(i => i.id === insId);
      if (!ins) throw new Error("找不到保險資料");

      if (ins.rateTableJSON || ins.coverageTemplateJSON) {
        // Fast-path for DB-driven calculations
        await handleUpdatePlanInfo(insId, {});
        alert('專案試算完成 (精準計算模式)');
        setIsGeneratingTable(false);
        return;
      }

      const apiKey = getApiKey();
      if (!apiKey) {
        throw new Error("GEMINI_API_KEY is not configured.");
      }

      const prompt = `你是一個專業的保險理賠試算工程師。
使用以下 ${ins.provider} ${ins.name} 的保險條款數據與費率表(若有)：
${ins.analysisRaw || ins.coverageSummary}

使用者目前的方案設定如下：
- 起保年齡(投保時歲數)：${ins.planAge || currentAge || '未知'} 歲
- 性別：${ins.planGender || '未知'}
- 年期：${ins.planTerm || '未知'}
- 保額/單位/計畫別：${ins.planCoverage || '未知'}

請嚴格根據以上資訊，試算出此特定方案的首年保費、保費走勢以及各項理賠額度表，並回傳一份 JSON。

【極度重要的保費計算邏輯】：
1. 若數據中包含費率表，請依使用者的「起保年齡」、「性別」、「年期」找到第一年的費率。
2. 注意費率表的【單位】：
   如果是「元 / 每千元保險金額」（代表保額每1,000元，保費是該費率）：
   計算公式 = (保額數字 / 1000) * 費率。例如：保額1萬，就是 10 * 費率。保額20萬，就是 200 * 費率。
   如果是「元 / 萬元保險金額」：計算公式 = (保額數字 / 10000) * 費率。
3. 請產生「保費走勢陣列 (premiumTrend)」：從「起保年齡」開始，直到該「繳費年期」結束。例如：25年期，則產生 起保年齡 到 起保年齡+24歲 這 25 年間每年的保費。如果這是一年期附約且自然費率，請根據費率表計算每年遞增的保費；如果是平準費率（固定費率），代表每年保費都一樣。如果完全無法推算走勢，至少填入首年保費。

格式必須剛好是：
{
  "firstYearPremium": 0, // 請替換為真實試算首年保費 (純數字格式，例如 830)
  "premium": "0 元", // 請替換為真實試算保費 (格式化字串，例如 "830 元")
  "premiumTrend": [ // 保費走勢陣列，包含往後各年齡的保費數字 (若25年期則應有25筆)
    { "age": 32, "premium": 830 },
    { "age": 33, "premium": 830 }
  ],
  "coverageTable": [
    {
      "category": "住院 / 每次",
      "items": [
        { "name": "住院雜費", "amount": "120,000 元" },
        { "name": "住院手續費", "amount": "1,000 元", "note": "備註文字" }
      ]
    }
  ]
}

請只回傳 JSON，不要有任何其他文字。只接受剛好 JSON 開頭跟結尾。`;
      
      const ai = new GoogleGenAI({ apiKey });
      const response = await withRetry(() => ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt
      }));
      let text = response.text || "{}";
      if (text.includes(`\`\`\`json`)) {
        text = text.split(`\`\`\`json`)[1].split(`\`\`\``)[0];
      } else if (text.includes(`\`\`\``)) {
        text = text.split(`\`\`\``)[1].split(`\`\`\``)[0];
      }
      
      const parsed = JSON.parse(text);
      await updateDoc(doc(db, 'insurances', insId), {
        firstYearPremium: parsed.firstYearPremium || 0,
        premiumTrendJSON: JSON.stringify(parsed.premiumTrend || []),
        planCalculatedPremium: parsed.premium || "無資訊",
        planCalculatedCoverage: JSON.stringify(parsed.coverageTable || [])
      });
      alert('試算理賠額度表完成');
    } catch (e: any) {
      console.error(e);
      alert('試算失敗，請確認該保險已有契約分析資料且 API 正常');
    } finally {
      setIsGeneratingTable(false);
    }
  };

  const handleContractAnalysis = async () => {
    if (aiFileDatas.length === 0 || !selectedInsuranceId) {
      alert('請先選擇要分析的保險產品並上傳契約文件 (圖片或 PDF)');
      return;
    }
    setIsAIProcessing(true);
    try {
      const apiKey = getApiKey();
      const targetIns = insurances.find(i => i.id === selectedInsuranceId);
      const prompt = `你是一個專業的保險契約分析師。請分析這份「${targetIns?.provider} ${targetIns?.name}」的保險契約文件。
1. 請總結該保險的核心保障項目（例如：住院日額、特定手術、意外失能等）。
2. 請提取關鍵理賠額度，並以「最低基準單位」（例如 1萬保額 或 計畫一）為基礎，提取所有理賠項目與基準理賠金額放入 coverageTemplate 陣列 (金額必須為純數字 amount，不要帶單位字串)。若該項目會隨保額等倍數增加，請設 scalable: true；若為固定額度，則設 scalable: false。
3. 判斷並提供 coverageBaseUnit，代表上述的 coverageTemplate 是基於多大的保額數字建構的（例如以1萬為單位請填 10000）。若是計畫型(如計畫一為基準)，請填 1。
4. 判斷文件中是否有「計畫別」或「保障類別」（例如：["1萬", "2萬"] 或 ["計畫一", "計畫二"]），請以字串陣列回傳至 planOptions 欄位。
5. 【重要】文件內如果包含「總保費費率表」（例如：各年齡/性別的每千元保額保費），請務必將其整理成結構化的 JSON 陣列 (rateTable)。為避免字數過長，請使用以下精簡結構，將相同性別與年期的費率合併入 rates 物件 (key=年齡, value=費率數字)：
[{"gender": "男", "term": "30年期", "rates": {"0":139, "1":141, "32":199}}]
【極度重要】絕對不要省略任何一個年齡！請確實把表格中每一個年齡的數字都寫出來，如果沒寫出來後續系統將無法試算保費！如果您遇到 Token 限制也可以分段或至少將主要年齡層（例如 0, 5, 10, 15, ..., 65）完整寫出。同時附上費率單位 (rateUnit，如"每千元"或"每萬元")。
6. 將條款細節與免責條款放入 rawAnalysis 以供查考。

請回傳剛好一份 JSON 格式：
{
  "summary": "Markdown 格式的保障總結",
  "rawAnalysis": "詳細的條款與保障內容",
  "planOptions": ["10年期", "20年期"] 或 ["計畫一", "計畫二"] 或 ["1萬", "2萬"],
  "coverageBaseUnit": 10000,
  "coverageTemplate": [
    {
      "category": "醫療保障",
      "items": [
        { "name": "住院日額(最高)", "amount": 1000, "scalable": true, "note": "最高90天" },
        { "name": "救護車費用", "amount": 2000, "scalable": false, "note": "定額給付" }
      ]
    }
  ],
  "rateTable": [
    { "gender": "男性", "term": "30年期", "rates": { "32": 139, "33": 142 } }
  ],
  "rateUnit": "每千元"
}`;

      const fileParts = aiFileDatas.map(file => ({
        inlineData: { mimeType: file.type, data: file.url.split(',')[1] }
      }));

      let result;
      if (!apiKey) {
        result = await genericAiCall({
          contents: [{ 
            role: 'user', 
            parts: [
              ...fileParts,
              { text: prompt }
            ] 
          }],
          model: "gemini-3-flash-preview",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              rawAnalysis: { type: Type.STRING },
              planOptions: { type: Type.ARRAY, items: { type: Type.STRING } },
              coverageBaseUnit: { type: Type.NUMBER },
              coverageTemplate: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: { type: Type.STRING },
                    items: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          name: { type: Type.STRING },
                          amount: { type: Type.NUMBER },
                          scalable: { type: Type.BOOLEAN },
                          note: { type: Type.STRING }
                        }
                      }
                    }
                  }
                }
              },
              rateTable: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    gender: { type: Type.STRING },
                    term: { type: Type.STRING },
                    age: { type: Type.NUMBER },
                    rate: { type: Type.NUMBER }
                  }
                }
              },
              rateUnit: { type: Type.STRING }
            },
            required: ["summary", "rawAnalysis"]
          }
        });
      } else {
        const ai = new GoogleGenAI({ apiKey });
        const response = await withRetry(() => ai.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: {
            parts: [
              ...fileParts,
              { text: prompt }
            ]
          },
          config: { responseMimeType: "application/json" }
        }));
        let text = response.text || '{}';
        if (text.includes('```json')) {
          text = text.split('```json')[1].split('```')[0];
        } else if (text.includes('```')) {
          text = text.split('```')[1].split('```')[0];
        }
        result = JSON.parse(text.trim() || '{}');
      }

      if (result.summary) {
        let updateData: any = {
          coverageSummary: result.summary,
          analysisRaw: result.rawAnalysis,
          planOptions: result.planOptions || []
        };
        if (result.rateTable && result.rateTable.length > 0) {
           updateData.rateTableJSON = JSON.stringify(result.rateTable);
           updateData.rateUnit = result.rateUnit || '每千元';
        }
        if (result.coverageTemplate && result.coverageTemplate.length > 0) {
           updateData.coverageTemplateJSON = JSON.stringify(result.coverageTemplate);
           updateData.coverageBaseUnit = result.coverageBaseUnit || 1;
        }

        await updateDoc(doc(db, 'insurances', selectedInsuranceId), updateData);
        alert('保險契約分析完成！');
      }
      setIsAIModalOpen(false);
      setAiFileDatas([]);
    } catch (error: any) {
      console.error('AI Error:', error);
      alert(`保險契約分析失敗: ${error?.message || '未知錯誤'}`);
    } finally {
      setIsAIProcessing(false);
    }
  };

  const handleNewInsuranceAIProcess = async () => {
    if (aiFileDatas.length === 0) {
      alert('請上傳保險契約文件或截圖 (圖片或 PDF)');
      return;
    }
    setIsAIProcessing(true);
    try {
      const apiKey = getApiKey();
      const prompt = `你是一個專業的保險文件數據擷取工程師。
請分析使用者上傳的保險契約或建議書（圖片或 PDF），並盡可能提取以下資訊。
如果某些內容無法從圖中得知，請填空字元或空陣列。

請提取：
1. provider (字串，保險公司名稱，例如：全球人壽、遠雄人壽)
2. name (字串，保險商品名稱，例如：醫卡罩重大傷病定期健康保險)
3. type (字串，險種分類，只需根據內容判定是哪一類，例如：醫療險、重大傷病、癌症險、意外險、壽險、失能險)
4. summary (字串，Markdown 格式的保障總結)
5. rawAnalysis (字串，詳細的各項理賠額度數據)
6. planOptions (字串陣列，例如 ["計畫一", "計畫二", "計畫三"]，如果沒有選項則回傳空陣列)

回傳格式必須剛好是可解析的 JSON 格式：
{
  "provider": "保險公司名稱",
  "name": "保險名稱",
  "type": "險種",
  "summary": "...",
  "rawAnalysis": "...",
  "planOptions": []
}

請只回傳 JSON，不要有其他說明文字。`;

      const fileParts = aiFileDatas.map(file => ({
        inlineData: { mimeType: file.type, data: file.url.split(',')[1] }
      }));

      let result;
      if (!apiKey) {
        result = await genericAiCall({
          contents: [{ 
            role: 'user', 
            parts: [
              ...fileParts,
              { text: prompt }
            ] 
          }],
          model: "gemini-3-flash-preview",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              provider: { type: Type.STRING },
              name: { type: Type.STRING },
              type: { type: Type.STRING },
              summary: { type: Type.STRING },
              rawAnalysis: { type: Type.STRING },
              planOptions: { type: Type.ARRAY, items: { type: Type.STRING } }
            },
            required: ["provider", "name", "type"]
          }
        });
      } else {
        const ai = new GoogleGenAI({ apiKey });
        const response = await withRetry(() => ai.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: {
            parts: [
              ...fileParts,
              { text: prompt }
            ]
          },
          config: { responseMimeType: "application/json" }
        }));
        let text = response.text || '{}';
        if (text.includes('```json')) {
          text = text.split('```json')[1].split('```')[0];
        } else if (text.includes('```')) {
          text = text.split('```')[1].split('```')[0];
        }
        result = JSON.parse(text.trim() || '{}');
      }

      setNewInsurance({
        ...newInsurance,
        provider: result.provider || newInsurance.provider || '',
        name: result.name || newInsurance.name || '',
        type: result.type || newInsurance.type || '',
        coverageSummary: result.summary || '',
        analysisRaw: result.rawAnalysis || '',
        planOptions: result.planOptions || []
      });
      
      alert('自動帶入保險資料完成！請確認資料並填寫未完成項目。');
      setIsAIModalOpen(false);
      setAiFileDatas([]);
    } catch (error: any) {
      console.error('AI Error:', error);
      alert(`保險契約辨識失敗: ${error?.message || '未知錯誤'}`);
    } finally {
      setIsAIProcessing(false);
    }
  };

  const handleDeleteInsurance = async (insId: string, name: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (window.confirm(`確定要刪除保險「${name}」嗎？這個操作無法復原。`)) {
      try {
        await deleteDoc(doc(db, 'insurances', insId));
        if (selectedInsuranceId === insId) {
          setSelectedInsuranceId(null);
          setViewMode('overview');
        }
      } catch (err) {
        console.error(err);
        alert('刪除失敗');
      }
    }
  };

  const handleClearInsuranceAnalysis = async (insId: string) => {
    // Sequential confirmation for iFrame safety
    if (confirmClearId !== insId) {
      setConfirmClearId(insId);
      setTimeout(() => setConfirmClearId(null), 3000); // Reset after 3s
      return;
    }

    setIsClearing(true);
    setConfirmClearId(null);
    try {
      await updateDoc(doc(db, 'insurances', insId), {
        coverageSummary: deleteField(),
        analysisRaw: deleteField(),
        planOptions: deleteField(),
        planCalculatedPremium: deleteField(),
        planCalculatedCoverage: deleteField(),
        planAge: deleteField(),
        planGender: deleteField(),
        planTerm: deleteField(),
        planCoverage: deleteField()
      });
      console.log('Analysis cleared for:', insId);
    } catch (e) {
      console.error(e);
    } finally {
      setIsClearing(false);
    }
  };

  const handleChat = async () => {
    if (!chatMessage || !selectedInsuranceId) return;
    const targetIns = insurances.find(i => i.id === selectedInsuranceId);
    if (!targetIns?.coverageSummary) {
      alert('請先進行 AI 契約分析，才能詢問理賠項目。');
      return;
    }

    const newHistory = [...chatHistory, { role: 'user' as const, content: chatMessage }];
    setChatHistory(newHistory);
    setChatMessage('');
    setIsChatting(true);

    try {
      const apiKey = getApiKey();
      const prompt = `你是精通保險理賠的助手。根據以下保險契約分析結果與使用者的專屬方案設定，回答使用者的問題。
保險產品：${targetIns.provider} ${targetIns.name}

【此使用者的專屬方案設定】
- 起保年齡：${targetIns.planAge || currentAge || '未知'} 歲
- 性別：${targetIns.planGender || '未知'}
- 年期：${targetIns.planTerm || '未知'}
- 保額/單位/計畫別：${targetIns.planCoverage || '未知'}
- 首年保費：${targetIns.firstYearPremium || '未知'} 元

【契約摘要】：
${targetIns.coverageSummary}

【詳細數據與費率表】：
${targetIns.analysisRaw}

使用者問題：${chatMessage}
請以專業、親切且易懂的方式回答，並明確指出理賠條件（如果已知）。如果資訊不足，請禮貌說明。
若使用者問到保費，請務必先參考他的專屬方案設定與詳細費率表來回答，如果單位是「每千元」別忘了要做數學換算 (保額除以1000乘上費率)。
【重要排版要求】：
1. 務必使用 Markdown 格式（標題、清單、粗體）。
2. 每段文字不要太長，請**適當分段落**，段落與段落之間要空行。
3. 關鍵數字或重點請使用粗體標示或條列式整理，讓人一眼就能看懂。`;

      let answer;
      if (!apiKey) {
        const result = await genericAiCall({
          prompt,
          model: "gemini-3-flash-preview"
        });
        answer = result.text;
      } else {
        const ai = new GoogleGenAI({ apiKey });
        const res = await withRetry(() => ai.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: { parts: [{ text: prompt }] }
        }));
        answer = res.text;
      }

      setChatHistory([...newHistory, { role: 'assistant', content: answer || '分析失敗' }]);
    } catch (error) {
      console.error('Chat Error:', error);
      alert('諮詢失敗');
    } finally {
      setIsChatting(false);
    }
  };

  useEffect(() => {
    const targetUids = getAppTargetUids(user);
    const unsubIns = onSnapshot(collection(db, 'insurances'), (snapshot) => {
      const data = snapshot.docs
        .map(doc => ({ ...doc.data(), id: doc.id } as Insurance))
        .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid))
        .sort((a,b) => (a.order ?? 0) - (b.order ?? 0));
      setInsurances(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'insurances');
    });

    const unsubPre = onSnapshot(collection(db, 'insurancePremiums'), (snapshot) => {
      const data = snapshot.docs
        .map(doc => ({ ...doc.data(), id: doc.id } as InsurancePremium))
        .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid));
      setPremiums(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'insurancePremiums');
    });

    return () => { unsubIns(); unsubPre(); };
  }, [user.uid]);

  const handleAdd = async () => {
    try {
      await addDoc(collection(db, 'insurances'), { ...newInsurance, uid: user.uid, order: insurances.length });
      setIsAdding(false);
      setNewInsurance({ name: '', provider: '', type: '' });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'insurances');
    }
  };

  const handleAIProcess = async () => {
    if (aiFileDatas.length === 0) return;
    setIsAIProcessing(true);
    try {
      const apiKey = getApiKey();
      const prompt = `你是一個專業的保險精算數據分析師。請分析這份「保險費率對照表」文件 (圖片或 PDF)。
這是一個結構化表格：橫列（Row）通常是「年齡」，縱欄（Column）則是不同的「保險產品」。
請精確提取每個年齡對應到的各個保險產品金額。

系統現有的保險清單：${insurances.map(i => `${i.provider}${i.name} (ID: ${i.id})`).join(', ')}

請嚴格按照以下 JSON 格式回傳：
{
  "premiums": [
    { "age": 數字, "insuranceId": "對應的保險ID", "premium": 數字 }
  ],
  "newInsurances": [
    { "provider": "公司名", "name": "保險全名", "type": "險種" }
  ]
}
注意：如果產品名稱在系統清單中找不到，請放入 newInsurances 以便新增。`;

      const fileParts = aiFileDatas.map(file => ({
        inlineData: { mimeType: file.type, data: file.url.split(',')[1] }
      }));

      let result;
      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          premiums: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                age: { type: Type.NUMBER },
                insuranceId: { type: Type.STRING },
                premium: { type: Type.NUMBER }
              },
              required: ["age", "insuranceId", "premium"]
            }
          },
          newInsurances: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                provider: { type: Type.STRING },
                name: { type: Type.STRING },
                type: { type: Type.STRING }
              }
            }
          }
        }
      };

      if (!apiKey) {
        result = await genericAiCall({
          contents: [{
            role: 'user',
            parts: [
              ...fileParts,
              { text: prompt }
            ]
          }],
          model: "gemini-3-flash-preview",
          responseSchema
        });
      } else {
        const ai = new GoogleGenAI({ apiKey });
        const res = await withRetry(() => ai.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: {
            parts: [
              ...fileParts,
              { text: prompt }
            ]
          },
          config: { 
            responseMimeType: "application/json",
            responseSchema
          }
        }));
        result = JSON.parse(res.text || '{}');
      }
      
      if (result.newInsurances && Array.isArray(result.newInsurances)) {
        for (const ins of result.newInsurances) {
          await addDoc(collection(db, 'insurances'), { ...ins, uid: user.uid, order: insurances.length });
        }
      }

      if (result.premiums && Array.isArray(result.premiums)) {
        for (const pre of result.premiums) {
          const existing = premiums.find(p => p.insuranceId === pre.insuranceId && p.age === pre.age);
          if (existing) {
            await updateDoc(doc(db, 'insurancePremiums', existing.id), { premium: pre.premium });
          } else if (pre.insuranceId && pre.age) {
            await addDoc(collection(db, 'insurancePremiums'), { ...pre, uid: user.uid });
          }
        }
      }

      alert('AI 保費辨識匯入完成！');
      setIsAIModalOpen(false);
      setAiFileDatas([]);
    } catch (error: any) {
      console.error('AI Error:', error);
      alert(`AI 辨識失敗: ${error?.message || '未知錯誤'}`);
    } finally {
      setIsAIProcessing(false);
    }
  };

  const ages = useMemo(() => {
    const list = Array.from(new Set(premiums.map(p => p.age))).sort((a,b) => a - b);
    if (list.length === 0) return Array.from({length: 30}, (_, i) => i + 30);
    return list;
  }, [premiums]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-100 rounded-xl flex items-center justify-center text-indigo-600">
            <ShieldCheck size={24} />
          </div>
          <div>
            <h2 className="text-3xl font-black text-slate-800 tracking-tight">保險管理</h2>
            <p className="text-base text-slate-500 font-medium">
              目前年齡: <span className="font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-lg">{currentAge} 歲</span> <span className="text-slate-300 mx-1">|</span> 1988/09/27
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <div className="flex bg-slate-100 p-1.5 rounded-2xl overflow-x-auto custom-scrollbar">
            <button 
              onClick={() => setViewMode('overview')} 
              className={`px-6 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${viewMode === 'overview' ? 'bg-white shadow-md text-indigo-600' : 'text-slate-500 hover:text-slate-700'}`}
            >
              保障分析
            </button>
            <button 
              onClick={() => setViewMode('combo')} 
              className={`px-6 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${viewMode === 'combo' ? 'bg-white shadow-md text-indigo-600' : 'text-slate-500 hover:text-slate-700'}`}
            >
              方案設定
            </button>
            <button 
              onClick={() => setViewMode('detail')} 
              className={`px-6 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${viewMode === 'detail' ? 'bg-white shadow-md text-indigo-600' : 'text-slate-500 hover:text-slate-700'}`}
            >
              單筆檢視
            </button>
            <button 
              onClick={() => setViewMode('table')} 
              className={`px-6 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${viewMode === 'table' ? 'bg-white shadow-md text-indigo-600' : 'text-slate-500 hover:text-slate-700'}`}
            >
              費率對照
            </button>
          </div>
          <button onClick={() => setIsAdding(true)} className="flex items-center gap-2 bg-indigo-600 text-white px-6 py-2.5 rounded-2xl hover:bg-indigo-700 shadow-xl shadow-indigo-100 transition-all font-bold text-sm">
            <Plus size={20} /> 新增保險
          </button>
        </div>
      </div>

      {isAdding && (
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="bg-white p-8 rounded-[2rem] shadow-xl border border-indigo-100 space-y-6">
          <div className="flex justify-between items-center">
            <h3 className="text-xl font-bold text-slate-800">新增保險產品</h3>
            <button 
              onClick={() => { setAiMode('new_insurance'); setIsAIModalOpen(true); }}
              className="flex items-center gap-2 bg-emerald-50 text-emerald-600 px-4 py-2 rounded-xl hover:bg-emerald-100 transition-colors font-bold text-sm border border-emerald-100"
            >
              <FileSearch size={16} /> AI 分析契約帶入
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-widest px-1">保險公司</label>
              <input type="text" placeholder="如: 全球人壽" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:border-indigo-500 transition-all font-medium text-base" value={newInsurance.provider ?? ""} onChange={e => setNewInsurance({...newInsurance, provider: e.target.value})} />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-widest px-1">保險名稱</label>
              <input type="text" placeholder="如: XHR" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:border-indigo-500 transition-all font-medium text-base" value={newInsurance.name ?? ""} onChange={e => setNewInsurance({...newInsurance, name: e.target.value})} />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-widest px-1">險種</label>
              <input type="text" placeholder="如: 醫療險" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:border-indigo-500 transition-all font-medium text-base" value={newInsurance.type ?? ""} onChange={e => setNewInsurance({...newInsurance, type: e.target.value})} />
            </div>
          </div>
          {newInsurance.coverageSummary && (
            <div className="bg-emerald-50 text-emerald-700 px-4 py-3 rounded-xl flex items-center gap-2 text-sm font-medium border border-emerald-100">
              <Sparkles size={16} /> 
              已自動寫入理賠試算所需的隱藏合約資料 ({newInsurance.planOptions?.length ? `找到 ${newInsurance.planOptions.length} 個計畫別選項` : '基本理賠數據帶入'})
            </div>
          )}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
             <button onClick={() => setIsAdding(false)} className="px-6 py-3 text-slate-600 hover:bg-slate-100 rounded-xl font-bold transition-all">取消</button>
             <button onClick={handleAdd} className="bg-indigo-600 text-white px-10 py-3 rounded-xl font-bold hover:bg-indigo-700 shadow-lg shadow-indigo-100 transition-all">儲存產品</button>
          </div>
        </motion.div>
      )}

      {viewMode === 'table' ? (
        <PremiumTrendOverview insurances={insurances} currentAge={currentAge} />
      ) : viewMode === 'combo' ? (
        <ComboSettingsPlan 
          insurances={insurances} 
          currentAge={currentAge} 
          onGenerate={handleGenerateCoverageTable} 
          onUpdate={handleUpdatePlanInfo}
        />
      ) : viewMode === 'overview' ? (
        <CoverageOverview insurances={insurances} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-4">
            <h3 className="text-xs font-bold text-slate-400 px-1 uppercase tracking-widest">選擇保險產品進行分析</h3>
            <div className="space-y-3">
              {insurances.map(ins => (
                <div key={ins.id} className="relative group">
                  <button 
                    onClick={() => setSelectedInsuranceId(ins.id)}
                    className={`w-full p-6 rounded-[1.5rem] border text-left transition-all relative overflow-hidden ${selectedInsuranceId === ins.id ? 'border-indigo-500 bg-indigo-50 shadow-lg ring-2 ring-indigo-100 scale-[1.02]' : 'border-slate-200 bg-white hover:border-indigo-200 hover:shadow-md'}`}
                  >
                    <div className="flex justify-between items-start pr-8">
                      <div>
                        <span className="text-[10px] font-black text-slate-400 block uppercase tracking-widest mb-1">{ins.provider}</span>
                        <h4 className={`text-lg font-black leading-tight transition-colors ${selectedInsuranceId === ins.id ? 'text-indigo-900' : 'text-slate-800'}`}>{ins.name}</h4>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full mt-3 inline-block transition-colors ${selectedInsuranceId === ins.id ? 'bg-indigo-200 text-indigo-700' : 'bg-slate-100 text-slate-500'}`}>{ins.type}</span>
                      </div>
                      {ins.coverageSummary && (
                        <div className="w-8 h-8 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center shadow-sm shrink-0">
                          <Check size={18} />
                        </div>
                      )}
                    </div>
                  </button>
                  <button 
                    onClick={(e) => handleDeleteInsurance(ins.id, ins.name, e)}
                    className="absolute top-4 right-4 p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all opacity-0 group-hover:opacity-100"
                    title="刪除保險"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8">
            {!selectedInsuranceId ? (
              <div className="h-[600px] flex flex-col items-center justify-center bg-slate-50 rounded-[2.5rem] border-2 border-dashed border-slate-200">
                <div className="w-24 h-24 bg-white rounded-[2rem] shadow-sm flex items-center justify-center text-slate-200 mb-6">
                  <ShieldCheck size={48} />
                </div>
                <p className="text-xl font-black text-slate-400">請從左側選擇保險產品</p>
                <p className="text-sm text-slate-400 mt-2">以查看保障內容與 AI 精準分析</p>
              </div>
            ) : (
              <div className="bg-white rounded-[2.5rem] border border-slate-200 shadow-sm overflow-hidden flex flex-col h-[800px] transition-all">
                <div className="p-8 bg-slate-50/50 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                  <div>
                    <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-1 block">保險產品詳情</span>
                    <h3 className="text-2xl font-black text-slate-800 tracking-tight">
                      {insurances.find(i => i.id === selectedInsuranceId)?.provider} {insurances.find(i => i.id === selectedInsuranceId)?.name}
                    </h3>
                    <p className="text-sm text-slate-500 font-bold mt-1 inline-flex items-center gap-1">
                      <Sparkles size={14} className="text-indigo-400" />
                      保障項目與理賠諮詢分析
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {insurances.find(i => i.id === selectedInsuranceId)?.coverageSummary && (
                      <button 
                        onClick={() => handleClearInsuranceAnalysis(selectedInsuranceId)}
                        disabled={isClearing}
                        className={`flex items-center gap-2 px-6 py-3 rounded-2xl transition-all font-bold text-sm shadow-sm scale-100 active:scale-95 ${confirmClearId === selectedInsuranceId ? 'bg-rose-500 text-white animate-pulse' : 'bg-slate-100 text-slate-500 hover:bg-rose-50 hover:text-rose-600'}`}
                        title="清除分析結果"
                      >
                        {isClearing ? <Loader2 size={18} className="animate-spin" /> : <RotateCcw size={18} />}
                        {confirmClearId === selectedInsuranceId ? '確定清除？' : '清除分析'}
                      </button>
                    )}
                    <button 
                      onClick={() => { setAiMode('contract'); setIsAIModalOpen(true); }}
                      className="flex items-center gap-2 bg-indigo-600 text-white px-6 py-3 rounded-2xl hover:bg-indigo-700 transition-all font-bold text-sm shadow-xl shadow-indigo-100 active:scale-95"
                    >
                      <FileSearch size={20} /> AI 分析契約
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-10 space-y-10 custom-scrollbar">
                  {insurances.find(i => i.id === selectedInsuranceId)?.coverageSummary ? (
                    <>
                      <div className="bg-white p-8 rounded-[2rem] border-2 border-indigo-50 shadow-sm relative group overflow-hidden">
                        <div className="absolute top-0 right-0 p-6 opacity-5 group-hover:opacity-10 transition-opacity">
                          <ShieldCheck size={120} />
                        </div>
                        <div className="relative">
                          <div className="flex items-center gap-3 mb-6">
                            <div className="w-10 h-10 bg-indigo-600 text-white rounded-xl flex items-center justify-center font-black">AI</div>
                            <span className="text-base font-black text-slate-800 uppercase tracking-widest">保障摘要報告</span>
                          </div>
                          <div className="text-slate-700 leading-relaxed [&>p]:mb-4 last:[&>p]:mb-0 [&>ul]:list-disc [&>ul]:pl-5 [&>ul]:mb-6 [&>ul>li]:mb-2 [&>h1]:text-2xl [&>h1]:font-black [&>h1]:text-slate-900 [&>h1]:mb-4 [&>h2]:text-xl [&>h2]:font-bold [&>h2]:text-slate-800 [&>h2]:mb-4 [&>h2]:mt-6 [&>h3]:text-lg [&>h3]:font-bold [&>h3]:text-slate-800 [&>h3]:mb-3 [&>h3]:mt-4 [&>h4]:text-md [&>h4]:font-bold [&>h4]:mb-2 [&>ol]:list-decimal [&>ol]:pl-5 [&>ol]:mb-6 [&>ol>li]:mb-2 break-words [&>p>strong]:text-indigo-600 [&>li>strong]:text-indigo-600">
                            <Markdown>
                              {insurances.find(i => i.id === selectedInsuranceId)?.coverageSummary || ''}
                            </Markdown>
                          </div>
                        </div>
                      </div>

                      <div className="bg-white p-8 rounded-[2rem] border border-slate-200 shadow-sm relative group overflow-hidden">
                        <div className="flex items-center justify-between mb-6">
                          <h4 className="text-lg font-black text-slate-800 flex items-center gap-2">
                            <ShieldCheck className="text-indigo-600" />
                            專屬方案理賠額度表
                          </h4>
                        </div>
                        
                        <PlanSettingsForm
                          insurance={insurances.find(i => i.id === selectedInsuranceId)}
                          onUpdate={handleUpdatePlanInfo}
                          currentAge={currentAge}
                          onGenerate={handleGenerateCoverageTable}
                          isGenerating={isGeneratingTable}
                        />

                        {(() => {
                          const ins = insurances.find(i => i.id === selectedInsuranceId);
                          if (!ins?.planCalculatedCoverage) return null;
                          try {
                            const parsed = JSON.parse(ins.planCalculatedCoverage);
                            if (!Array.isArray(parsed)) return null;
                            return (
                              <div className="space-y-6">
                                {parsed.map((cat: any, i: number) => (
                                  <div key={i} className="border border-slate-200 rounded-2xl overflow-hidden">
                                    <div className="bg-slate-800 text-white font-bold px-5 py-3 tracking-wide">
                                      {cat.category}
                                    </div>
                                    <div className="divide-y divide-slate-100">
                                      {Array.isArray(cat.items) && cat.items.map((item: any, j: number) => (
                                        <div key={j} className="p-5 flex justify-between items-center bg-white hover:bg-slate-50 transition-colors">
                                          <div className="flex-1">
                                            <div className="font-bold text-slate-700">{item.name}</div>
                                            {item.note && <div className="text-xs text-slate-400 mt-1">{item.note}</div>}
                                          </div>
                                          <div className="font-black text-indigo-600 text-lg">
                                            {item.amount}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            );
                          } catch (err) {
                            return null;
                          }
                        })()}
                      </div>

                      <div className="space-y-6 pt-6">
                        <div className="flex items-center gap-4 mb-2">
                           <div className="h-px bg-slate-100 flex-1"></div>
                           <h4 className="text-xs font-black text-slate-300 uppercase tracking-[0.2em] flex items-center gap-2">
                             互動諮詢
                           </h4>
                           <div className="h-px bg-slate-100 flex-1"></div>
                        </div>
                        <div className="space-y-4">
                          {chatHistory.map((msg, idx) => (
                            <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                              <div className={`max-w-[90%] md:max-w-[75%] p-5 rounded-[1.5rem] text-base leading-relaxed font-medium ${msg.role === 'user' ? 'bg-indigo-600 text-white rounded-tr-none shadow-lg' : 'bg-slate-100 text-slate-800 rounded-tl-none border border-slate-200'} [&>p]:mb-4 last:[&>p]:mb-0 [&>ul]:list-disc [&>ul]:pl-5 [&>ul]:mb-4 [&>h3]:text-lg [&>h3]:font-bold [&>h3]:mb-2 [&>h4]:text-md [&>h4]:font-bold [&>h4]:mb-2 [&>ol]:list-decimal [&>ol]:pl-5 [&>ol]:mb-4 break-words`}>
                                <Markdown>
                                  {msg.content}
                                </Markdown>
                              </div>
                            </div>
                          ))}
                          {isChatting && (
                            <div className="flex justify-start">
                              <div className="bg-indigo-50/50 p-5 rounded-[1.5rem] rounded-tl-none flex items-center gap-3 text-indigo-600 font-bold text-sm border border-indigo-100">
                                <Loader2 className="animate-spin" size={18} /> AI 正在分析契約中的理賠條款...
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center p-12 text-center space-y-6">
                      <div className="w-24 h-24 bg-indigo-50 rounded-[2.5rem] flex items-center justify-center text-indigo-300 animate-pulse">
                        <FileSearch size={48} />
                      </div>
                      <div>
                        <p className="text-2xl font-black text-slate-800 tracking-tight">尚未進行契約 AI 分析</p>
                        <p className="text-base text-slate-400 max-w-sm mt-3 mx-auto leading-relaxed">
                          請點擊右上角「AI 分析契約」，上傳契約理賠表截圖後即可查看保障摘要，並直接詢問 AI 關於該契約的理賠問題。
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {insurances.find(i => i.id === selectedInsuranceId)?.coverageSummary && (
                  <div className="p-8 border-t border-slate-100 bg-slate-50/50">
                    <div className="relative group">
                      <input 
                        type="text" 
                        placeholder="在此輸入您的理賠疑問，例如：意外住院 5 天可以理賠多少？" 
                        className="w-full pl-6 pr-16 py-4 bg-white border-2 border-slate-200 rounded-[1.5rem] outline-none focus:border-indigo-500 shadow-sm transition-all text-base font-medium placeholder:text-slate-300"
                        value={chatMessage}
                        onChange={e => setChatMessage(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleChat()}
                      />
                      <button 
                        onClick={handleChat}
                        disabled={!chatMessage || isChatting}
                        className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-indigo-600 text-white rounded-xl flex items-center justify-center hover:bg-indigo-700 disabled:bg-slate-300 transition-all shadow-lg active:scale-95"
                      >
                        <ChevronRight size={24} />
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-3 text-center font-bold uppercase tracking-widest opacity-50">保險理賠僅供參考，實際請以保險公司合約規範為準</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <AnimatePresence>
        {isAIModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col">
              <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-emerald-50/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-emerald-100 rounded-2xl flex items-center justify-center text-emerald-600">
                    {aiMode === 'premium' ? <ShieldCheck size={24} /> : <FileSearch size={24} />}
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-slate-800">{aiMode === 'premium' ? 'AI 保費智慧辨識' : aiMode === 'contract' ? 'AI 契約內容分析' : 'AI 新增產品助理'}</h3>
                    <p className="text-xs text-slate-500 font-medium">{aiMode === 'premium' ? '上傳各年齡保費表' : aiMode === 'contract' ? '分析詳細理賠項目與額度' : '上傳契約自動帶入產品資訊與理賠內容'}</p>
                  </div>
                </div>
                <button onClick={() => setIsAIModalOpen(false)} className="p-2 text-slate-400 hover:bg-slate-100 rounded-full transition-colors"><X size={20} /></button>
              </div>
              <div className="p-8">
                {aiFileDatas.length === 0 ? (
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-3xl p-12 hover:border-emerald-300 hover:bg-emerald-50/30 transition-all cursor-pointer group">
                    <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-300 group-hover:bg-emerald-100 group-hover:text-emerald-500 transition-colors mb-4">
                      <FileUp size={32} />
                    </div>
                    <p className="text-slate-600 font-bold">{aiMode === 'premium' ? '上傳費率對照表 (圖片或 PDF，可複選)' : '上傳契約理賠細項 (圖片或 PDF，可複選)'}</p>
                    <p className="text-xs text-slate-400 mt-2 text-center">
                      {aiMode === 'premium' ? '請確保文件包含「年齡」與保費數據' : '請上傳顯示保障項目、額度或給付條件的文件'}
                    </p>
                    <input type="file" multiple className="hidden" accept="image/*,application/pdf" onChange={async e => {
                      const files = Array.from(e.target.files || []);
                      const newDatas: any[] = [];
                      for (const file of files) {
                        const r = new FileReader();
                        const result = await new Promise((resolve) => {
                          r.onloadend = () => resolve(r.result);
                          r.readAsDataURL(file);
                        });
                        newDatas.push({ url: result as string, type: file.type, name: file.name });
                      }
                      setAiFileDatas(prev => [...prev, ...newDatas]);
                    }} />
                  </label>
                ) : (
                  <div className="space-y-4">
                    <div className="flex gap-4 overflow-x-auto pb-4">
                      {aiFileDatas.map((data, idx) => (
                        <div key={idx} className="relative w-48 shrink-0 aspect-video rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 shadow-inner flex items-center justify-center">
                          {data.type === 'application/pdf' ? (
                            <div className="flex flex-col items-center gap-3">
                              <FileText size={32} className="text-rose-500" />
                              <p className="text-xs font-bold text-slate-600 max-w-[80%] truncate">{data.name}</p>
                              <span className="text-[9px] bg-rose-100 text-rose-600 px-2 py-0.5 rounded-full font-bold uppercase tracking-widest">PDF</span>
                            </div>
                          ) : (
                            <img src={data.url} className="w-full h-full object-contain" />
                          )}
                          <button onClick={() => setAiFileDatas(prev => prev.filter((_, i) => i !== idx))} className="absolute top-2 right-2 p-1.5 bg-rose-500 text-white rounded-xl shadow hover:bg-rose-600 transition-colors"><X size={14} /></button>
                        </div>
                      ))}
                      
                      <label className="w-48 shrink-0 aspect-video rounded-2xl flex flex-col items-center justify-center border-2 border-dashed border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/30 transition-all cursor-pointer group">
                        <Plus size={24} className="text-slate-300 group-hover:text-emerald-500 mb-2" />
                        <span className="text-xs font-bold text-slate-500 group-hover:text-emerald-600">加入更多</span>
                        <input type="file" multiple className="hidden" accept="image/*,application/pdf" onChange={async e => {
                          const files = Array.from(e.target.files || []);
                          const newDatas: any[] = [];
                          for (const file of files) {
                            const r = new FileReader();
                            const result = await new Promise((resolve) => {
                              r.onloadend = () => resolve(r.result);
                              r.readAsDataURL(file);
                            });
                            newDatas.push({ url: result as string, type: file.type, name: file.name });
                          }
                          setAiFileDatas(prev => [...prev, ...newDatas]);
                        }} />
                      </label>
                    </div>
                    <div className="flex gap-3">
                      <button 
                        onClick={aiMode === 'premium' ? handleAIProcess : aiMode === 'contract' ? handleContractAnalysis : handleNewInsuranceAIProcess} 
                        disabled={isAIProcessing} 
                        className={`flex-1 flex items-center justify-center gap-2 py-4 rounded-2xl font-bold text-white transition-all shadow-lg ${isAIProcessing ? 'bg-slate-300' : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-200'}`}
                      >
                        {isAIProcessing ? <Loader2 className="animate-spin" size={24} /> : <Sparkles size={24} />}
                        {isAIProcessing ? '正在嘗試讀取文件...' : '開始 AI 文件分析'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

const BudgetPage = ({ user, setDeleteTarget }: { user: User, setDeleteTarget: (target: any) => void }) => {
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [salaries, setSalaries] = useState<SalaryRecord[]>([]);
  const [wifeSalaries, setWifeSalaries] = useState<any[]>([]);
  const [childRecords, setChildRecords] = useState<ChildRecord[]>([]);
  const [activeSubTab, setActiveSubTab] = useState<'general' | 'planner'>('general');
  const [belongingFilter, setBelongingFilter] = useState<'all' | 'my' | 'wife' | 'joint' | 'childcare' | 'income'>('all');
  const [childSubTab, setChildSubTab] = useState<'planner' | 'tracker' | 'ivf'>('planner');
  const [isAdding, setIsAdding] = useState(false);
  const [isAddingChild, setIsAddingChild] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingData, setEditingData] = useState<Partial<Budget>>({});
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

  // AI States
  const [aiChatOpen, setAiChatOpen] = useState(false);
  const [aiMessages, setAiMessages] = useState<{ role: 'user' | 'ai', content: string }[]>([]);
  const [aiInput, setAiInput] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [inspectorText, setInspectorText] = useState('');
  const [isInspectorLoading, setIsInspectorLoading] = useState(false);
  const [inspectedResults, setInspectedResults] = useState<any[]>([]);
  const [showInspector, setShowInspector] = useState(false);

  const [newChildRecord, setNewChildRecord] = useState<Partial<ChildRecord>>({
    type: 'expense',
    category: '',
    amount: 0,
    budgetAmount: 0,
    frequency: 'monthly',
    date: new Date().toISOString().split('T')[0],
    year: selectedYear,
    note: ''
  });

  const handleSaveEdit = async () => {
    if (!editingId) return;
    try {
      await updateDoc(doc(db, 'budgets', editingId), editingData);
      setEditingId(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'budgets');
    }
  };

  const [newBudget, setNewBudget] = useState<Partial<Budget>>({ 
    category: '', 
    allocated: 0, 
    spent: 0, 
    year: selectedYear,
    frequency: 'annually',
    isPaid: false
  });

  const filteredBudgets = useMemo(() => {
    return budgets
      .filter(b => b.year === selectedYear)
      .filter(b => {
        const itemBelonging = b.belonging || 'joint';
        if (belongingFilter === 'all') return true;
        if (belongingFilter === 'childcare') return itemBelonging === 'childcare' || itemBelonging === 'subsidy';
        if (belongingFilter === 'income') return itemBelonging === 'income' || itemBelonging === 'subsidy';
        return itemBelonging === belongingFilter;
      })
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }, [budgets, selectedYear, belongingFilter]);

  const handleReorder = async (newOrder: Budget[]) => {
    // Optimistic UI update is handled by Reorder.Group internally if using its state,
    // but here budgets is from Firestore. We need to be careful.
    // If we update budgets state directly, onSnapshot might overwrite it.
    // Let's just update Firestore.
    try {
      const batchPromises = newOrder.map((item, index) => {
        if (item.order === index) return Promise.resolve();
        return updateDoc(doc(db, 'budgets', item.id), { order: index });
      });
      await Promise.all(batchPromises);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'budgets');
    }
  };

  const hasPreviousYearData = useMemo(() => {
    return budgets.some(b => b.year === selectedYear - 1);
  }, [budgets, selectedYear]);

  useEffect(() => {
    const targetUids = getAppTargetUids(user);
    const bUnsubscribe = onSnapshot(collection(db, 'budgets'), (snapshot) => {
      const data = snapshot.docs
        .map(doc => ({ ...doc.data(), id: doc.id } as Budget))
        .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid));
      setBudgets(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'budgets');
    });

    const sUnsubscribe = onSnapshot(collection(db, 'salaryRecords'), (snapshot) => {
      const data = snapshot.docs
        .map(doc => ({ ...doc.data(), id: doc.id } as SalaryRecord))
        .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid));
      setSalaries(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'salaryRecords');
    });

    const cUnsubscribe = onSnapshot(collection(db, 'childRecords'), (snapshot) => {
      const data = snapshot.docs
        .map(doc => ({ ...doc.data(), id: doc.id } as ChildRecord))
        .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid));
      setChildRecords(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'childRecords');
    });
    const wUnsubscribe = onSnapshot(collection(db, 'wifeSalaries'), (snapshot) => {
      const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as any)).filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid));
      setWifeSalaries(data);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'wifeSalaries'));
    return () => { bUnsubscribe(); sUnsubscribe(); cUnsubscribe(); wUnsubscribe(); };
  }, [user.uid]);

  const handleAddChildRecord = async () => {
    try {
      const record = {
        ...newChildRecord,
        uid: user.uid,
        year: selectedYear,
        date: newChildRecord.date || new Date().toISOString().split('T')[0],
        amount: Number(newChildRecord.amount || 0),
        budgetAmount: Number(newChildRecord.budgetAmount || 0)
      };
      await addDoc(collection(db, 'childRecords'), record);
      setIsAddingChild(false);
      setNewChildRecord({ type: 'expense', category: '', amount: 0, budgetAmount: 0, frequency: 'monthly', date: new Date().toISOString().split('T')[0], year: selectedYear, note: '' });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'childRecords');
    }
  };

  const handleAiChat = async () => {
    if (!aiInput.trim() || isAiLoading) return;
    const userMsg = aiInput;
    setAiInput('');
    setAiMessages(prev => [...prev, { role: 'user', content: userMsg }]);
    setIsAiLoading(true);
    
    const response = await askChildBudgetAdvisor(userMsg, childRecords);
    setAiMessages(prev => [...prev, { role: 'ai', content: response }]);
    setIsAiLoading(false);
  };

  const handleInspectText = async () => {
    if (!inspectorText.trim() || isInspectorLoading) return;
    setIsInspectorLoading(true);
    
    let contentToAnalyze = inspectorText;
    
    // URL detection
    const urlMatch = inspectorText.match(/https?:\/\/[^\s]+/);
    if (urlMatch) {
      try {
        const res = await fetch(getApiUrl('/api/scrape-url'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: urlMatch[0] })
        });
        if (res.ok) {
          const data = await res.json();
          contentToAnalyze = data.text;
        }
      } catch (e) {
        console.error("Scraping failed, falling back to raw text:", e);
      }
    }
    
    const results = await extractSubsidiesFromText(contentToAnalyze);
    setInspectedResults(results);
    setIsInspectorLoading(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setIsInspectorLoading(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = (event.target?.result as string).split(',')[1];
      const results = await extractSubsidiesFromFile(base64, file.type);
      setInspectedResults(results);
      setIsInspectorLoading(false);
    };
    reader.readAsDataURL(file);
  };

  const handleAddInspected = async (res: any) => {
    try {
      const record = {
        uid: user.uid,
        type: 'income' as const,
        category: res.category,
        amount: Number(res.amount),
        budgetAmount: Number(res.amount),
        frequency: res.frequency,
        date: new Date().toISOString().split('T')[0],
        year: selectedYear,
        note: res.note || 'AI 解析匯入'
      };
      await addDoc(collection(db, 'childRecords'), record);
      setInspectedResults(prev => prev.filter(p => p !== res));
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'childRecords');
    }
  };

  const getMonthlyEquivalent = (amount: number, freq: string) => {
    switch (freq) {
      case 'yearly': return amount / 12;
      case 'half-yearly': return amount / 6;
      case 'quarterly': return amount / 3;
      default: return amount;
    }
  };

  const getYearlyEquivalent = (amount: number, freq: string) => {
    switch (freq) {
      case 'monthly': return amount * 12;
      case 'quarterly': return amount * 4;
      case 'half-yearly': return amount * 2;
      default: return amount;
    }
  };

  const stats = useMemo(() => {
    const currentYearBudgets = budgets.filter(b => b.year === selectedYear);
    
    // Income
    const yearStr = selectedYear.toString();
    const currentYearSalaries = salaries.filter(s => s.date.startsWith(yearStr));
    let totalSalaryIncome = 0;
    if (currentYearSalaries.length > 0) {
      totalSalaryIncome = currentYearSalaries.reduce((sum, r) => {
        const income = (r.basicPay || 0) + (r.professionalAllowance || 0) + (r.medicalIncentive || 0) + (r.overtimePay || 0) + (r.yearEndBonus || 0) + (r.performanceBonus || 0) + (r.otherIncome || 0);
        const deduction = (r.civilServiceInsurance || 0) + (r.healthInsurance || 0) + (r.pensionFund || 0) + (r.otherDeduction || 0) + (r.withholdingTax || 0);
        return sum + (income - deduction);
      }, 0);
    } else if (salaries.length > 0) {
      const latest = [...salaries].sort((a,b) => b.date.localeCompare(a.date))[0];
      const income = (latest.basicPay || 0) + (latest.professionalAllowance || 0) + (latest.medicalIncentive || 0) + (latest.overtimePay || 0) + (latest.yearEndBonus || 0) + (latest.performanceBonus || 0) + (latest.otherIncome || 0);
      const deduction = (latest.civilServiceInsurance || 0) + (latest.healthInsurance || 0) + (latest.pensionFund || 0) + (latest.otherDeduction || 0) + (latest.withholdingTax || 0);
      totalSalaryIncome = (income - deduction) * 12;
    }

    // 一般收入項目 (不含育兒補助，育兒補助用於扣抵育兒支出)
    const otherIncomes = currentYearBudgets.filter(b => b.belonging === 'income');
    const totalOtherIncome = otherIncomes.reduce((sum, b) => {
      return sum + (b.frequency === 'monthly' ? (b.allocated * 12) : b.allocated);
    }, 0);
    
    const getWifeNet = (r: any) => {
      if (r.netAmount !== undefined && r.netAmount !== null && Number(r.netAmount) > 0) {
        return Number(r.netAmount);
      }
      const inc = Number(r.actualSalary || r.baseSalary || 0) + Number(r.bonus || 0);
      const ded = Number(r.laborIns || 0) + Number(r.healthIns || 0) + Number(r.laborPension || 0) + Number(r.otherDeductions || 0);
      return inc - ded;
    };

    const currentYearWifeSalaries = wifeSalaries.filter(s => s.date.startsWith(yearStr));
    let totalWifeSalaryIncome = 0;
    let wifeBaseMonthlyNet = 0;
    if (currentYearWifeSalaries.length === 1) {
      wifeBaseMonthlyNet = getWifeNet(currentYearWifeSalaries[0]);
      totalWifeSalaryIncome = wifeBaseMonthlyNet * 13; // 若當年度僅輸入1個月，乘上13作為老婆當年度年薪
    } else if (currentYearWifeSalaries.length > 1) {
      const sum = currentYearWifeSalaries.reduce((acc, r) => acc + getWifeNet(r), 0);
      wifeBaseMonthlyNet = Math.round(sum / currentYearWifeSalaries.length);
      totalWifeSalaryIncome = currentYearWifeSalaries.length < 12 ? wifeBaseMonthlyNet * 13 : sum;
    } else if (wifeSalaries.length > 0) {
      const latestWife = [...wifeSalaries].sort((a,b) => b.date.localeCompare(a.date))[0];
      wifeBaseMonthlyNet = getWifeNet(latestWife);
      totalWifeSalaryIncome = wifeBaseMonthlyNet * 13;
    }

    const totalHouseholdIncome = totalSalaryIncome + totalWifeSalaryIncome + totalOtherIncome;

    // Expenses by category
    const calculateTotal = (category: string) => {
      return currentYearBudgets.filter(b => (b.belonging || 'joint') === category).reduce((sum, b) => {
        return sum + (b.frequency === 'monthly' ? (b.allocated * 12) : b.allocated);
      }, 0);
    };

    const myExpensesTotal = calculateTotal('my');
    const wifeExpensesTotal = calculateTotal('wife');
    const jointExpensesTotal = calculateTotal('joint');
    
    // Childcare net (育兒支出扣除育兒補助)
    const childcareGross = calculateTotal('childcare');
    const childcareSubsidies = currentYearBudgets.filter(b => b.belonging === 'subsidy').reduce((sum, b) => {
      return sum + (b.frequency === 'monthly' ? (b.allocated * 12) : b.allocated);
    }, 0);
    const totalChildcareNetExpense = Math.max(0, childcareGross - childcareSubsidies);

    const totalExpenses = myExpensesTotal + wifeExpensesTotal + jointExpensesTotal + totalChildcareNetExpense;
    const annualSurplus = totalHouseholdIncome - totalExpenses;
    const monthlySurplus = annualSurplus / 12;

    // Only count actual expenses for these global totals
    const expenseItems = currentYearBudgets.filter(b => b.belonging !== 'income' && b.belonging !== 'subsidy');
    const yearlyExpenseItems = expenseItems.filter(b => b.frequency !== 'monthly');
    const monthlyExpenseItems = expenseItems.filter(b => b.frequency === 'monthly');

    const yearlyTotal = yearlyExpenseItems.reduce((sum, b) => sum + b.allocated, 0);
    const monthlyTotal = monthlyExpenseItems.reduce((sum, b) => sum + b.allocated, 0);
    const yearlyEquivalentTotal = Math.max(0, yearlyTotal + (monthlyTotal * 12) - childcareSubsidies);
    
    const totalSpent = expenseItems.reduce((sum, b) => {
      if (b.frequency === 'monthly') return sum + (b.spent * 12); 
      return sum + b.spent;
    }, 0);
    const avgMonthlyIncome = totalHouseholdIncome / 12;
    const monthlyExpense = totalExpenses / 12;
    const canSave = avgMonthlyIncome - monthlyExpense;

    return {
      yearlyTotal,
      monthlyTotal,
      yearlyEquivalentTotal,
      totalSpent,
      remaining: yearlyEquivalentTotal - totalSpent,
      avgMonthlyIncome,
      monthlyExpense,
      canSave,
      totalHouseholdIncome,
      totalSalaryIncome,
      totalWifeSalaryIncome,
      wifeBaseMonthlyNet,
      totalOtherIncome,
      childcareGross,
      childcareSubsidies,
      myExpensesTotal,
      wifeExpensesTotal,
      jointExpensesTotal,
      totalChildcareNetExpense,
      totalExpenses,
      annualSurplus,
      monthlySurplus
    };
  }, [budgets, salaries, wifeSalaries, selectedYear]);

  const handleAdd = async () => {
    try {
      const budget = { 
        ...newBudget, 
        uid: user.uid,
        year: selectedYear,
        belonging: newBudget.belonging || 'joint',
        spent: newBudget.isPaid ? (newBudget.allocated || 0) : (newBudget.spent || 0),
        frequency: newBudget.frequency || 'annually',
        isPaid: newBudget.isPaid || false,
        order: filteredBudgets.length
      };
      await addDoc(collection(db, 'budgets'), budget);
      setIsAdding(false);
      setNewBudget({ category: '', belonging: 'joint', allocated: 0, spent: 0, year: selectedYear, frequency: 'annually', isPaid: false });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'budgets');
    }
  };

  const handleCloneLastYear = async () => {
    if (!window.confirm(`確認要從 ${selectedYear - 1} 年複製預算項目到 ${selectedYear} 年嗎？`)) return;
    try {
      const lastYearBudgets = [...budgets]
        .filter(b => b.year === selectedYear - 1)
        .sort((a,b) => (a.order ?? 0) - (b.order ?? 0));
        
      const batchPromises = lastYearBudgets.map((b, index) => {
        const { id, ...data } = b;
        return addDoc(collection(db, 'budgets'), { ...data, year: selectedYear, spent: 0, isPaid: false, order: index });
      });
      await Promise.all(batchPromises);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'budgets');
    }
  };

  const togglePaid = async (budget: Budget) => {
    try {
      const newPaid = !budget.isPaid;
      await updateDoc(doc(db, 'budgets', budget.id), {
        isPaid: newPaid,
        spent: newPaid ? budget.allocated : 0
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'budgets');
    }
  };

  const handleDelete = async (id: string, name: string) => {
    setDeleteTarget({ type: 'budgets', id, name });
  };

  const freqLabels: any = { monthly: '每月', quarterly: '每季', 'semi-annually': '每半年', annually: '每年' };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">家庭與個人年度預算</h2>
          <p className="text-xs text-slate-500 mt-1">整合個人開銷、配偶支出、共同家庭預算與育兒補助收支</p>
          <div className="flex items-center gap-2 mt-2">
            <button onClick={() => setSelectedYear(selectedYear - 1)} className="p-1 hover:bg-slate-100 rounded text-slate-500">
              <ChevronLeft size={20} />
            </button>
            <span className="text-lg font-bold text-indigo-600">{selectedYear} 年</span>
            <button onClick={() => setSelectedYear(selectedYear + 1)} className="p-1 hover:bg-slate-100 rounded text-slate-500">
              <ChevronRight size={20} />
            </button>
          </div>
        </div>
        <div className="flex gap-2">
          {filteredBudgets.length === 0 && hasPreviousYearData && (
            <button onClick={handleCloneLastYear} className="flex items-center gap-2 bg-indigo-50 text-indigo-600 px-4 py-2 rounded-lg hover:bg-indigo-100 transition-colors shadow-sm text-sm font-bold">
              <Copy size={18} /> 複製上年度
            </button>
          )}
          <button onClick={() => setIsAdding(true)} className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors shadow-lg text-sm font-bold">
            <Plus size={18} /> 新增預算/收入項目
          </button>
        </div>
      </div>

      <div className="flex border-b border-slate-200">
        <button 
          onClick={() => setActiveSubTab('general')}
          className={`px-6 py-3 text-sm font-bold transition-colors relative ${activeSubTab === 'general' ? 'text-indigo-600' : 'text-slate-400 hover:text-slate-600'}`}
        >
          家庭與個人預算總覽
          {activeSubTab === 'general' && <motion.div layoutId="subtab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600" />}
        </button>
        <button 
          onClick={() => setActiveSubTab('planner')}
          className={`px-6 py-3 text-sm font-bold transition-colors relative ${activeSubTab === 'planner' ? 'text-indigo-600' : 'text-slate-400 hover:text-slate-600'}`}
        >
          育兒現金流與補助規劃
          {activeSubTab === 'planner' && <motion.div layoutId="subtab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600" />}
        </button>
      </div>

      {activeSubTab === 'general' ? (
        <>
          {/* 家庭財務總覽面板 */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm col-span-2 md:col-span-1" title={`我的年實領: $${Math.round(stats.totalSalaryIncome).toLocaleString()} + 老婆年實領: $${Math.round(stats.totalWifeSalaryIncome).toLocaleString()} ($${Math.round(stats.wifeBaseMonthlyNet).toLocaleString()}×13)`}>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 truncate">家庭總收入 (年)</p>
              <p className="text-xl font-black text-emerald-600 truncate">${Math.floor(stats.totalHouseholdIncome).toLocaleString()}</p>
              <p className="text-[10px] text-slate-500 mt-1 truncate">
                我 ${Math.round(stats.totalSalaryIncome / 10000)}萬 + 老婆 ${Math.round(stats.wifeBaseMonthlyNet).toLocaleString()}×13
              </p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-[10px] font-bold text-sky-600 uppercase tracking-widest mb-1 truncate">我的個人支出</p>
              <p className="text-xl font-black text-sky-700 truncate">${Math.floor(stats.myExpensesTotal).toLocaleString()}</p>
              <p className="text-[10px] text-slate-400 mt-1 truncate">年化小計</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-rose-100 bg-rose-50/20 shadow-sm">
              <p className="text-[10px] font-bold text-rose-600 uppercase tracking-widest mb-1 truncate">老婆個人支出</p>
              <p className="text-xl font-black text-rose-700 truncate">${Math.floor(stats.wifeExpensesTotal).toLocaleString()}</p>
              <p className="text-[10px] text-rose-400 mt-1 truncate">關懷配偶負擔</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-indigo-100 bg-indigo-50/20 shadow-sm">
              <p className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest mb-1 truncate">兩人共同支出</p>
              <p className="text-xl font-black text-indigo-700 truncate">${Math.floor(stats.jointExpensesTotal).toLocaleString()}</p>
              <p className="text-[10px] text-indigo-400 mt-1 truncate">房租/水電/生活</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-amber-100 bg-amber-50/20 shadow-sm" title={`育兒總支出 $${Math.floor(stats.childcareGross).toLocaleString()} - 育兒補助 $${Math.floor(stats.childcareSubsidies).toLocaleString()}`}>
              <p className="text-[10px] font-bold text-amber-600 uppercase tracking-widest mb-1 truncate">育兒淨支出</p>
              <p className="text-xl font-black text-amber-700 truncate">${Math.floor(stats.totalChildcareNetExpense).toLocaleString()}</p>
              <p className="text-[10px] text-amber-600 mt-1 truncate">已扣補助 ${Math.floor(stats.childcareSubsidies).toLocaleString()}</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1 truncate">家庭總支出</p>
              <p className="text-xl font-black text-slate-900 truncate">${Math.floor(stats.totalExpenses).toLocaleString()}</p>
              <p className="text-[10px] text-slate-400 mt-1 truncate">各項年化支出總和</p>
            </div>
            <div className="bg-indigo-600 p-4 rounded-xl text-white shadow-md col-span-2 md:col-span-1">
              <p className="text-[10px] font-bold text-indigo-200 uppercase tracking-widest mb-1 truncate">預估年度結餘</p>
              <p className="text-xl font-black truncate">${Math.floor(stats.annualSurplus).toLocaleString()}</p>
              <p className="text-[10px] text-indigo-200 mt-1 truncate">平均月存 ${Math.floor(stats.monthlySurplus).toLocaleString()}</p>
            </div>
          </div>

          {/* 分類篩選頁籤 */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-100 p-1.5 rounded-xl">
            <div className="flex flex-wrap items-center gap-1">
              {[
                { id: 'all', label: '全部項目' },
                { id: 'my', label: '我的個人' },
                { id: 'wife', label: '老婆個人' },
                { id: 'joint', label: '兩人共同' },
                { id: 'childcare', label: '育兒支出' },
                { id: 'income', label: '收入與補助' }
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setBelongingFilter(tab.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${belongingFilter === tab.id ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

      {isAdding && (
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="bg-white p-6 rounded-xl shadow-md border border-indigo-100 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-400 uppercase">項目名稱</label>
              <input type="text" placeholder="如: 保險, 房租" className="w-full p-2 border rounded-md" value={newBudget.category ?? ""} onChange={e => setNewBudget({...newBudget, category: e.target.value})} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-400 uppercase">歸屬分類</label>
              <select className="w-full p-2 border rounded-md bg-white text-sm" value={newBudget.belonging ?? 'joint'} onChange={e => setNewBudget({...newBudget, belonging: e.target.value})}>
                <option value="joint">兩人共同</option>
                <option value="my">我的個人</option>
                <option value="wife">老婆個人</option>
                <option value="childcare">育兒支出</option>
                <option value="subsidy">育兒補助款</option>
                <option value="income">一般收入</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-400 uppercase">頻率</label>
              <select className="w-full p-2 border rounded-md bg-white text-sm" value={newBudget.frequency ?? 'annually'} onChange={e => setNewBudget({...newBudget, frequency: e.target.value as any})}>
                <option value="annually">每年 (一次性)</option>
                <option value="monthly">每月 (循環)</option>
                <option value="quarterly">每季</option>
                <option value="semi-annually">每半年</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-400 uppercase">單次預算金額</label>
              <input type="number" className="w-full p-2 border rounded-md" value={newBudget.allocated ?? 0} onChange={e => setNewBudget({...newBudget, allocated: Number(e.target.value)})} />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" checked={newBudget.isPaid ?? false} onChange={e => setNewBudget({...newBudget, isPaid: e.target.checked})} className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500" />
                <span className="text-sm font-medium text-slate-600">已支付 (標記為完全支出)</span>
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2 border-t">
            <button onClick={() => setIsAdding(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg">取消</button>
            <button onClick={handleAdd} className="bg-indigo-600 text-white px-6 py-2 rounded-lg hover:bg-indigo-700 font-bold">儲存</button>
          </div>
        </motion.div>
      )}

      <div className="space-y-6">
        {[
          { id: 'income', label: '收入與補助', color: 'bg-emerald-50 text-emerald-700', badgeColor: 'bg-emerald-100 text-emerald-700' },
          { id: 'my', label: '我的個人支出', color: 'bg-sky-50 text-sky-700', badgeColor: 'bg-sky-100 text-sky-700' },
          { id: 'wife', label: '老婆個人支出', color: 'bg-rose-50 text-rose-700', badgeColor: 'bg-rose-100 text-rose-700' },
          { id: 'joint', label: '兩人共同支出', color: 'bg-indigo-50 text-indigo-700', badgeColor: 'bg-indigo-100 text-indigo-700' },
          { id: 'childcare', label: '育兒支出', color: 'bg-amber-50 text-amber-700', badgeColor: 'bg-amber-100 text-amber-700' }
        ].filter(section => belongingFilter === 'all' || belongingFilter === section.id).map(section => {
          const sectionItems = filteredBudgets.filter(b => {
             const itemBelonging = b.belonging || 'joint';
             if (section.id === 'income') return belongingFilter === 'income' ? (itemBelonging === 'income' || itemBelonging === 'subsidy') : itemBelonging === 'income';
             if (section.id === 'childcare') return itemBelonging === 'childcare' || itemBelonging === 'subsidy';
             return itemBelonging === section.id;
          });
          
          if (sectionItems.length === 0) return null;

          return (
            <div key={section.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className={`px-4 py-3 font-bold text-sm ${section.color} border-b border-slate-200 flex items-center gap-2`}>
                {section.label}
                <span className={`text-xs px-2 py-0.5 rounded-full bg-white/50`}>{sectionItems.length}</span>
              </div>
              <table className="w-full text-left">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="p-3 text-xs font-bold text-slate-500 uppercase tracking-widest pl-10">項目</th>
                    <th className="p-3 text-xs font-bold text-slate-500 uppercase tracking-widest text-center">歸屬</th>
                    <th className="p-3 text-xs font-bold text-slate-500 uppercase tracking-widest text-center">頻率</th>
                    <th className="p-3 text-xs font-bold text-slate-500 uppercase tracking-widest text-right">預算金額</th>
                    <th className="p-3 text-xs font-bold text-slate-500 uppercase tracking-widest text-right whitespace-nowrap">換算每年</th>
                    <th className="p-3 text-xs font-bold text-slate-500 uppercase tracking-widest text-right">已支出</th>
                    <th className="p-3 text-xs font-bold text-slate-500 uppercase tracking-widest text-center">狀態</th>
                    <th className="p-3 text-xs font-bold text-slate-500 uppercase tracking-widest text-center">操作</th>
                  </tr>
                </thead>
                <Reorder.Group 
                  as="tbody" 
                  axis="y" 
                  values={sectionItems} 
                  onReorder={handleReorder}
                  className="divide-y divide-slate-100"
                >
                  {sectionItems.map(budget => {
              const yearlyEquiv = budget.frequency === 'monthly' ? budget.allocated * 12 : budget.allocated;
              const isEditing = editingId === budget.id;
              
              return (
                <Reorder.Item 
                  key={budget.id} 
                  value={budget}
                  as="tr"
                  className={`group hover:bg-slate-50/50 transition-colors ${budget.isPaid ? 'bg-emerald-50/10' : ''} ${isEditing ? 'bg-indigo-50/30' : ''} cursor-grab active:cursor-grabbing border-b border-slate-100 last:border-0`}
                >
                  <td className="px-3 py-1.5 font-bold text-slate-800 relative pl-10">
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity">
                      <GripVertical size={16} />
                    </div>
                    {isEditing ? (
                      <input 
                        className="w-full bg-white border border-indigo-200 rounded p-1 text-sm focus:ring-1 focus:ring-indigo-400 outline-none" 
                        value={editingData.category ?? budget.category} 
                        onChange={e => setEditingData({...editingData, category: e.target.value})}
                      />
                    ) : (
                      <span onClick={() => { setEditingId(budget.id); setEditingData(budget); }}>{budget.category}</span>
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-center">
                    {isEditing ? (
                      <select 
                        className="p-1 border border-indigo-200 rounded text-[10px] outline-none" 
                        value={editingData.belonging ?? budget.belonging ?? 'joint'}
                        onChange={e => setEditingData({...editingData, belonging: e.target.value})}
                      >
                        <option value="joint">兩人共同</option>
                        <option value="my">我的個人</option>
                        <option value="wife">老婆個人</option>
                        <option value="childcare">育兒支出</option>
                        <option value="subsidy">育兒補助款</option>
                        <option value="income">一般收入</option>
                      </select>
                    ) : (
                      <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                        (budget.belonging || 'joint') === 'my' ? 'bg-sky-50 text-sky-600' :
                        (budget.belonging || 'joint') === 'wife' ? 'bg-rose-50 text-rose-600' :
                        (budget.belonging || 'joint') === 'childcare' ? 'bg-amber-50 text-amber-600' :
                        (budget.belonging === 'subsidy') ? 'bg-emerald-50 text-emerald-600' :
                        ((budget.belonging || 'joint') === 'income') ? 'bg-emerald-50 text-emerald-600' :
                        'bg-indigo-50 text-indigo-600'
                      }`}>
                        {
                          (budget.belonging || 'joint') === 'my' ? '我的個人' :
                          (budget.belonging || 'joint') === 'wife' ? '老婆個人' :
                          (budget.belonging || 'joint') === 'childcare' ? '育兒支出' :
                          (budget.belonging === 'subsidy') ? '育兒補助' :
                          ((budget.belonging || 'joint') === 'income') ? '一般收入' :
                          '兩人共同'
                        }
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-center">
                    {isEditing ? (
                      <select 
                        className="p-1 border border-indigo-200 rounded text-[10px] outline-none" 
                        value={editingData.frequency ?? budget.frequency}
                        onChange={e => setEditingData({...editingData, frequency: e.target.value as any})}
                      >
                         <option value="annually">每年</option>
                         <option value="monthly">每月</option>
                         <option value="quarterly">每季</option>
                      </select>
                    ) : (
                      <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${budget.frequency === 'monthly' ? 'bg-blue-50 text-blue-600' : 'bg-slate-100 text-slate-600'}`}>
                        {freqLabels[budget.frequency || 'annually']}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-right font-mono text-slate-600 text-xs font-medium">
                    {isEditing ? (
                      <input 
                        type="number" 
                        className="w-24 bg-white border border-indigo-200 rounded p-1 text-right text-xs" 
                        value={editingData.allocated ?? budget.allocated} 
                        onChange={e => setEditingData({...editingData, allocated: Number(e.target.value)})}
                      />
                    ) : (
                      `$${(budget.allocated || 0).toLocaleString()}`
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-right font-mono font-bold text-indigo-600 text-xs">
                    ${(yearlyEquiv || 0).toLocaleString()}
                  </td>
                  <td className="px-3 py-1.5 text-right font-mono text-slate-900 font-bold text-xs">
                    {isEditing ? (
                      <input 
                        type="number" 
                        className="w-24 bg-white border border-indigo-200 rounded p-1 text-right text-xs" 
                        value={editingData.spent ?? budget.spent} 
                        onChange={e => setEditingData({...editingData, spent: Number(e.target.value)})}
                      />
                    ) : (
                      budget.isPaid ? `$${(budget.allocated || 0).toLocaleString()}` : `$${(budget.spent || 0).toLocaleString()}`
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-center">
                    <button onClick={() => togglePaid(budget)} className={`p-1 rounded-lg transition-all ${budget.isPaid ? 'text-emerald-600 bg-emerald-100' : 'text-slate-300 bg-slate-50 hover:text-emerald-500'}`}>
                      <CheckCircle2 size={16} />
                    </button>
                  </td>
                  <td className="px-3 py-1.5 text-center">
                    <div className="flex items-center justify-center gap-1">
                      {isEditing ? (
                        <button onClick={handleSaveEdit} className="p-1 text-emerald-600 hover:bg-emerald-50 rounded"><Check size={16} /></button>
                      ) : (
                        <button onClick={() => { setEditingId(budget.id); setEditingData(budget); }} className="p-1 text-slate-300 hover:text-indigo-600 opacity-0 group-hover:opacity-100 transition-opacity"><Edit2 size={14} /></button>
                      )}
                      <button onClick={() => handleDelete(budget.id, budget.category)} className="p-1 text-slate-300 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </Reorder.Item>
              );
            })}
          </Reorder.Group>
          {sectionItems.length > 0 && (() => {
            const getVal = (b: any) => (section.id === 'childcare' && b.belonging === 'subsidy') ? -b.allocated : b.allocated;
            const getSpent = (b: any) => (section.id === 'childcare' && b.belonging === 'subsidy') ? -b.spent : b.spent;

            const secYearlyTotal = sectionItems.filter(b => b.frequency !== 'monthly').reduce((sum, b) => sum + getVal(b), 0);
            const secMonthlyTotal = sectionItems.filter(b => b.frequency === 'monthly').reduce((sum, b) => sum + getVal(b), 0);
            const secYearlyEquivalentTotal = secYearlyTotal + (secMonthlyTotal * 12);
            const secTotalSpent = sectionItems.reduce((sum, b) => sum + (b.frequency === 'monthly' ? (getSpent(b) * 12) : getSpent(b)), 0);
            return (
              <tfoot className="bg-slate-50/80 font-bold border-t-2 border-slate-200">
               <tr>
                 <td colSpan={3} className="p-4 text-right text-slate-500">
                   {section.id === 'childcare' ? '淨支出小計 (扣除補助):' : '小計 (年度等值):'}
                 </td>
                 <td className="p-4 text-right font-bold text-slate-900">${Math.floor(secYearlyTotal + secMonthlyTotal).toLocaleString()}</td>
                 <td className="p-4 text-right text-indigo-700 text-lg">${Math.floor(secYearlyEquivalentTotal).toLocaleString()}</td>
                 <td className="p-4 text-right text-slate-700">${Math.floor(secTotalSpent).toLocaleString()}</td>
                 <td colSpan={2} />
               </tr>
            </tfoot>
            );
          })()}
        </table>
            </div>
          );
        })}
      </div>
      </>
      ) : (
        <div className="space-y-8">
          <div className="flex bg-slate-100 p-1 rounded-xl w-fit">
            <button
              onClick={() => setChildSubTab('planner')}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${childSubTab === 'planner' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              育兒現金流規劃
            </button>
            <button
              onClick={() => setChildSubTab('tracker')}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${childSubTab === 'tracker' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              年度記帳與預算
            </button>
            <button
              onClick={() => setChildSubTab('ivf')}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${childSubTab === 'ivf' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              試管嬰兒支出費用
            </button>
          </div>

          {childSubTab === 'planner' ? (
            <ChildcarePlanner 
              user={user}
              userAvgMonthlyIncome={stats.avgMonthlyIncome || 0}
              userMonthlyExpense={stats.monthlyExpense || 0}
            />
          ) : childSubTab === 'ivf' ? (
            <IvfExpenses user={user} setDeleteTarget={setDeleteTarget} />
          ) : (
            <div className="space-y-8">
              {/* 育兒核心數據概況 */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm min-w-0">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 truncate">年度計劃儲存 (預計盈餘)</p>
              <p className="text-2xl font-black text-indigo-600 truncate" title={`$${(childRecords.filter(r => r.type === 'income' && r.year === selectedYear).reduce((sum, r) => sum + getYearlyEquivalent(r.budgetAmount || 0, r.frequency), 0) - childRecords.filter(r => r.type === 'expense' && r.year === selectedYear).reduce((sum, r) => sum + getYearlyEquivalent(r.budgetAmount || 0, r.frequency), 0)).toLocaleString()}`}>
                ${(childRecords.filter(r => r.type === 'income' && r.year === selectedYear).reduce((sum, r) => sum + getYearlyEquivalent(r.budgetAmount || 0, r.frequency), 0) - 
                   childRecords.filter(r => r.type === 'expense' && r.year === selectedYear).reduce((sum, r) => sum + getYearlyEquivalent(r.budgetAmount || 0, r.frequency), 0)).toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-400 mt-1 truncate">年化預算目標</p>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm min-w-0">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 truncate">預計每月需存 (自負額)</p>
              <p className="text-2xl font-black text-rose-600 truncate" title={`$${Math.floor((childRecords.filter(r => r.type === 'expense' && r.year === selectedYear).reduce((sum, r) => sum + getMonthlyEquivalent(r.budgetAmount || 0, r.frequency), 0) - childRecords.filter(r => r.type === 'income' && r.year === selectedYear).reduce((sum, r) => sum + getMonthlyEquivalent(r.budgetAmount || 0, r.frequency), 0))).toLocaleString()}`}>
                ${Math.floor(
                  (childRecords.filter(r => r.type === 'expense' && r.year === selectedYear).reduce((sum, r) => sum + getMonthlyEquivalent(r.budgetAmount || 0, r.frequency), 0) - 
                   childRecords.filter(r => r.type === 'income' && r.year === selectedYear).reduce((sum, r) => sum + getMonthlyEquivalent(r.budgetAmount || 0, r.frequency), 0))
                ).toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-400 mt-1">每月攤提後淨支出</p>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">實際累計淨值</p>
              <p className={`text-2xl font-black ${
                (childRecords.filter(r => r.type === 'income' && r.year === selectedYear).reduce((sum, r) => sum + r.amount, 0) - 
                 childRecords.filter(r => r.type === 'expense' && r.year === selectedYear).reduce((sum, r) => sum + r.amount, 0)) >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}>
                ${(childRecords.filter(r => r.type === 'income' && r.year === selectedYear).reduce((sum, r) => sum + r.amount, 0) - 
                   childRecords.filter(r => r.type === 'expense' && r.year === selectedYear).reduce((sum, r) => sum + r.amount, 0)).toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-400 mt-1">本年度已入帳-已支出</p>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">預算耗用率 (實際/預算)</p>
              <div className="flex items-end gap-2">
                <p className={`text-2xl font-black ${
                  (childRecords.filter(r => r.type === 'expense' && r.year === selectedYear).reduce((sum, r) => sum + r.amount, 0) <= 
                   childRecords.filter(r => r.type === 'expense' && r.year === selectedYear).reduce((sum, r) => sum + (r.budgetAmount || 0), 0)) ? 'text-emerald-600' : 'text-rose-600'
                }`}>
                  {Math.round((childRecords.filter(r => r.type === 'expense' && r.year === selectedYear).reduce((sum, r) => sum + r.amount, 0) / 
                   (childRecords.filter(r => r.type === 'expense' && r.year === selectedYear).reduce((sum, r) => sum + (r.budgetAmount || 0), 0) || 1)) * 100)}%
                </p>
                <p className="text-xs text-slate-400 mb-1">實際支出/預算單價</p>
              </div>
            </div>
          </div>

          <div className="flex justify-between items-center bg-slate-900 text-white p-6 rounded-2xl shadow-xl">
            <div>
              <h3 className="text-lg font-black flex items-center gap-2">
                <span className="w-2 h-2 bg-indigo-400 rounded-full animate-pulse"></span>
                育兒預算規劃與實績管理
              </h3>
              <p className="text-xs text-slate-400 mt-1">規劃年度專款專用，確保育兒資金無虞</p>
            </div>
            <div className="flex gap-2">
              <button 
                onClick={() => setAiChatOpen(true)}
                className="flex items-center gap-2 bg-indigo-500 text-white px-4 py-2.5 rounded-xl hover:bg-indigo-400 transition-all font-bold shadow-sm"
              >
                <Sparkles size={18} /> AI 諮詢
              </button>
              <button 
                onClick={() => setShowInspector(!showInspector)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl transition-all font-bold shadow-sm ${showInspector ? 'bg-white text-slate-900' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
              >
                <Search size={18} /> 補助分析器
              </button>
              <button 
                onClick={() => setIsAddingChild(true)}
                className="flex items-center gap-2 bg-white text-slate-900 px-6 py-2.5 rounded-xl hover:bg-slate-100 transition-all font-bold shadow-sm"
              >
                <Plus size={20} /> 新增收支項目
              </button>
            </div>
          </div>

          {/* AI Subsidies Inspector Section */}
          <AnimatePresence>
            {showInspector && (
              <motion.div 
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="bg-slate-900 rounded-2xl p-6 border border-slate-800 space-y-6">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-indigo-600 rounded-lg">
                        <FileSearch className="text-white" size={24} />
                      </div>
                      <div>
                        <h4 className="text-white font-bold">AI 補助文件解析</h4>
                        <p className="text-xs text-slate-400">貼上網址、文字或上傳截圖，AI 將自動提取項目</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="cursor-pointer bg-slate-800 hover:bg-slate-700 text-white px-4 py-2 rounded-xl text-sm font-bold transition-colors flex items-center gap-2 border border-slate-700">
                        <Paperclip size={16} /> 上傳截圖/PDF
                        <input type="file" className="hidden" accept="image/*,application/pdf" onChange={handleFileUpload} />
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="space-y-3">
                      <textarea 
                        className="w-full h-32 bg-slate-800 border-2 border-slate-700 rounded-xl p-4 text-white text-sm focus:border-indigo-500 focus:outline-none transition-all placeholder:text-slate-500"
                        placeholder="在此貼上政府補助公告文字、網址或截圖說明..."
                        value={inspectorText}
                        onChange={(e) => setInspectorText(e.target.value)}
                      />
                      <button 
                        onClick={handleInspectText}
                        disabled={isInspectorLoading || !inspectorText.trim()}
                        className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-700 text-white font-black rounded-xl transition-all flex items-center justify-center gap-2"
                      >
                        {isInspectorLoading ? <RefreshCw className="animate-spin" size={20} /> : <Sparkles size={20} />}
                        開始智慧解析
                      </button>
                    </div>

                    <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700 min-h-[180px]">
                      <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4">解析結果建議</p>
                      <div className="space-y-3">
                        {inspectedResults.length > 0 ? (
                          inspectedResults.map((res, i) => (
                            <div key={i} className="bg-slate-800 p-3 rounded-lg border border-slate-700 flex items-center justify-between group animate-in fade-in slide-in-from-left-2 transition-all">
                              <div>
                                <h6 className="text-white font-bold text-sm">{res.category}</h6>
                                <div className="flex items-center gap-3 mt-1">
                                  <span className="text-emerald-400 font-mono text-xs">${(res.amount || 0).toLocaleString()}</span>
                                  <span className="text-slate-500 text-[10px] uppercase font-bold bg-slate-700/50 px-1.5 rounded">{res.frequency}</span>
                                </div>
                                {res.note && <p className="text-[10px] text-slate-500 mt-1 italic">{res.note}</p>}
                              </div>
                              <button 
                                onClick={() => handleAddInspected(res)}
                                className="p-2 bg-indigo-600/20 text-indigo-400 hover:bg-indigo-600 hover:text-white rounded-lg transition-all"
                              >
                                <Plus size={18} />
                              </button>
                            </div>
                          ))
                        ) : (
                          <div className="h-full flex flex-col items-center justify-center text-slate-600 py-6">
                            <Search size={32} strokeWidth={1.5} className="mb-2 opacity-20" />
                            <p className="text-xs">尚無建議結果，請在左側輸入資料</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {isAddingChild && (
            <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="bg-white p-8 rounded-2xl shadow-2xl border border-indigo-100 space-y-6 relative overflow-hidden">
               <div className="absolute top-0 left-0 w-1 h-full bg-indigo-600"></div>
               <h4 className="font-bold text-slate-800 border-b pb-4 mb-4 flex items-center gap-2">
                 📝 記錄新項目
                 <span className="text-xs font-normal text-slate-400">(設定預算可協助長期規劃)</span>
               </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-6">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-tighter">類型</label>
                  <select 
                    className="w-full p-2.5 bg-slate-50 border-2 border-slate-100 rounded-lg text-sm font-bold focus:border-indigo-500 focus:bg-white transition-all outline-none" 
                    value={newChildRecord.type} 
                    onChange={e => setNewChildRecord({...newChildRecord, type: e.target.value as any})}
                  >
                    <option value="expense">📉 支出 (預算內開銷)</option>
                    <option value="income">📈 收入 (政府補助/津貼)</option>
                  </select>
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-tighter">項目名稱</label>
                  <input 
                    type="text" 
                    placeholder="如: 私立托嬰月費, 生育獎勵金" 
                    className="w-full p-2.5 bg-slate-50 border-2 border-slate-100 rounded-lg text-sm focus:border-indigo-500 focus:bg-white transition-all outline-none" 
                    value={newChildRecord.category} 
                    onChange={e => setNewChildRecord({...newChildRecord, category: e.target.value})} 
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-indigo-500 uppercase tracking-tighter">頻率</label>
                  <select 
                    className="w-full p-2.5 bg-indigo-50/30 border-2 border-indigo-100/50 rounded-lg text-sm font-bold focus:border-indigo-500 focus:bg-white transition-all outline-none" 
                    value={newChildRecord.frequency} 
                    onChange={e => setNewChildRecord({...newChildRecord, frequency: e.target.value as any})}
                  >
                    <option value="monthly">每月</option>
                    <option value="quarterly">每季</option>
                    <option value="half-yearly">每半年</option>
                    <option value="yearly">每年</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-indigo-500 uppercase tracking-tighter">預算/核准金額 (單次)</label>
                  <input 
                    type="number" 
                    placeholder="0"
                    className="w-full p-2.5 bg-indigo-50/30 border-2 border-indigo-100/50 rounded-lg text-sm font-bold focus:border-indigo-500 focus:bg-white transition-all outline-none" 
                    value={newChildRecord.budgetAmount} 
                    onChange={e => setNewChildRecord({...newChildRecord, budgetAmount: Number(e.target.value)})} 
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-tighter">本期實際金額</label>
                  <input 
                    type="number" 
                    placeholder="0"
                    className="w-full p-2.5 bg-slate-50 border-2 border-slate-100 rounded-lg text-sm font-bold focus:border-indigo-500 focus:bg-white transition-all outline-none" 
                    value={newChildRecord.amount} 
                    onChange={e => setNewChildRecord({...newChildRecord, amount: Number(e.target.value)})} 
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-tighter">記錄日期</label>
                  <input 
                    type="date" 
                    className="w-full p-2.5 bg-slate-50 border-2 border-slate-100 rounded-lg text-sm outline-none" 
                    value={newChildRecord.date} 
                    onChange={e => setNewChildRecord({...newChildRecord, date: e.target.value})} 
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-6 border-t border-slate-100">
                <button onClick={() => setIsAddingChild(false)} className="px-6 py-2.5 text-slate-500 font-bold hover:bg-slate-100 rounded-xl transition-all">取消</button>
                <button onClick={handleAddChildRecord} className="bg-indigo-600 text-white px-10 py-2.5 rounded-xl hover:bg-indigo-700 font-black shadow-lg shadow-indigo-200">完成記錄</button>
              </div>
            </motion.div>
          )}

          {/* 分區管理: 收入 vs 支出 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mt-10">
            
            {/* 育兒收入/補助區 */}
            <div className="space-y-4">
              <div className="flex items-center justify-between px-2">
                <h5 className="flex items-center gap-2 text-emerald-600 font-black">
                  <span className="p-1.5 bg-emerald-100 rounded-lg"><TrendingUp size={16} /></span>
                  政府補助與收入清單
                </h5>
                <span className="text-[10px] font-bold text-slate-400">總計: {childRecords.filter(r => r.type === 'income' && r.year === selectedYear).length} 筆</span>
              </div>
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    <tr>
                      <th className="p-3 pl-6">項目 / 頻率</th>
                      <th className="p-3 text-right">單次預算</th>
                      <th className="p-3 text-right">月繳儲存</th>
                      <th className="p-3 text-right">實際入帳</th>
                      <th className="p-3 text-center">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {childRecords.filter(r => r.type === 'income' && r.year === selectedYear).map(record => (
                      <tr key={record.id} className="group hover:bg-emerald-50/30 transition-colors">
                        <td className="p-3 pl-6">
                          <div className="flex items-center gap-2">
                            <p className="font-bold text-slate-800">{record.category}</p>
                            <span className="text-[8px] bg-emerald-100 text-emerald-600 px-1 rounded uppercase">{record.frequency}</span>
                          </div>
                          <p className="text-[10px] text-slate-400 font-mono">{record.date}</p>
                        </td>
                        <td className="p-3 text-right font-mono text-slate-400">${(record.budgetAmount || 0).toLocaleString()}</td>
                        <td className="p-3 text-right font-mono text-emerald-500 text-xs">${(Math.floor(getMonthlyEquivalent(record.budgetAmount || 0, record.frequency)) || 0).toLocaleString()}</td>
                        <td className="p-3 text-right font-black text-emerald-600 font-mono">${(record.amount || 0).toLocaleString()}</td>
                        <td className="p-3 text-center">
                          <button onClick={() => setDeleteTarget({ type: 'childRecords', id: record.id, name: record.category })} className="p-2 text-slate-200 hover:text-rose-500 transition-colors">
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 育兒支出/預算區 */}
            <div className="space-y-4">
              <div className="flex items-center justify-between px-2">
                <h5 className="flex items-center gap-2 text-rose-600 font-black">
                  <span className="p-1.5 bg-rose-100 rounded-lg"><TrendingDown size={16} /></span>
                  支出項目預算與實績
                </h5>
                <span className="text-[10px] font-bold text-slate-400">總計: {childRecords.filter(r => r.type === 'expense' && r.year === selectedYear).length} 筆</span>
              </div>
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    <tr>
                      <th className="p-3 pl-6">項目 / 頻率</th>
                      <th className="p-3 text-right">單次預算</th>
                      <th className="p-3 text-right">每月預留</th>
                      <th className="p-3 text-right">實際支出</th>
                      <th className="p-3 text-center">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {childRecords.filter(r => r.type === 'expense' && r.year === selectedYear).map(record => {
                      const overBudget = record.amount > (record.budgetAmount || 0) && (record.budgetAmount || 0) > 0;
                      return (
                        <tr key={record.id} className={`group hover:bg-rose-50/30 transition-colors ${overBudget ? 'bg-rose-50/20' : ''}`}>
                          <td className="p-3 pl-6">
                            <div className="flex items-center gap-2">
                              <p className="font-bold text-slate-800">{record.category}</p>
                              <span className="text-[8px] bg-slate-100 text-slate-500 px-1 rounded uppercase">{record.frequency}</span>
                            </div>
                            <p className="text-[10px] text-slate-400 font-mono">{record.date}</p>
                          </td>
                          <td className="p-3 text-right font-mono text-slate-400">${(record.budgetAmount || 0).toLocaleString()}</td>
                          <td className="p-3 text-right font-mono text-rose-400 text-xs">${(Math.floor(getMonthlyEquivalent(record.budgetAmount || 0, record.frequency)) || 0).toLocaleString()}</td>
                          <td className={`p-3 text-right font-black font-mono ${overBudget ? 'text-rose-600' : 'text-slate-900'}`}>
                            ${(record.amount || 0).toLocaleString()}
                            {overBudget && <span className="block text-[8px] font-black text-rose-500">EXCEEDED</span>}
                          </td>
                          <td className="p-3 text-center">
                            <button onClick={() => setDeleteTarget({ type: 'childRecords', id: record.id, name: record.category })} className="p-2 text-slate-200 hover:text-rose-500 transition-colors">
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
      </div>
      )}

      {/* AI Chat Sidebar */}
      <AnimatePresence>
        {aiChatOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setAiChatOpen(false)}
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 pointer-events-auto"
            />
            <motion.div 
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed top-0 right-0 h-full w-full max-w-md bg-white shadow-2xl z-[60] border-l border-slate-200 flex flex-col"
            >
              <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-gradient-to-tr from-indigo-600 to-violet-600 rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-200">
                    <Sparkles className="text-white" size={20} />
                  </div>
                  <div>
                    <h4 className="font-black text-slate-800">AI 育兒預算助理</h4>
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">目前在線</span>
                    </div>
                  </div>
                </div>
                <button onClick={() => setAiChatOpen(false)} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-white rounded-xl transition-all">
                  <X size={20} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/20 scroll-smooth">
                {aiMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center space-y-4 py-20 px-6">
                    <div className="w-20 h-20 bg-indigo-50 rounded-full flex items-center justify-center">
                      <MessageSquare className="text-indigo-400" size={40} />
                    </div>
                    <div>
                      <h5 className="font-bold text-slate-900">需要育兒理財建議嗎？</h5>
                      <p className="text-sm text-slate-500 mt-2">我可以分析您的收支資料，給您省錢或補助申請的具體方向。</p>
                    </div>
                    <div className="grid grid-cols-1 gap-2 w-full pt-4">
                      {['怎麼存更多錢？', '分析目前的預算狀況', '有哪些政府補助可以申請？'].map((q) => (
                        <button 
                          key={q}
                          onClick={() => { setAiInput(q); }}
                          className="p-3 text-left bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:border-indigo-400 hover:text-indigo-600 transition-all shadow-sm"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  aiMessages.map((msg, i) => (
                    <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[85%] p-4 rounded-2xl text-sm ${
                        msg.role === 'user' 
                          ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-100' 
                          : 'bg-white border border-slate-200 text-slate-800 shadow-sm'
                      } [&>p]:mb-4 last:[&>p]:mb-0 [&>ul]:list-disc [&>ul]:pl-5 [&>ul]:mb-4 [&>h3]:text-lg [&>h3]:font-bold [&>h3]:mb-2 [&>h4]:text-md [&>h4]:font-bold [&>h4]:mb-2 [&>ol]:list-decimal [&>ol]:pl-5 [&>ol]:mb-4 break-words`}>
                        <Markdown>{msg.content}</Markdown>
                      </div>
                    </div>
                  ))
                )}
                {isAiLoading && (
                  <div className="flex justify-start">
                    <div className="bg-white border border-slate-200 p-4 rounded-2xl flex items-center gap-3">
                      <div className="flex gap-1">
                        <div className="w-1.5 h-1.5 bg-slate-300 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                        <div className="w-1.5 h-1.5 bg-slate-300 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                        <div className="w-1.5 h-1.5 bg-slate-300 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                      </div>
                      <span className="text-xs text-slate-400 font-bold uppercase tracking-widest">思考中...</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="p-6 bg-white border-t border-slate-100">
                <div className="relative">
                  <textarea 
                    value={aiInput}
                    onChange={(e) => setAiInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleAiChat();
                      }
                    }}
                    placeholder="輸入您的問題..."
                    className="w-full p-4 pr-12 bg-slate-50 border-2 border-slate-100 rounded-2xl text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all resize-none max-h-32"
                    rows={1}
                  />
                  <button 
                    onClick={handleAiChat}
                    disabled={!aiInput.trim() || isAiLoading}
                    className="absolute right-3 bottom-3 p-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:bg-slate-300 transition-all shadow-lg shadow-indigo-100"
                  >
                    <Send size={18} />
                  </button>
                </div>
                <p className="text-[10px] text-center text-slate-400 mt-4 font-bold uppercase tracking-widest">
                  AI 生成內容僅供參考，請以實體合約與政府公告為準
                </p>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};


const GenericPage = ({ title, icon: Icon, type }: { title: string, icon: any, type: string }) => {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
          <Icon size={28} className="text-indigo-600" />
          {title}
        </h2>
        <button className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors">
          <Plus size={20} /> 新增項目
        </button>
      </div>
      <div className="bg-white p-12 rounded-xl shadow-sm border border-slate-200 text-center space-y-4">
        <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto">
          <Icon size={32} className="text-slate-300" />
        </div>
        <div>
          <h3 className="text-lg font-medium text-slate-700">{title} 功能開發中</h3>
          <p className="text-slate-500">這裡將會顯示您的{title}詳細資訊與管理介面。</p>
        </div>
      </div>
    </div>
  );
};

const SelfRetirementTab = ({ user, setDeleteTarget }: { user: User, setDeleteTarget: (target: any) => void }) => {
  const [salaries, setSalaries] = useState<SalaryRecord[]>([]);
  const [retireConfig, setRetireConfig] = useState({
    birthDate: '1988-09-27', // 民國77年9月27日
    startDate: '2022-11-11', // 民國111年11月11日
    retirementDate: '2053-11-11', // 預設退休日
    customBasicPay: 0 // 可自訂本薪，0表示自動抓取
  });

  useEffect(() => {
    const targetUids = getAppTargetUids(user);
    const q = query(collection(db, 'salaryRecords'));
    const unsub = onSnapshot(q, (snap) => {
      let recs: SalaryRecord[] = [];
      snap.forEach(d => {
        const data = d.data();
        if (user?.email === 'guest@example.com' || !data.uid || targetUids.includes(data.uid)) {
          recs.push({ ...data, id: d.id } as SalaryRecord);
        }
      });
      recs.sort((a,b) => b.date.localeCompare(a.date));
      setSalaries(recs);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'salaryRecords');
    });
    return () => unsub();
  }, [user.uid]);

  const getAverageBasicPay = () => {
    if (salaries.length === 0) return 0;
    // 取最後15年 (最高 180 個月) 的平均本薪
    const recordsToUse = salaries.slice(0, 180);
    const sum = recordsToUse.reduce((acc, curr) => acc + (curr.basicPay || 0), 0);
    return Math.round(sum / recordsToUse.length);
  };

  const autoBasicPay = getAverageBasicPay();
  const basicPay = retireConfig.customBasicPay || autoBasicPay;

  const calculateDelta = (startStr: string, endStr: string) => {
    const s = new Date(startStr);
    const e = new Date(endStr);
    if (isNaN(s.getTime()) || isNaN(e.getTime()) || s > e) return { years: 0, months: 0, days: 0, decimal: 0 };
    
    let years = e.getFullYear() - s.getFullYear();
    let months = e.getMonth() - s.getMonth();
    let days = e.getDate() - s.getDate();

    if (days < 0) {
      months -= 1;
      const prevMonth = new Date(e.getFullYear(), e.getMonth(), 0);
      days += prevMonth.getDate();
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }
    
    const decimal = years + (months / 12) + (days / 365.25);
    return { years, months, days, decimal };
  };

  const serviceDelta = calculateDelta(retireConfig.startDate, retireConfig.retirementDate);
  const yearsOfService = serviceDelta.decimal;
  
  const ageDelta = calculateDelta(retireConfig.birthDate, retireConfig.retirementDate);
  const ageAtRetirement = ageDelta.decimal;

  const getRocYear = (dateStr: string) => {
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? 0 : d.getFullYear() - 1911;
  };
  const retireRocYear = getRocYear(retireConfig.retirementDate);

  // 計算一次養老給付 (公保)
  const maxInsuranceMonths = 42;
  const insuranceMonths = Math.min(maxInsuranceMonths, yearsOfService * 1.2);
  const insuranceLumpSum = basicPay * insuranceMonths;

  // 計算月退休金 (舊制/確定給付制)
  const basePensionAmount = basicPay * 2;
  let replacementRatio = 0;
  if (yearsOfService >= 15 && ageAtRetirement >= 65) {
    // 依據118.1.1以後的標準，滿15年為30%，此後每年增加1.5%，最高40年67.5%
    replacementRatio = Math.min(67.5, 30 + Math.max(0, yearsOfService - 15) * 1.5);
  } else if (yearsOfService >= 15 && ageAtRetirement < 65) {
     // 減額月退休金預估 (這邊簡單帶入未達65歲不符合支領全額月退標準)
     // 實際減額是每提前一年減額4%，最多減20%
     const earlyYears = Math.min(5, Math.ceil(65 - ageAtRetirement));
     let baseRatio = Math.min(67.5, 30 + Math.max(0, yearsOfService - 15) * 1.5);
     replacementRatio = baseRatio * (1 - (earlyYears * 0.04));
  }
  const monthlyPension = basePensionAmount * (replacementRatio / 100);
  const lumpSumPension = basePensionAmount * 1.5 * yearsOfService; // 一般一次退休金公式(近似)

  // 退職所得稅試算 (公保全額免稅，退撫依月領或一次領計算)
  const annualAnnuityExemption = 859000;
  let monthlyTaxableIncomeAnnual = Math.max(0, (monthlyPension * 12) - annualAnnuityExemption);

  const exemptionThreshold1 = 198000 * yearsOfService;
  const exemptionThreshold2 = 398000 * yearsOfService;
  let lumpSumTaxableIncome = 0;
  if (lumpSumPension > exemptionThreshold2) {
    lumpSumTaxableIncome = ((exemptionThreshold2 - exemptionThreshold1) / 2) + (lumpSumPension - exemptionThreshold2);
  } else if (lumpSumPension > exemptionThreshold1) {
    lumpSumTaxableIncome = (lumpSumPension - exemptionThreshold1) / 2;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <Coffee size={28} className="text-indigo-600" />
            退休規劃與試算
          </h2>
          <p className="text-sm text-slate-500">111年任職適用舊制(確定給付制)退休俸與公保試算</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 設定區塊 */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm space-y-6 lg:col-span-1">
          <h3 className="font-bold text-slate-700 flex items-center gap-2 border-b pb-2">
            <Settings size={18} /> 個人參數設定
          </h3>
          
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-bold text-slate-600 mb-1">出生日期</label>
              <input type="date" className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl" value={retireConfig.birthDate} onChange={e => setRetireConfig({...retireConfig, birthDate: e.target.value})} />
            </div>
            
            <div>
              <label className="block text-sm font-bold text-slate-600 mb-1">任職日期</label>
              <input type="date" className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl" value={retireConfig.startDate} onChange={e => setRetireConfig({...retireConfig, startDate: e.target.value})} />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-600 mb-1">預計退休日期</label>
              <input type="date" className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl" value={retireConfig.retirementDate} onChange={e => setRetireConfig({...retireConfig, retirementDate: e.target.value})} />
            </div>

            <div className="pt-2 border-t border-slate-100">
              <label className="block text-sm font-bold text-slate-600 mb-1">計算基準本薪 (自動計算最後15年平均)</label>
              <div className="flex gap-2">
                <input type="number" className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl" value={retireConfig.customBasicPay || autoBasicPay} onChange={e => setRetireConfig({...retireConfig, customBasicPay: Number(e.target.value)})} placeholder={`最後15年平均: ${autoBasicPay}`} />
                {retireConfig.customBasicPay > 0 && (
                  <button onClick={() => setRetireConfig({...retireConfig, customBasicPay: 0})} className="px-3 bg-slate-200 text-slate-600 rounded-xl hover:bg-slate-300 text-xs font-bold transition-colors">
                    重置
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 試算結果區塊 */}
        <div className="lg:col-span-2 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-gradient-to-br from-indigo-500 to-indigo-700 p-6 rounded-2xl text-white shadow-lg relative overflow-hidden">
              <div className="absolute top-0 right-0 -mr-4 -mt-4 opacity-10">
                <Coffee size={120} />
              </div>
              <h4 className="text-indigo-100 font-medium mb-1">預估月退休金 (滿15年)</h4>
              <div className="text-3xl font-black mb-2 flex items-baseline gap-1">
                ${yearsOfService >= 15 ? Math.round(monthlyPension).toLocaleString() : 0} <span className="text-sm font-medium opacity-80">/ 月</span>
              </div>
              <div className="text-xs text-indigo-200">
                {yearsOfService >= 15 && ageAtRetirement >= 65 ? '適用確定給付制月退 (滿65歲起支)' : 
                 yearsOfService >= 15 && ageAtRetirement < 65 ? `未滿65歲，適用減額月退 (按比例核扣)` :
                 '年資未滿15年，僅能支領一次退休金'}
              </div>
            </div>

            <div className="bg-gradient-to-br from-emerald-500 to-teal-700 p-6 rounded-2xl text-white shadow-lg relative overflow-hidden">
              <div className="absolute top-0 right-0 -mr-4 -mt-4 opacity-10">
                <ShieldCheck size={120} />
              </div>
              <h4 className="text-emerald-100 font-medium mb-1">公保一次養老給付</h4>
              <div className="text-3xl font-black mb-2 flex items-baseline gap-1">
                ${Math.round(insuranceLumpSum).toLocaleString()} <span className="text-sm font-medium opacity-80">一次領</span>
              </div>
              <div className="text-xs text-emerald-100">
                依據保險年資最高發給 42 個月
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm space-y-6">
            <h3 className="font-bold text-slate-700 flex items-center gap-2 border-b pb-2">
              <HelpCircle size={18} /> 計算式解析與參數
            </h3>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                <div className="text-xs text-slate-500 font-bold mb-1">退休時實歲</div>
                <div className="text-xl font-black text-slate-700">{Math.floor(ageAtRetirement)} 歲</div>
                <div className="text-[10px] text-slate-400 mt-1">{ageDelta.years}年{ageDelta.months}個月{ageDelta.days}天</div>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                <div className="text-xs text-slate-500 font-bold mb-1">推算精確年資</div>
                <div className="text-xl font-black text-indigo-600">{yearsOfService.toFixed(2)} 年</div>
                <div className="text-[10px] text-slate-400 mt-1">{serviceDelta.years}年{serviceDelta.months}個月{serviceDelta.days}天</div>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                <div className="text-xs text-slate-500 font-bold mb-1">退休金基準</div>
                <div className="text-xl font-black text-slate-700">${basePensionAmount.toLocaleString()}</div>
                <div className="text-[10px] text-slate-400 mt-1">本薪 x 2</div>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                <div className="text-xs text-slate-500 font-bold mb-1">所得替代率</div>
                <div className="text-xl font-black text-rose-600">{replacementRatio.toFixed(2)}%</div>
                <div className="text-[10px] text-slate-400 mt-1">{ageAtRetirement < 65 ? '含提前退休減額' : '上限 67.5%'}</div>
              </div>
            </div>

            <div className="space-y-4 text-sm bg-slate-50 p-4 rounded-xl border border-slate-100">
              <div className="flex gap-3">
                <div className="font-bold text-slate-700 min-w-[80px]">月退休金:</div>
                <div className="text-slate-600 font-mono flex-1">
                  {yearsOfService >= 15 ? (
                    <>
                      <div className="flex justify-between items-center bg-white p-2 rounded border border-slate-200">
                        <span>{basicPay.toLocaleString()} (本薪) × 2 × {replacementRatio.toFixed(2)}% (替代率) = </span>
                        <span className="font-black text-indigo-600 text-lg">${Math.round(monthlyPension).toLocaleString()}</span>
                      </div>
                    </>
                  ) : (
                    <span className="text-rose-500">年資未滿15年不符月退資格。一次退約為 ${(Math.round(lumpSumPension)).toLocaleString()}</span>
                  )}
                </div>
              </div>

              <div className="flex gap-3">
                <div className="font-bold text-slate-700 min-w-[80px]">公保給付:</div>
                <div className="text-slate-600 font-mono flex-1">
                  <div className="flex justify-between items-center bg-white p-2 rounded border border-slate-200">
                    <span>{basicPay.toLocaleString()} (本薪) × {insuranceMonths.toFixed(2)} 個月 (基數) = </span>
                    <span className="font-black text-emerald-600 text-lg">${Math.round(insuranceLumpSum).toLocaleString()}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-100 p-6 rounded-2xl text-sm text-slate-600 leading-relaxed mt-4">
              <h4 className="font-bold text-slate-700 flex items-center gap-2 mb-3">
                <FileText size={16} className="text-rose-500" /> 退職所得稅負評估 (僅適用退撫金，公保一次給付免稅)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                  <div className="font-bold text-slate-700 mb-2">選項一：一次領取</div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">預估領取總額</span>
                      <span className="font-medium">${Math.round(lumpSumPension).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">免稅額度 (19.8萬 × 年資)</span>
                      <span className="font-medium">${Math.round(exemptionThreshold1).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">半數課稅上限 (39.8萬 × 年資)</span>
                      <span className="font-medium">${Math.round(exemptionThreshold2).toLocaleString()}</span>
                    </div>
                    <div className="pt-2 mt-2 border-t border-slate-200">
                      <div className="flex justify-between text-sm font-bold">
                        <span className="text-rose-600">應申報退職所得</span>
                        <span className="text-rose-600">${Math.round(lumpSumTaxableIncome).toLocaleString()}</span>
                      </div>
                    </div>
                    {yearsOfService >= 15 && <p className="text-[10px] text-slate-400 mt-2">＊您符合月退資格，若選擇一次領，則依上列計算應稅所得。</p>}
                  </div>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                  <div className="font-bold text-slate-700 mb-2">選項二：分期領取 (月領)</div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">預估首年領取總額</span>
                      <span className="font-medium">${Math.round(monthlyPension * 12).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">每年免稅額</span>
                      <span className="font-medium">${annualAnnuityExemption.toLocaleString()}</span>
                    </div>
                    <div className="pt-2 mt-2 border-t border-slate-200">
                      <div className="flex justify-between text-sm font-bold">
                        <span className="text-rose-600">應申報退職所得 (年)</span>
                        <span className="text-rose-600">${Math.round(monthlyTaxableIncomeAnnual).toLocaleString()}</span>
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-2">＊如領取金額未超過85.9萬元/年，則免申報。</p>
                  </div>
                </div>
              </div>
            </div>
            
            <p className="text-xs text-slate-400 leading-relaxed italic mt-4">
              <strong>備註與參考法規：</strong><br />
              1. 111 年任職者適用修正後之舊制 (確定給付制)。112/7/1 後初任人員始適用確定提撥制 (新制)。<br />
              2. 預設滿 65 歲為月退法定起支年齡。<br />
              3. 所得替代率依據年改法案最終調降標準 (自 118 年起適用)。滿 15 年為 30%，之後每年增加 1.5%，最高滿 40 年為 67.5%。<br />
              4. 年資計算已精確至日數換算小數年。此試算系統僅依現行法規估算，最終給付與年資進位以權責機關核定為準。
            </p>

          </div>
        </div>
      </div>
    </div>
  );
};

const LABOR_FUND_HISTORY = [
  { year: 2025, return: 15.60 },
  { year: 2024, return: 16.16 },
  { year: 2023, return: 12.60 },
  { year: 2022, return: -6.67 },
  { year: 2021, return: 9.66 },
  { year: 2020, return: 6.94 },
  { year: 2019, return: 11.45 },
  { year: 2018, return: -2.07 },
  { year: 2017, return: 7.93 },
  { year: 2016, return: 3.23 },
  { year: 2015, return: -0.09 },
  { year: 2014, return: 6.38 },
  { year: 2013, return: 5.68 },
  { year: 2012, return: 5.02 }
];

const WifeRetirementTab = ({ 
  user, 
  retireConfig: propConfig, 
  setRetireConfig: propSetRetireConfig,
  calculatedRetirement: propCalculated 
}: { 
  user: User, 
  retireConfig?: any, 
  setRetireConfig?: (config: any) => void,
  calculatedRetirement?: any
}) => {
  // 內部狀態作為回退（針對從 RetirementPage 獨立進入的情況）
  const [internalConfig, setInternalConfig] = useWifeRetireConfig(user);

  const retireConfig = propConfig || internalConfig;
  const setRetireConfig = propSetRetireConfig || setInternalConfig;
  
  // 計算結果回退
  const calculatedRetirement = propCalculated || calculateWifeRetirementLogic(retireConfig);

  const {
    totalMonthlyRetirement,
    laborInsurancePension,
    laborPensionMonthly,
    futureBalance,
    totalYears,
    currentAge,
    yearsToRetire,
    annualContribution,
    exemptionThreshold1,
    exemptionThreshold2,
    lumpSumTaxableIncome,
    annualAnnuityExemption,
    monthlyTaxableIncomeAnnual
  } = calculatedRetirement;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-rose-700 flex items-center gap-2">
            <Heart size={28} className="text-rose-500" />
            老婆退休規劃 (勞保/勞退)
          </h2>
          <p className="text-sm text-slate-500">基於勞工保險及勞退新制計算退休金</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 設定區塊 */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm space-y-6 lg:col-span-1">
          <h3 className="font-bold text-slate-700 flex items-center gap-2 border-b pb-2">
            <Settings size={18} /> 參數設定
          </h3>
          
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-bold text-slate-600 mb-1">出生日期</label>
              <input type="date" className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl" value={retireConfig.birthDate} onChange={e => setRetireConfig({...retireConfig, birthDate: e.target.value})} />
              <div className="text-xs text-slate-400 mt-1">目前年齡: {currentAge} 歲</div>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-600 mb-1">預計退休年齡</label>
              <input type="number" className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl" value={retireConfig.retirementAge} onChange={e => setRetireConfig({...retireConfig, retirementAge: Number(e.target.value)})} />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-600 mb-1">目前累計勞保年資 (年)</label>
              <input type="number" step="0.1" className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl" value={retireConfig.accumulatedYears} onChange={e => setRetireConfig({...retireConfig, accumulatedYears: Number(e.target.value)})} />
              <div className="text-xs text-rose-500 font-medium mt-1">＊系統已依據高師大、義守大學等投保紀錄，預設約 10.5 年</div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <label className="block text-sm font-bold text-slate-600 mb-1">最高60個月平均薪資</label>
              <input type="number" className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl" value={retireConfig.avgSalary60} onChange={e => setRetireConfig({...retireConfig, avgSalary60: Number(e.target.value)})} />
              <div className="text-xs text-slate-400 mt-1">勞保最高投保級距為 45,800</div>
            </div>
            
            <div>
              <label className="block text-sm font-bold text-slate-600 mb-1">目前勞退專戶餘額 (選填)</label>
              <input type="number" className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl" value={retireConfig.laborPensionBalance} onChange={e => setRetireConfig({...retireConfig, laborPensionBalance: Number(e.target.value)})} />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">提撥級距 (最高15萬)</label>
                <input type="number" className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm" value={retireConfig.currentSalary} onChange={e => setRetireConfig({...retireConfig, currentSalary: Number(e.target.value)})} />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">預估年化報酬(%)</label>
                <input type="number" step="0.1" className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm" value={retireConfig.expectedReturn} onChange={e => setRetireConfig({...retireConfig, expectedReturn: Number(e.target.value)})} />
              </div>
            </div>
          </div>
        </div>

        {/* 試算結果區塊 */}
        <div className="lg:col-span-2 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-3 bg-gradient-to-br from-rose-500 to-pink-700 p-6 rounded-2xl text-white shadow-lg relative overflow-hidden flex items-center justify-between">
              <div className="absolute top-0 right-0 -mr-4 -mt-4 opacity-10">
                <Heart size={140} />
              </div>
              <div className="z-10">
                <h4 className="text-rose-100 font-medium mb-1">預估總計每月退休金</h4>
                <div className="text-4xl font-black mb-2 flex items-baseline gap-1">
                  ${Math.round(totalMonthlyRetirement).toLocaleString()} <span className="text-sm font-medium opacity-80">/ 月</span>
                </div>
                <div className="text-sm text-rose-100">包含勞保老年年金與勞退新制按月撥領</div>
              </div>
            </div>

            <div className="bg-white border border-slate-100 p-5 rounded-2xl shadow-sm">
              <h4 className="text-slate-500 text-sm font-bold mb-2">① 勞保老年年金 (月領)</h4>
              <div className="text-2xl font-black text-rose-600">${Math.round(laborInsurancePension).toLocaleString()}</div>
              <div className="text-xs text-slate-400 mt-2">
                以總年資 {totalYears.toFixed(1)} 年計算<br/>公式: 平均薪資 × 年資 × 1.55%
              </div>
            </div>

            <div className="bg-white border border-slate-100 p-5 rounded-2xl shadow-sm">
              <h4 className="text-slate-500 text-sm font-bold mb-2">② 勞退新制 (月領粗估)</h4>
              <div className="text-2xl font-black text-indigo-600">${Math.round(laborPensionMonthly).toLocaleString()}</div>
              <div className="text-xs text-slate-400 mt-2">
                至 {retireConfig.retirementAge} 歲預估本息和:<br/>
                ${Math.round(futureBalance).toLocaleString()} <br/>
                (按餘命20年攤提)
              </div>
            </div>

            <div className="bg-white border border-slate-100 p-5 rounded-2xl shadow-sm">
              <h4 className="text-slate-500 text-sm font-bold mb-2">預估勞退本息累積</h4>
              <div className="text-2xl font-black text-emerald-600">${Math.round(futureBalance).toLocaleString()}</div>
              <div className="text-xs text-slate-400 mt-2">
                每年提撥約 ${(annualContribution).toLocaleString()}<br/>
                複利成長 {yearsToRetire} 年
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-100 p-6 rounded-2xl shadow-sm text-sm text-slate-600 leading-relaxed mt-4">
            <h4 className="font-bold text-slate-700 flex items-center gap-2 mb-3">
              <FileText size={16} className="text-rose-500" /> 退職所得稅負評估 (僅適用勞退，不含勞保)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                <div className="font-bold text-slate-700 mb-2">選項一：一次領取</div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">預估領取總額</span>
                    <span className="font-medium">${Math.round(futureBalance).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">免稅額度 (19.8萬 × 年資)</span>
                    <span className="font-medium">${Math.round(exemptionThreshold1).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">半數課稅上限 (39.8萬 × 年資)</span>
                    <span className="font-medium">${Math.round(exemptionThreshold2).toLocaleString()}</span>
                  </div>
                  <div className="pt-2 mt-2 border-t border-slate-200">
                    <div className="flex justify-between text-sm font-bold">
                      <span className="text-rose-600">應申報退職所得</span>
                      <span className="text-rose-600">${Math.round(lumpSumTaxableIncome).toLocaleString()}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                <div className="font-bold text-slate-700 mb-2">選項二：分期領取 (月領)</div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">預估首年領取總額</span>
                    <span className="font-medium">${Math.round(laborPensionMonthly * 12).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">每年免稅額</span>
                    <span className="font-medium">${annualAnnuityExemption.toLocaleString()}</span>
                  </div>
                  <div className="pt-2 mt-2 border-t border-slate-200">
                    <div className="flex justify-between text-sm font-bold">
                      <span className="text-rose-600">應申報退職所得 (年)</span>
                      <span className="text-rose-600">${Math.round(monthlyTaxableIncomeAnnual).toLocaleString()}</span>
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-2">＊如領取金額未超過85.9萬元/年，則免申報。</p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-100 p-6 rounded-2xl shadow-sm text-sm text-slate-600 leading-relaxed mt-4">
            <h4 className="font-bold text-slate-700 flex items-center gap-2 mb-3">
              <TrendingUp size={16} className="text-indigo-500" /> 勞工退休金基金歷史收益 (2012-2025)
            </h4>
            <p className="mb-4 text-xs text-slate-500">
              透過過去 14 年的歷史年化報酬率資料分析，勞工退休金基金的平均幾何年化報酬率約為 <strong className="text-indigo-600 font-bold">6.36%</strong>。系統已預設以此為基準計算未來勞退收益。
            </p>
            <div className="overflow-x-auto custom-scrollbar pb-2">
              <div className="flex gap-2 min-w-max">
                {LABOR_FUND_HISTORY.map((item, idx) => (
                  <div key={idx} className="bg-slate-50 border border-slate-100 rounded-lg p-2 min-w-[70px] text-center">
                    <div className="text-[10px] text-slate-400 font-bold mb-1 border-b border-slate-200 pb-1">{item.year}</div>
                    <div className={`font-bold text-sm ${item.return >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                      {item.return > 0 ? '+' : ''}{item.return}%
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-100 p-6 rounded-2xl shadow-inner text-sm text-slate-600 leading-relaxed">
            <h4 className="font-bold text-slate-700 flex items-center gap-2 mb-3">
              <HelpCircle size={16} /> 試算公式與假定條件
            </h4>
            <ul className="space-y-2 list-disc list-inside marker:text-rose-400">
              <li><strong>勞保年金擇優發給：</strong> 系統將自動比較「平均月薪×年資×0.775%+3000」與「平均月薪×年資×1.55%」，取較高者發給。</li>
              <li><strong>勞工退休金 (勞退新制)：</strong> 勞保局有專戶儲存雇主每月提繳之6%及個人自提。此處假設至退休前持續每月提撥、且帳戶以固定複利成長，到期後以簡易年金法轉換為月退額。</li>
              <li><strong>法定退休年齡：</strong> 勞保年金法定請領年齡逐步提高至65歲。勞退新制則滿60歲即可請領。此試算以使用者設定之「預計退休年齡」同步啟用月退計算。</li>
              <li><strong>各階段歷史投保紀錄總結：</strong> 已合併高市關懷協會、華群、高師大、臺南大學、萬寶華、義守大學等投遞紀錄，推估截至目前約 10.5 年。未來會將距離退休的年份自動加上去計算。</li>
            </ul>
          </div>

        </div>
      </div>
    </div>
  );
};

const RetirementPage = ({ user, setDeleteTarget }: { user: User, setDeleteTarget?: (target: any) => void }) => {
  const [activeTab, setActiveTab] = useState<'self' | 'wife'>('self');

  return (
    <div className="space-y-6">
      <div className="flex gap-2 p-1 bg-slate-200/50 rounded-xl w-fit">
        <button
          onClick={() => setActiveTab('self')}
          className={`px-6 py-2.5 rounded-lg text-sm font-bold transition-all ${activeTab === 'self' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'}`}
        >
          自己的退休規劃
        </button>
        <button
          onClick={() => setActiveTab('wife')}
          className={`px-6 py-2.5 rounded-lg text-sm font-bold transition-all flex items-center gap-1.5 ${activeTab === 'wife' ? 'bg-white text-rose-600 shadow-sm' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'}`}
        >
          <Heart size={16} className={activeTab === 'wife' ? 'text-rose-500' : ''} /> 老婆的退休金
        </button>
      </div>

      {activeTab === 'self' && <SelfRetirementTab user={user} setDeleteTarget={setDeleteTarget || (() => {})} />}
      {activeTab === 'wife' && <WifeRetirementTab user={user} />}
    </div>
  );
};

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [activeTheme, setActiveTheme] = useState<'neo' | 'midnight' | 'minimalist'>('neo');
  const [windowWidth, setWindowWidth] = useState(window.innerWidth);
  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth >= 768);
  const [user, setUser] = useState<any>({ uid: 'default-user', email: 'guest@example.com' });
  const [loading, setLoading] = useState(false);

  // Handle direct page navigation from URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const page = params.get('page') as TabId;
    if (page && ((TABS as any).some((t: any) => t.id === page) || page === 'wife-salary')) {
      setActiveTab(page);
    }
  }, []);

  // Handle window resize for sidebar
  useEffect(() => {
    const handleResize = () => {
      setWindowWidth(window.innerWidth);
      if (window.innerWidth < 768 && isSidebarOpen) {
        setIsSidebarOpen(false);
      } else if (window.innerWidth >= 768 && !isSidebarOpen) {
        setIsSidebarOpen(true);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isSidebarOpen]);

  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [loginError, setLoginError] = useState('');
  const [isLoginLoading, setIsLoginLoading] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [isGuestPreview, setIsGuestPreview] = useState(true);

  // Global Summary States
  const [summary, setSummary] = useState({ banks: 0, stocks: 0, funds: 0, debt: 0, loans: 0, stockBreakdown: { total: 0, firstrade: 0, cathay: 0 } });
  const [deleteTarget, setDeleteTarget] = useState<{ type: string, id: string, name: string } | null>(null);

  const themes = {
    neo: {
      bg: 'bg-slate-50',
      sidebar: 'bg-white border-slate-200',
      content: 'bg-white/90 border border-white shadow-sm rounded-[2.5rem]',
      accent: 'indigo-600',
      text: 'text-slate-800'
    },
    midnight: {
      bg: 'bg-slate-950',
      sidebar: 'bg-slate-900 border-slate-800',
      content: 'bg-slate-900 border border-slate-800 shadow-2xl rounded-3xl',
      accent: 'violet-500',
      text: 'text-slate-100'
    },
    minimalist: {
      bg: 'bg-[#fcfaf7]',
      sidebar: 'bg-white border-orange-100',
      content: 'bg-white border border-orange-50 shadow-sm rounded-xl',
      accent: 'amber-600',
      text: 'text-slate-900'
    }
  };

  const currentTheme = themes[activeTheme];

  // Custom Modal Component
  const ConfirmationModal = ({ isOpen, onClose, onConfirm, message }: { isOpen: boolean, onClose: () => void, onConfirm: () => void, message: string }) => {
    if (!isOpen) return null;
    return (
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl w-full max-w-sm p-6 shadow-2xl text-center">
          <div className="w-14 h-14 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle size={24} />
          </div>
          <h3 className="text-lg font-bold text-slate-800 mb-2">確認刪除</h3>
          <p className="text-slate-600 mb-6">{message}</p>
          <div className="flex gap-3">
            <button onClick={onClose} className="flex-1 py-3 px-4 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200">取消</button>
            <button 
              onClick={async () => {
                await onConfirm();
                onClose();
              }} 
              className="flex-1 py-3 px-4 bg-rose-600 text-white font-bold rounded-xl hover:bg-rose-700 active:scale-95 transition-transform"
            >
              確認刪除
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Data Migration from LocalStorage to Firestore
  useEffect(() => {
    if (loading) return;
    
    const migrateData = async () => {
      const keys = ['salaryRecords', 'bankAccounts', 'creditCards', 'stocks', 'funds', 'budgets', 'yearlyStandards', 'taxes', 'taxStandards'];
      const currentUid = user.uid;
      
      for (const key of keys) {
        try {
          const localData = localStorage.getItem(key);
          if (localData) {
            const items = JSON.parse(localData);
            if (Array.isArray(items) && items.length > 0) {
              console.log(`Migrating ${items.length} items from localStorage for ${key}`);
              const collectionRef = collection(db, key);
              for (const item of items) {
                const { id, ...data } = item;
                await addDoc(collectionRef, { ...data, uid: currentUid, _migratedFromLocal: true });
              }
              localStorage.removeItem(key);
            }
          }
        } catch (e) {
          console.error(`Failed to migrate ${key}:`, e);
        }
      }
    };
    
    migrateData();
  }, [user.uid, loading]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (authUser) => {
      if (authUser) {
        setUser(authUser);
      } else {
        setUser({ uid: 'default-user', email: 'guest@example.com' });
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    
    const targetUids = getAppTargetUids(user);
    
    const unsubBanks = onSnapshot(query(collection(db, 'bankAccounts')), s => {
      const allData = s.docs.map(d => d.data() as BankAccount);
      const data = allData.filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid));
      const assets = data.filter(d => d.type !== 'loan').reduce((acc, d) => acc + (d.balance || 0), 0);
      const loans = data.filter(d => d.type === 'loan').reduce((acc, d) => acc + (d.balance || d.loanRemaining || 0), 0);
      setSummary(prev => ({ ...prev, banks: assets, loans: loans }));
    }, err => {
      console.warn("Banks Snapshot Permission Error (Expected if just logged out):", err);
    });
    const unsubStocks = onSnapshot(query(collection(db, 'stocks')), s => {
      setSummary(prev => {
        const stocksResult = s.docs
          .map(d => d.data() as Stock)
          .filter(r => user?.email === 'guest@example.com' || !(r as any).uid || targetUids.includes((r as any).uid))
          .reduce((acc, d) => {
          const val = (d.shares * d.currentPrice || 0);
          const isUsd = d.source === 'Firstrade';
          const convVal = isUsd ? val * 32.5 : val;
          return {
            total: acc.total + convVal,
            firstrade: acc.firstrade + (isUsd ? convVal : 0),
            cathay: acc.cathay + (d.source === 'Cathay' ? convVal : 0)
          };
        }, { total: 0, firstrade: 0, cathay: 0 });
        return { ...prev, stocks: stocksResult.total, stockBreakdown: stocksResult };
      });
    }, err => {
      console.warn("Stocks Snapshot Permission Error:", err);
    });
    const unsubFunds = onSnapshot(query(collection(db, 'funds')), s => {
      const data = s.docs
        .map(d => d.data() as Fund)
        .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid));
      setSummary(prev => ({ ...prev, funds: data.reduce((acc, d) => acc + (d.currentValue || 0), 0) }));
    }, err => {
      console.warn("Funds Snapshot Permission Error:", err);
    });
    const unsubDebt = onSnapshot(query(collection(db, 'creditCards')), s => {
      const data = s.docs
        .map(d => d.data() as CreditCard)
        .filter(r => user?.email === 'guest@example.com' || !r.uid || targetUids.includes(r.uid));
      setSummary(prev => ({ ...prev, debt: data.reduce((acc, d) => acc + (d.currentBalance || 0), 0) }));
    }, err => {
      console.warn("Debt Snapshot Permission Error:", err);
    });
    
    return () => {
      unsubBanks(); unsubStocks(); unsubFunds(); unsubDebt();
    };
  }, [user?.uid]);

  useEffect(() => {
    async function testConnection() {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if(error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration. ");
        }
      }
    }
    testConnection();
  }, []);

  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');

  const saveApiKey = () => {
    localStorage.setItem('GEMINI_API_KEY', apiKeyInput);
    setIsApiKeyModalOpen(false);
    alert('API Key 已儲存');
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoginLoading(true);
    setLoginError('');
    try {
      await signInWithEmailAndPassword(auth, loginForm.email, loginForm.password);
      setShowLoginModal(false);
      setLoginForm({ email: '', password: '' });
    } catch (error: any) {
      console.error('Email Login Error:', error);
      let msg = '登入失敗，請檢查帳號密碼。';
      if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') msg = '帳號或密碼錯誤。';
      if (error.code === 'auth/invalid-email') msg = '電子郵件格式不正確。';
      setLoginError(msg);
    } finally {
      setIsLoginLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setIsLoginLoading(true);
    setLoginError('');
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      setShowLoginModal(false);
    } catch (error: any) {
      console.error('Google Login Error:', error);
      setLoginError('Google 登入未完成或被瀏覽器阻擋，您可直接以預覽模式使用系統。');
    } finally {
      setIsLoginLoading(false);
    }
  };

  const handleLogin = () => {
    setLoginError('');
    setShowLoginModal(true);
  };

  const isGuest = !user || user.email === 'guest@example.com';

  const renderContent = () => {
    // 如果是老婆專屬頁面，不論是否登入都顯示
    if (activeTab === 'wife-salary') {
      const pageProps = { user: user || { uid: 'wife_guest_shared', email: 'guest@example.com' }, setDeleteTarget };
      return <WifeSalaryPage {...pageProps} />;
    }

    // 主系統：若未登入且使用者切換為顯示登入引導封面
    if (isGuest && !isGuestPreview) {
      return (
        <div className="min-h-[80vh] flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center space-y-8 max-w-xl w-full"
          >
            <div className="w-24 h-24 bg-indigo-600 text-white rounded-[2rem] flex items-center justify-center mx-auto shadow-2xl shadow-indigo-200">
              <Calculator size={48} />
            </div>
            <div className="space-y-4">
              <h1 className="text-4xl md:text-5xl font-black text-slate-800 tracking-tight">財務規劃系統</h1>
              <p className="text-slate-500 text-base md:text-lg">職涯與家庭財務管理工具，整合薪資、家庭與育兒預算、股票、基金、銀行及退休規劃。</p>
            </div>
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-4">
              <button 
                onClick={handleLogin}
                className="w-full sm:w-auto bg-indigo-600 text-white px-8 py-4 rounded-2xl font-black text-lg shadow-xl shadow-indigo-100 hover:bg-indigo-700 hover:shadow-indigo-200 transition-all active:scale-95 flex items-center justify-center gap-3"
              >
                <LogIn size={22} />
                立即登入系統
              </button>
              <button 
                onClick={() => setIsGuestPreview(true)}
                className="w-full sm:w-auto bg-white text-indigo-600 border-2 border-indigo-200 px-8 py-4 rounded-2xl font-black text-lg shadow-sm hover:bg-indigo-50 transition-all active:scale-95 flex items-center justify-center gap-3"
              >
                <LayoutDashboard size={22} />
                免登入直接進入系統畫面
              </button>
            </div>
            <div className="pt-4">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">快速進入功能模組</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { id: 'dashboard', label: '資產總覽' },
                  { id: 'budget', label: '預算及育兒規劃' },
                  { id: 'salary', label: '薪資記錄' },
                  { id: 'stocks', label: '股票與基金' }
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id as TabId);
                      setIsGuestPreview(true);
                    }}
                    className="p-3 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 hover:bg-indigo-50/40 transition-all shadow-sm"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="pt-8 grid grid-cols-3 gap-4 text-slate-400">
              <div className="space-y-2">
                <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center mx-auto shadow-sm"><ShieldCheck size={20} /></div>
                <p className="text-[10px] font-bold uppercase tracking-widest">安全加密</p>
              </div>
              <div className="space-y-2">
                <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center mx-auto shadow-sm"><BarChart3 size={20} /></div>
                <p className="text-[10px] font-bold uppercase tracking-widest">數據分析</p>
              </div>
              <div className="space-y-2">
                <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center mx-auto shadow-sm"><Coffee size={20} /></div>
                <p className="text-[10px] font-bold uppercase tracking-widest">自動化規劃</p>
              </div>
            </div>
          </motion.div>
        </div>
      );
    }

    const pageProps = { user, setDeleteTarget };
    switch (activeTab) {
      case 'dashboard': return <DashboardPage user={user} summary={summary} />;
      case 'salary': return <SalaryPage {...pageProps} />;
      case 'credit-cards': return <CreditCardPage {...pageProps} />;
      case 'banks': return <BankPage {...pageProps} />;
      case 'stocks': return <StockPage {...pageProps} />;
      case 'insurance': return <InsurancePage {...pageProps} />;
      case 'budget': return <BudgetPage {...pageProps} />;
      case 'tax': return <TaxPage {...pageProps} />;
      case 'retirement': return <RetirementPage {...pageProps} />;
      default: return <DashboardPage user={user} summary={summary} />;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <motion.div 
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
          className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full"
        />
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen md:h-screen bg-slate-50 flex flex-col md:flex-row overflow-x-hidden md:overflow-hidden relative">
        {/* Mobile Sidebar Overlay */}
        <AnimatePresence>
          {isSidebarOpen && windowWidth < 768 && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSidebarOpen(false)}
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[50]"
            />
          )}
        </AnimatePresence>

        {/* Sidebar */}
        {activeTab !== 'wife-salary' && (!isGuest || isGuestPreview) && (
          <motion.aside 
          initial={false}
          animate={{ 
            x: windowWidth < 768 && !isSidebarOpen ? '-100%' : 0,
            width: windowWidth < 768 ? '280px' : (isSidebarOpen ? '256px' : '0px'),
            padding: isSidebarOpen || windowWidth < 768 ? '24px' : '0px',
            opacity: isSidebarOpen || windowWidth < 768 ? 1 : 0
          }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
          className={`${currentTheme.sidebar} flex flex-col gap-4 flex-shrink-0 overflow-hidden z-[60] fixed inset-y-0 left-0 md:relative md:inset-auto transition-colors duration-500`}
        >
          <div className="flex items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className={`w-10 h-10 ${activeTheme === 'midnight' ? 'bg-violet-600' : 'bg-indigo-600'} rounded-xl flex items-center justify-center text-white shadow-lg flex-shrink-0 transition-colors`}>
                <Calculator size={24} />
              </div>
              <h1 className={`text-xl font-bold ${currentTheme.text} leading-tight whitespace-nowrap`}>
                財務規劃<br/><span className={activeTheme === 'midnight' ? 'text-violet-400' : 'text-indigo-600'}>系統</span>
              </h1>
            </div>
            <button 
              onClick={() => setIsSidebarOpen(false)}
              className={`p-2 ${activeTheme === 'midnight' ? 'text-slate-500 hover:text-violet-400' : 'text-slate-400 hover:text-indigo-600 hover:bg-indigo-50'} rounded-lg transition-colors flex-shrink-0`}
              title="隱藏側邊欄"
            >
              <PanelLeftClose size={20} />
            </button>
          </div>

          <div className={`p-4 ${activeTheme === 'midnight' ? 'bg-slate-800 border-slate-700' : 'bg-indigo-50/50 border-indigo-100/50'} rounded-2xl border space-y-3 min-w-[200px] transition-colors`}>
              <div>
                <p className={`text-[10px] font-bold ${activeTheme === 'midnight' ? 'text-slate-500' : 'text-indigo-400'} uppercase tracking-widest`}>目前淨資產</p>
                <p className={`text-xl font-black ${activeTheme === 'midnight' ? 'text-violet-400 font-mono tracking-tighter' : 'text-indigo-700'}`}>${Math.round(summary.banks + summary.stocks + summary.funds - (summary.debt + summary.loans)).toLocaleString()}</p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <div>
                  <p className="text-slate-400 font-bold text-[9px]">存款/投資</p>
                  <p className={`font-bold ${activeTheme === 'midnight' ? 'text-emerald-400' : 'text-emerald-600'}`}>${Math.round(summary.banks + summary.stocks + summary.funds).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-slate-400 font-bold text-[9px]">總負債</p>
                  <p className={`font-bold ${activeTheme === 'midnight' ? 'text-rose-400' : 'text-rose-500'}`}>${Math.round(summary.debt + summary.loans).toLocaleString()}</p>
                </div>
              </div>
            </div>
          
          <nav className="flex-1 min-h-0 flex flex-col gap-1 overflow-y-auto pr-2 pb-2">
            {TABS.map((tab) => {
              const Icon = {
                LayoutDashboard,
                Wallet,
                CreditCard: CreditCardIcon,
                Building2,
                TrendingUp,
                BarChart3,
                PieChart,
                FileText,
                ShieldCheck,
                FileSearch,
                Coffee,
                Heart
              }[tab.icon as string];

              const isActive = activeTab === tab.id;

              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id as TabId);
                    if (window.innerWidth < 768) setIsSidebarOpen(false);
                  }}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 ${
                    isActive 
                      ? `${activeTheme === 'midnight' ? 'bg-violet-600 text-white shadow-lg shadow-violet-500/20' : 'bg-indigo-50 text-indigo-600 shadow-sm'} font-semibold` 
                      : `${activeTheme === 'midnight' ? 'text-slate-500 hover:bg-slate-800 hover:text-slate-300' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-700'}`
                  }`}
                >
                  {Icon && <Icon size={20} />}
                  <span className="text-sm font-bold">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-auto space-y-2 min-w-[200px] shrink-0 pt-2">
            <div className={`p-4 ${activeTheme === 'midnight' ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-100'} rounded-xl border`}>
              <p className="text-xs text-slate-400 font-medium uppercase tracking-wider mb-1">目前身份</p>
              <div className="flex items-center justify-between gap-2 overflow-hidden">
                <p className={`text-sm font-semibold truncate ${currentTheme.text}`}>{user.email || '訪客'}</p>
                {user.email !== 'guest@example.com' ? (
                  <button onClick={() => signOut(auth)} className="text-slate-400 hover:text-rose-500 transition-colors" title="登出">
                    <LogOut size={16} />
                  </button>
                ) : (
                  <button onClick={handleLogin} className={`text-${activeTheme === 'midnight' ? 'violet-400' : 'indigo-600'} hover:opacity-80 transition-all`} title="登入">
                    <LogIn size={16} />
                  </button>
                )}
              </div>
            </div>
            <button 
              onClick={() => setIsApiKeyModalOpen(true)}
              className={`w-full flex items-center gap-3 px-4 py-3 ${activeTheme === 'midnight' ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-500 hover:bg-slate-50'} rounded-xl transition-all font-medium`}
            >
              <Settings size={20} />
              設定 API Key
            </button>
          </div>
        </motion.aside>
      )}

        {/* Login Modal */}
        {showLoginModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-white rounded-3xl p-8 w-full max-w-sm shadow-2xl space-y-5"
            >
              <div className="text-center space-y-2">
                <div className="w-16 h-16 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
                  <ShieldCheck size={32} />
                </div>
                <h3 className="text-2xl font-bold text-slate-800">系統登入</h3>
                <p className="text-slate-500 text-sm">請輸入帳號密碼或使用訪客預覽模式</p>
              </div>

              {loginError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-600 text-center">
                  {loginError}
                </div>
              )}

              <form onSubmit={handleEmailLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-1 ml-1">電子郵件 / 帳號</label>
                  <input 
                    type="email" 
                    required
                    value={loginForm.email}
                    onChange={(e) => setLoginForm({...loginForm, email: e.target.value})}
                    className="w-full p-4 bg-slate-50 border border-slate-100 rounded-2xl focus:bg-white focus:border-indigo-500 transition-all outline-none"
                    placeholder="example@gmail.com"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-1 ml-1">安全密碼</label>
                  <input 
                    type="password" 
                    required
                    value={loginForm.password}
                    onChange={(e) => setLoginForm({...loginForm, password: e.target.value})}
                    className="w-full p-4 bg-slate-50 border border-slate-100 rounded-2xl focus:bg-white focus:border-indigo-500 transition-all outline-none"
                    placeholder="輸入密碼"
                  />
                </div>
                <div className="pt-2 flex flex-col gap-2.5">
                  <button 
                    type="submit" 
                    disabled={isLoginLoading}
                    className="w-full bg-indigo-600 text-white py-3.5 rounded-2xl font-bold shadow-lg shadow-indigo-100 hover:bg-indigo-700 hover:shadow-indigo-200 transition-all active:scale-95 flex items-center justify-center gap-2"
                  >
                    {isLoginLoading ? <Loader2 className="animate-spin" size={20} /> : <LogIn size={20} />}
                    帳號密碼登入
                  </button>
                  <button 
                    type="button"
                    disabled={isLoginLoading}
                    onClick={handleGoogleLogin}
                    className="w-full bg-slate-100 text-slate-700 py-3 rounded-2xl font-bold hover:bg-slate-200 transition-all flex items-center justify-center gap-2 text-sm"
                  >
                    使用 Google 帳號登入
                  </button>
                  <button 
                    type="button"
                    onClick={() => {
                      setIsGuestPreview(true);
                      setShowLoginModal(false);
                    }}
                    className="w-full bg-indigo-50 text-indigo-600 py-3 rounded-2xl font-bold text-xs hover:bg-indigo-100 transition-all"
                  >
                    免登入直接進入系統 (預覽畫面)
                  </button>
                </div>
              </form>
              <div className="pt-2 border-t border-slate-100 italic text-[10px] text-slate-400 text-center">
                ＊未登入狀態下仍可直接預覽與操作系統各項畫面
              </div>
            </motion.div>
          </div>
        )}

        {/* API Key Modal */}
        {isApiKeyModalOpen && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-4">
              <h3 className="text-lg font-bold">設定 Gemini API Key</h3>
              <input 
                type="password" 
                value={apiKeyInput} 
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder="輸入 API Key"
                className="w-full p-2 border rounded-lg"
              />
              <div className="flex gap-2">
                <button onClick={() => setIsApiKeyModalOpen(false)} className="flex-1 p-2 text-slate-600">取消</button>
                <button onClick={saveApiKey} className="flex-1 p-2 bg-indigo-600 text-white rounded-lg">儲存</button>
              </div>
            </div>
          </div>
        )}
        
        <ConfirmationModal 
          isOpen={!!deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onConfirm={async () => {
            if (deleteTarget) {
              try {
                await deleteDoc(doc(db, deleteTarget.type, deleteTarget.id));
              } catch (err) {
                handleFirestoreError(err, OperationType.DELETE, deleteTarget.type);
              }
            }
          }}
          message={`確定要永久刪除此紀錄嗎？\n(${deleteTarget?.name || '未命名'})`}
        />

        {/* Main Content Area */}
        <div className={`flex-1 flex flex-col min-w-0 ${currentTheme.bg} relative transition-colors duration-500`}>
          {/* Header for mobile */}
          {activeTab !== 'wife-salary' && (!isGuest || isGuestPreview) && (
            <header className={`md:hidden ${activeTheme === 'midnight' ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'} px-4 pt-safe pb-3 flex shrink-0 items-center justify-between z-40 transition-colors`}>
              <div className="flex items-center gap-2 pt-2">
                <div className={`w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white`}>
                  <Calculator size={18} />
                </div>
                <span className={`font-bold ${currentTheme.text}`}>財務規劃系統</span>
              </div>
              <div className="flex gap-2">
                {isGuest && (
                  <button 
                    onClick={handleLogin}
                    className="px-3 py-1.5 text-xs font-bold text-white bg-indigo-600 rounded-lg mt-2 flex items-center gap-1"
                  >
                    <LogIn size={14} /> 登入
                  </button>
                )}
                <button 
                  onClick={() => setIsApiKeyModalOpen(true)}
                  className="p-2 text-indigo-600 bg-indigo-50 rounded-lg mt-2"
                >
                  <Settings size={20} />
                </button>
                <button 
                  onClick={() => setIsSidebarOpen(true)}
                  className="p-2 text-indigo-600 bg-indigo-50 rounded-lg mt-2"
                >
                  <PanelLeftOpen size={20} />
                </button>
              </div>
            </header>
          )}

          {activeTab !== 'wife-salary' && (!isGuest || isGuestPreview) && (
            <header className="hidden md:flex justify-between items-center p-6 pb-0 max-w-7xl mx-auto w-full">
              <div className="flex items-center gap-4">
                {!isSidebarOpen && (
                  <button 
                    onClick={() => setIsSidebarOpen(true)}
                    className={`p-2 ${activeTheme === 'midnight' ? 'text-indigo-400 bg-indigo-500/10 hover:bg-indigo-500/20' : 'text-indigo-600 bg-indigo-50 hover:bg-indigo-100'} rounded-lg transition-colors`}
                    title="顯示側邊欄"
                  >
                    <PanelLeftOpen size={20} />
                  </button>
                )}
                <div className={`flex items-center gap-2 text-xs font-bold uppercase tracking-widest ${activeTheme === 'midnight' ? 'text-slate-500' : 'text-slate-400'}`}>
                  <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></span>
                  {isGuest ? '未登入預覽模式 (雲端資料已載入)' : '雲端同步作業中'}
                </div>
                {isGuest && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setActiveTab('budget')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${activeTab === 'budget' ? 'bg-indigo-600 text-white' : 'bg-indigo-50 text-indigo-600 hover:bg-indigo-100'}`}
                    >
                      預算及育兒規劃
                    </button>
                    <button
                      onClick={() => setIsGuestPreview(false)}
                      className="px-3 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 transition-all"
                    >
                      切換登入封面
                    </button>
                  </div>
                )}
              </div>
              
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setIsApiKeyModalOpen(true)}
                  className={`p-2 ${activeTheme === 'midnight' ? 'text-indigo-400 bg-indigo-500/10 hover:bg-indigo-500/20' : 'text-indigo-600 bg-indigo-50 hover:bg-indigo-100'} rounded-lg transition-colors`}
                  title="設定 API Key"
                >
                  <Settings size={20} />
                </button>
                <div className={`flex p-1 rounded-2xl border ${activeTheme === 'midnight' ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-sm`}>
                  {(['neo', 'midnight', 'minimalist'] as const).map(t => (
                    <button
                      key={t}
                      onClick={() => setActiveTheme(t)}
                      className={`px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                        activeTheme === t 
                          ? 'bg-slate-900 text-white shadow-lg' 
                          : 'text-slate-400 hover:text-slate-600'
                      }`}
                    >
                      {t === 'neo' ? '數位科技' : t === 'midnight' ? '專業深夜' : '極簡紙張'}
                    </button>
                  ))}
                </div>
                
                {isGuest ? (
                  <button
                    onClick={handleLogin}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-indigo-600 text-white font-bold text-xs shadow-md hover:bg-indigo-700 transition-all"
                  >
                    <LogIn size={16} />
                    帳號登入
                  </button>
                ) : (
                  <div className={`flex items-center gap-3 p-2 pr-6 rounded-2xl border border-white/10 ${activeTheme === 'midnight' ? 'bg-slate-800/50' : 'bg-white/50'} backdrop-blur-md shadow-sm`}>
                    <div className={`w-10 h-10 ${activeTheme === 'midnight' ? 'bg-slate-700 text-slate-300' : 'bg-indigo-100 text-indigo-600'} rounded-xl flex items-center justify-center font-black`}>
                      {(user.email?.[0] || 'U').toUpperCase()}
                    </div>
                    <div className="text-left hidden md:block">
                      <p className={`text-[10px] font-bold ${currentTheme.text}`}>{user.email?.split('@')[0] || '使用者'}</p>
                      <p className="text-[9px] font-bold text-indigo-500 uppercase">總管理員</p>
                    </div>
                  </div>
                )}
              </div>
            </header>
          )}

          <main className={`flex-1 ${activeTab === 'wife-salary' ? 'p-0' : 'p-4 md:p-10'} overflow-y-auto relative pb-24 md:pb-10 overflow-x-hidden`}>
            <div className={`max-w-7xl mx-auto w-full ${currentTheme.content} ${activeTab === 'wife-salary' ? 'p-4 md:p-12' : 'p-0 md:p-10'} transition-all duration-500 overflow-hidden`}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.2, ease: "easeInOut" }}
                  drag="x"
                  dragDirectionLock
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.2}
                  onDragEnd={(_, info) => {
                    const threshold = 100;
                    const tabsList = TABS.map(t => t.id);
                    const currentIndex = tabsList.indexOf(activeTab as any);
                    
                    if (info.offset.x > threshold && currentIndex > 0) {
                      // Swipe Right -> Prev Tab
                      setActiveTab(tabsList[currentIndex - 1]);
                    } else if (info.offset.x < -threshold && currentIndex < tabsList.length - 1) {
                      // Swipe Left -> Next Tab
                      setActiveTab(tabsList[currentIndex + 1]);
                    }
                  }}
                  className="p-6 md:p-0"
                >
                  {renderContent()}
                </motion.div>
              </AnimatePresence>
            </div>
          </main>

          {/* Bottom Navigation (Mobile Only) */}
          {activeTab !== 'wife-salary' && (
            <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/80 backdrop-blur-xl border-t border-slate-200 px-2 py-3 flex justify-around items-center z-40 pb-safe shadow-[0_-4px_20px_0_rgba(0,0,0,0.05)]">
              {TABS.slice(0, 5).map((tab) => {
                const Icon = {
                  LayoutDashboard,
                  Wallet,
                  CreditCard: CreditCardIcon,
                  Building2,
                  TrendingUp,
                  BarChart3,
                  PieChart,
                  FileText,
                  ShieldCheck,
                  FileSearch,
                  Coffee,
                  Heart
                }[tab.icon as string];

                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as TabId)}
                    className={`flex flex-col items-center gap-1 flex-1 py-1 rounded-xl transition-all ${
                      activeTab === tab.id 
                        ? 'text-indigo-600' 
                        : 'text-slate-400'
                    }`}
                  >
                    <div className={`p-1 rounded-lg ${activeTab === tab.id ? 'bg-indigo-50' : ''}`}>
                      {Icon && <Icon size={22} />}
                    </div>
                    <span className="text-[10px] font-bold">{tab.label.slice(0, 2)}</span>
                  </button>
                );
              })}
              <button
                onClick={() => setIsSidebarOpen(true)}
                className="flex flex-col items-center gap-1 flex-1 text-slate-400"
              >
                <div className="p-1">
                  <Plus size={22} />
                </div>
                <span className="text-[10px] font-bold">更多</span>
              </button>
            </nav>
          )}
        </div>
      </div>
    </ErrorBoundary>
  );
}
