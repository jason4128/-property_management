import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Mail,
  Search,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  RefreshCw,
  Settings,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  FileText,
  KeyRound,
  ShieldCheck,
  Save,
  ListOrdered,
  Landmark,
  AtSign,
} from 'lucide-react';
import { addDoc, collection, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import {
  BankAccount,
  BankDepositStatement,
  BankDepositTransaction,
  User,
} from '../types';
import { genericAiCall, Type } from '../services/aiService';
import { decryptAndExtractPdf } from '../services/pdfService';
import {
  BankDepositMailRule,
  DEFAULT_BANK_DEPOSIT_MAIL_RULES,
  GmailAuthExpiredError,
  GmailBillEmailMeta,
  ImportedDepositEmailRecord,
  buildGmailSearchQuery,
  connectGmailWithGoogle,
  fetchGmailAttachmentBytes,
  getGmailAccessToken,
  loadGmailDepositSettingsFromFirestore,
  loadImportedDepositGmailHistory,
  saveGmailDepositSettingsToFirestore,
  saveImportedDepositGmailHistory,
  searchGmailMessages,
  trySilentGmailConnect,
} from '../services/gmailService';

const DEPOSIT_RULES_STORAGE_KEY = 'bankDepositGmailRules_v1';

interface GmailDepositImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  accounts: BankAccount[];
  existingStatements?: BankDepositStatement[];
  existingTransactions?: BankDepositTransaction[];
  selectedYear: number;
  onSuccess: (msg: string) => void;
}

interface MatchedDepositEmailItem {
  email: GmailBillEmailMeta;
  rule: BankDepositMailRule;
  selected: boolean;
  customPassword: string;
  showCustomPassword: boolean;
  status: 'idle' | 'downloading' | 'decrypting' | 'parsing' | 'parsed' | 'error';
  errorMsg?: string;
}

interface ParsedDepositTxItem {
  txDate: string;
  accountLabel?: string;
  description: string;
  txType: 'deposit' | 'withdrawal' | 'interest' | 'transfer';
  amount: number;
  balanceAfter?: number;
  note?: string;
}

interface ParsedDepositAccountDraft {
  draftId: string;
  messageId: string;
  emailSubject: string;
  attachmentName: string;
  bankName: string;
  accountLabel: string;
  accountNumberMask: string;
  targetAccountId: string;
  month: string; // YYYY-MM
  statementDate: string;
  endingBalance: number;
  interestEarned: number;
  interestRate?: number;
  summaryNote: string;
  include: boolean;
  updateAccountBalance: boolean;
  importTransactions: boolean;
  transactions: ParsedDepositTxItem[];
  showTxPreview?: boolean;
}

const BANK_ALIASES: Record<string, string[]> = {
  土地銀行: ['土地銀行', '土銀', 'landbank'],
  華南銀行: ['華南', 'sny', 'huanan'],
  上海商銀: ['上海', 'cloud', 'scsb'],
  臺灣銀行: ['臺灣銀行', '台灣銀行', '台銀', 'bot'],
  兆豐銀行: ['兆豐', 'megalite', 'mega'],
  台新銀行: ['台新', 'richart', 'taishin'],
  永豐銀行: ['永豐', 'dawho', '大戶', 'sinopac'],
  第一銀行: ['第一', '一銀', 'ileo', 'first'],
  聯邦銀行: ['聯邦', 'newnewbank', 'newnew', 'ubot'],
};

function getBankAliasKeys(bankName: string): string[] {
  const clean = bankName.replace(/銀行|商業儲蓄|商業|儲蓄|國際|\(.*?\)|\s+/g, '').toLowerCase();
  for (const [key, list] of Object.entries(BANK_ALIASES)) {
    const keyClean = key.replace(/銀行|\s+/g, '').toLowerCase();
    if (clean.includes(keyClean) || list.some(k => clean.includes(k))) {
      return list;
    }
  }
  return clean ? [clean] : [];
}

function autoMatchAccountId(
  bankName: string,
  accounts: BankAccount[],
  accountLabel?: string,
  accountTypeHint?: string
): string {
  if (!accounts.length) return '';
  const keys = getBankAliasKeys(bankName);
  const matchingBankAccounts = accounts.filter(acc => {
    const hay = `${acc.bankName || ''} ${acc.name || ''}`.replace(/\s+/g, '').toLowerCase();
    return keys.some(k => hay.includes(k));
  });

  if (matchingBankAccounts.length === 0) return '';
  if (matchingBankAccounts.length === 1) return matchingBankAccounts[0].id;

  const labelLower = `${accountLabel || ''} ${accountTypeHint || ''}`.toLowerCase();
  const isLoanHint =
    accountTypeHint === 'loan' || /貸款|房貸|信貸|loan/.test(labelLower);
  if (isLoanHint) {
    const loanAcc = matchingBankAccounts.find(a => a.type === 'loan');
    if (loanAcc) return loanAcc.id;
  }

  const nonLoan = matchingBankAccounts.filter(a => a.type !== 'loan');
  const pool = nonLoan.length > 0 ? nonLoan : matchingBankAccounts;

  const isHighYieldHint =
    accountTypeHint === 'high-yield' ||
    /高利|數位|數存|richart|dawho|sny|ileo|new\s*new|cloud|megalite|hokii|大戶/.test(labelLower);

  if (isHighYieldHint) {
    const hyAcc = pool.find(
      a =>
        a.type === 'high-yield' ||
        /高利|數存|richart|dawho|sny|ileo|newnew|cloud|megalite|hokii/.test(
          `${a.name}`.toLowerCase()
        )
    );
    if (hyAcc) return hyAcc.id;
  }

  const isSalaryOrRegularHint = /薪轉|一般|儲蓄|活期|活存/.test(labelLower) && !isHighYieldHint;
  if (isSalaryOrRegularHint) {
    const regAcc = pool.find(a => a.type !== 'high-yield');
    if (regAcc) return regAcc.id;
  }

  return pool[0]?.id || '';
}

function mergeDepositRulesWithAccounts(
  baseRules: BankDepositMailRule[],
  accounts: BankAccount[]
): BankDepositMailRule[] {
  return baseRules.map(rule => ({
    ...rule,
    senderQuery: rule.senderQuery || '',
    subjectQuery: rule.subjectQuery || '',
    pdfPassword: rule.pdfPassword || '',
    targetAccountId:
      rule.targetAccountId && accounts.some(a => a.id === rule.targetAccountId)
        ? rule.targetAccountId
        : autoMatchAccountId(rule.bankName, accounts),
  }));
}

function loadLocalDepositRuleMetadata(accounts: BankAccount[]): BankDepositMailRule[] {
  let base = DEFAULT_BANK_DEPOSIT_MAIL_RULES;
  try {
    const raw = localStorage.getItem(DEPOSIT_RULES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        base = parsed;
      }
    }
  } catch {
    // ignore storage read error
  }
  return mergeDepositRulesWithAccounts(base, accounts);
}

function normalizeDepositTxDate(rawDate: string | undefined, statementMonth: string): string {
  const fallbackMonth = /^\d{4}-\d{2}$/.test(statementMonth)
    ? statementMonth
    : new Date().toISOString().slice(0, 7);
  if (!rawDate) return `${fallbackMonth}-01`;

  const s = rawDate.trim();
  const adFull = s.match(/^(20\d{2})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (adFull) {
    return `${adFull[1]}-${adFull[2].padStart(2, '0')}-${adFull[3].padStart(2, '0')}`;
  }
  const rocFull = s.match(/^(1[0-3]\d)[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (rocFull) {
    return `${Number(rocFull[1]) + 1911}-${rocFull[2].padStart(2, '0')}-${rocFull[3].padStart(2, '0')}`;
  }
  const compactRoc = s.match(/^(1[0-3]\d)(\d{2})(\d{2})$/);
  if (compactRoc) {
    return `${Number(compactRoc[1]) + 1911}-${compactRoc[2]}-${compactRoc[3]}`;
  }
  const mmdd = s.match(/^(\d{1,2})[/\-.](\d{1,2})$/);
  if (mmdd) {
    const [stmtY, stmtM] = fallbackMonth.split('-').map(Number);
    const txM = Number(mmdd[1]);
    const txD = Number(mmdd[2]);
    if (txM >= 1 && txM <= 12 && txD >= 1 && txD <= 31) {
      const year = stmtM <= 2 && txM >= 11 ? stmtY - 1 : stmtY;
      return `${year}-${String(txM).padStart(2, '0')}-${String(txD).padStart(2, '0')}`;
    }
  }
  return `${fallbackMonth}-01`;
}

function inferFallbackMonthFromEmailDate(dateHeader: string): string {
  const d = new Date(dateHeader);
  if (isNaN(d.getTime())) return '';
  // Bank statements mailed on 1st-15th usually report the previous month
  if (d.getDate() <= 15) {
    const prev = new Date(d.getFullYear(), d.getMonth() - 1, 1);
    return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatEmailDateShort(dateHeader: string): string {
  const d = new Date(dateHeader);
  if (isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

async function parseDepositStatementWithGemini(params: {
  bankName: string;
  subject: string;
  from: string;
  inferredMonth: string | null;
  emailDate: string;
  pdfText: string;
  pageImages: string[];
  emailBodyText: string;
}): Promise<{
  bankName: string;
  statementMonth: string;
  statementDate: string;
  accountEntries: Array<{
    accountLabel: string;
    accountNumberMask: string;
    accountTypeHint: 'savings' | 'high-yield' | 'checking' | 'fixed' | 'loan';
    endingBalance: number;
    interestEarned: number;
    interestRate?: number;
    summaryNote: string;
  }>;
  transactions: ParsedDepositTxItem[];
}> {
  const parts: any[] = [];

  for (const imgBase64 of params.pageImages) {
    parts.push({
      inlineData: {
        data: imgBase64,
        mimeType: 'image/jpeg',
      },
    });
  }

  const dateHint = params.inferredMonth || inferFallbackMonthFromEmailDate(params.emailDate) || '未知';

  parts.push({
    text: `請解析這份台灣銀行存款對帳單 / 交易明細通知（預期銀行：${params.bankName}，寄件者：${params.from}，信件主旨：${params.subject}，推測月份：${dateHint}，寄信日期：${params.emailDate}）。

【特別注意事項】
1. 帳單月份 statementMonth 必須是「YYYY-MM」西元年格式。若對帳單寫民國年（如 115年10月 或 115/10），請加 1911 換算為西元年（例如 2026-10）。若標題未寫月份（如土地銀行交易明細通知），請依對帳單內文的「對帳單期間 / 結算日 / 交易日期」決定正確 YYYY-MM。
2. accountEntries（各帳戶期末餘額與利息摘要）：
   - 一份綜合對帳單可能包含 1 個或多個臺幣存款帳戶（例如「一般活期儲蓄存款」與「Richart / 台銀數存高利活存」）。請針對每個有出現臺幣期末餘額的帳戶分別列出一筆。
   - 若僅有「交易明細通知」而未寫本期總結餘，可用最後一筆交易的「交易後餘額 (balanceAfter)」作為 endingBalance。
   - 忽略餘額為 0 且無交易的外幣子帳戶（若有外幣且僅為非台幣可略過，優先擷取新臺幣 TWD 存款餘額；貸款帳戶則標記 accountTypeHint 為 loan）。
   - interestEarned：本期該帳戶入帳之存款利息總金額（新台幣整數，找不到填 0）。
   - endingBalance：期末餘額 / 結餘（新台幣整數）。
3. transactions（存提款與利息明細）：
   - 儘可能擷取對帳單內的每一筆台幣帳戶交易（存入、轉入、跨轉、薪資、提領、扣款、繳費、利息入帳）。
   - txDate 格式為 YYYY-MM-DD（民國年加 1911）。
   - txType 僅可選：deposit（存入/薪轉/匯入）、withdrawal（提出/消費/扣款）、interest（利息入帳）、transfer（轉帳/互轉）。
   - amount 為新台幣整數：**存/入/利息為正數，提/轉出/扣款為負數**。
4. 請勿回傳身分證字號或完整銀行帳號（僅保留末 4 碼或遮罩）。

${params.pdfText ? `--- PDF 擷取文字 ---\n${params.pdfText}\n` : ''}
${params.emailBodyText ? `--- 信件內文參考 ---\n${params.emailBodyText.slice(0, 3000)}\n` : ''}`,
  });

  const result = await genericAiCall({
    model: 'gemini-4-hydrogen',
    contents: [{ parts }],
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        bankName: { type: Type.STRING, description: '銀行名稱' },
        statementMonth: {
          type: Type.STRING,
          description: '對帳單月份，格式 YYYY-MM，例如 2026-10',
        },
        statementDate: {
          type: Type.STRING,
          description: '結算日或基準日，格式 YYYY-MM-DD',
        },
        accountEntries: {
          type: Type.ARRAY,
          description: '本期對帳單包含之台幣存款/貸款帳戶餘額清單',
          items: {
            type: Type.OBJECT,
            properties: {
              accountLabel: {
                type: Type.STRING,
                description: '帳戶名稱或類型說明（如 數位活儲帳戶、Richart活存、綜合活期存款）',
              },
              accountNumberMask: {
                type: Type.STRING,
                description: '遮罩帳號或末四碼（如 ****1234）',
              },
              accountTypeHint: {
                type: Type.STRING,
                enum: ['savings', 'high-yield', 'checking', 'fixed', 'loan'],
                description: '帳戶類型推測',
              },
              endingBalance: {
                type: Type.NUMBER,
                description: '期末餘額 / 結餘（新台幣整數）',
              },
              interestEarned: {
                type: Type.NUMBER,
                description: '本期實領利息總和（新台幣整數，無則填 0）',
              },
              interestRate: {
                type: Type.NUMBER,
                description: '對帳單顯示之年利率 %（選填）',
              },
              summaryNote: {
                type: Type.STRING,
                description: '25字以內帳戶摘要（如 含利息 $128）',
              },
            },
            required: ['accountLabel', 'endingBalance'],
          },
        },
        transactions: {
          type: Type.ARRAY,
          description: '本期交易與利息明細陣列',
          items: {
            type: Type.OBJECT,
            properties: {
              txDate: { type: Type.STRING, description: '交易日期 YYYY-MM-DD' },
              accountLabel: { type: Type.STRING, description: '所屬帳戶名稱（選填）' },
              description: { type: Type.STRING, description: '摘要 / 交易說明 / 備註' },
              txType: {
                type: Type.STRING,
                enum: ['deposit', 'withdrawal', 'interest', 'transfer'],
                description: '交易性質',
              },
              amount: {
                type: Type.NUMBER,
                description: '新台幣金額（存入/利息為正數，提出/扣款為負數）',
              },
              balanceAfter: {
                type: Type.NUMBER,
                description: '交易後餘額（選填）',
              },
              note: { type: Type.STRING, description: '選填備註' },
            },
            required: ['txDate', 'description', 'txType', 'amount'],
          },
        },
      },
      required: ['statementMonth', 'accountEntries'],
    },
  });

  const resolvedMonth = /^\d{4}-\d{2}$/.test(result?.statementMonth || '')
    ? result.statementMonth
    : params.inferredMonth || inferFallbackMonthFromEmailDate(params.emailDate) || '';

  const validTxTypes = new Set(['deposit', 'withdrawal', 'interest', 'transfer']);
  const rawTxs = Array.isArray(result?.transactions) ? result.transactions : [];
  const transactions: ParsedDepositTxItem[] = rawTxs
    .filter((t: any) => t && t.description && !isNaN(Number(t.amount)))
    .map((t: any) => {
      const txType = validTxTypes.has(t.txType) ? t.txType : 'transfer';
      let amt = Math.round(Number(t.amount) || 0);
      if (txType === 'withdrawal' && amt > 0) amt = -amt;
      if ((txType === 'deposit' || txType === 'interest') && amt < 0) amt = Math.abs(amt);
      return {
        txDate: normalizeDepositTxDate(t.txDate, resolvedMonth),
        accountLabel: t.accountLabel ? String(t.accountLabel).trim().slice(0, 60) : '',
        description: String(t.description).trim().slice(0, 120),
        txType,
        amount: amt,
        balanceAfter:
          t.balanceAfter !== undefined && !isNaN(Number(t.balanceAfter))
            ? Math.round(Number(t.balanceAfter))
            : undefined,
        note: t.note ? String(t.note).trim().slice(0, 120) : '',
      };
    });

  const validAccTypes = new Set(['savings', 'high-yield', 'checking', 'fixed', 'loan']);
  const rawEntries = Array.isArray(result?.accountEntries) ? result.accountEntries : [];
  let accountEntries = rawEntries
    .filter((e: any) => e && !isNaN(Number(e.endingBalance)))
    .map((e: any) => ({
      accountLabel: String(e.accountLabel || '存款帳戶').trim().slice(0, 60),
      accountNumberMask: e.accountNumberMask ? String(e.accountNumberMask).trim().slice(0, 24) : '',
      accountTypeHint: (validAccTypes.has(e.accountTypeHint)
        ? e.accountTypeHint
        : 'savings') as 'savings' | 'high-yield' | 'checking' | 'fixed' | 'loan',
      endingBalance: Math.max(0, Math.round(Number(e.endingBalance) || 0)),
      interestEarned: Math.max(0, Math.round(Number(e.interestEarned) || 0)),
      interestRate:
        e.interestRate !== undefined && !isNaN(Number(e.interestRate)) && Number(e.interestRate) > 0
          ? Number(e.interestRate)
          : undefined,
      summaryNote: e.summaryNote ? String(e.summaryNote).trim().slice(0, 60) : '',
    }));

  if (accountEntries.length === 0) {
    const lastTxWithBalance = [...transactions].reverse().find(t => t.balanceAfter !== undefined);
    const interestSum = transactions
      .filter(t => t.txType === 'interest')
      .reduce((s, t) => s + Math.max(0, t.amount), 0);
    accountEntries = [
      {
        accountLabel: `${params.bankName} 存款帳戶`,
        accountNumberMask: '',
        accountTypeHint: 'savings',
        endingBalance: Math.max(0, lastTxWithBalance?.balanceAfter || 0),
        interestEarned: interestSum,
        interestRate: undefined,
        summaryNote: lastTxWithBalance ? '依最後交易餘額推估' : '請手動核對期末餘額',
      },
    ];
  }

  return {
    bankName: result?.bankName || params.bankName,
    statementMonth: resolvedMonth,
    statementDate: result?.statementDate || '',
    accountEntries,
    transactions,
  };
}

export const GmailDepositImportModal: React.FC<GmailDepositImportModalProps> = ({
  isOpen,
  onClose,
  user,
  accounts,
  existingStatements = [],
  existingTransactions = [],
  selectedYear,
  onSuccess,
}) => {
  const [fallbackPassword, setFallbackPassword] = useState('');
  const [showFallbackPassword, setShowFallbackPassword] = useState(false);

  const [gmailConnected, setGmailConnected] = useState<boolean>(() => Boolean(getGmailAccessToken()));
  const [isAuthorizing, setIsAuthorizing] = useState(false);
  const [isSilentChecking, setIsSilentChecking] = useState(false);
  const [isLoadingSettings, setIsLoadingSettings] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);
  const [importedHistoryMap, setImportedHistoryMap] = useState<
    Record<string, ImportedDepositEmailRecord>
  >({});

  const [isSearching, setIsSearching] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [yearFilter, setYearFilter] = useState<string>('all');
  const [maxPerBank, setMaxPerBank] = useState<number>(5);
  const [showRuleEditor, setShowRuleEditor] = useState(true);
  const [rules, setRules] = useState<BankDepositMailRule[]>(() =>
    loadLocalDepositRuleMetadata(accounts)
  );
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [newRuleBank, setNewRuleBank] = useState('');
  const [newRuleSender, setNewRuleSender] = useState('');
  const [newRuleQuery, setNewRuleQuery] = useState('');
  const [newRulePassword, setNewRulePassword] = useState('');

  const [matchedEmails, setMatchedEmails] = useState<MatchedDepositEmailItem[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [drafts, setDrafts] = useState<ParsedDepositAccountDraft[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    const hasMemoryToken = Boolean(getGmailAccessToken());
    setGmailConnected(hasMemoryToken);
    setErrorMsg(null);
    setSettingsSavedMsg(null);

    let active = true;
    setIsLoadingSettings(true);
    Promise.all([
      loadGmailDepositSettingsFromFirestore(user?.uid),
      loadImportedDepositGmailHistory(user?.uid),
    ])
      .then(([saved, importedHist]) => {
        if (!active) return;
        if (saved && Array.isArray(saved.rules) && saved.rules.length > 0) {
          setRules(mergeDepositRulesWithAccounts(saved.rules, accounts));
          setFallbackPassword(saved.fallbackPassword || '');
        } else {
          setRules(loadLocalDepositRuleMetadata(accounts));
          if (saved?.fallbackPassword) {
            setFallbackPassword(saved.fallbackPassword);
          }
        }
        if (importedHist) {
          setImportedHistoryMap(importedHist);
        }
      })
      .catch(() => {
        if (active) setRules(loadLocalDepositRuleMetadata(accounts));
      })
      .finally(() => {
        if (active) setIsLoadingSettings(false);
      });

    if (!hasMemoryToken && user?.email && user.email !== 'guest@example.com') {
      setIsSilentChecking(true);
      trySilentGmailConnect(user.email)
        .then(token => {
          if (active && token) {
            setGmailConnected(true);
          }
        })
        .catch(() => {
          // ignore
        })
        .finally(() => {
          if (active) setIsSilentChecking(false);
        });
    }

    return () => {
      active = false;
    };
  }, [isOpen, user?.uid, user?.email, accounts]);

  const updateLocalRules = (next: BankDepositMailRule[]) => {
    setRules(next);
    try {
      const nonSensitive = next.map(({ pdfPassword: _omit, ...rest }) => rest);
      localStorage.setItem(DEPOSIT_RULES_STORAGE_KEY, JSON.stringify(nonSensitive));
    } catch {
      // ignore storage quota errors
    }
  };

  const handleSaveSettingsToDb = async (overrideRules?: BankDepositMailRule[]) => {
    setIsSavingSettings(true);
    setErrorMsg(null);
    setSettingsSavedMsg(null);
    const targetRules = overrideRules || rules;
    try {
      await saveGmailDepositSettingsToFirestore(user?.uid, {
        rules: targetRules,
        fallbackPassword: fallbackPassword.trim(),
      });
      setSettingsSavedMsg('各銀行寄件者規則與 PDF 密碼已儲存至資料庫');
      setTimeout(() => setSettingsSavedMsg(null), 3500);
    } catch (err: any) {
      setErrorMsg(err?.message || '儲存銀行存款設定至資料庫時發生錯誤。');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const statementLookupMap = useMemo(() => {
    const map = new Map<string, BankDepositStatement>();
    existingStatements.forEach(s => map.set(`${s.accountId}::${s.statementMonth}`, s));
    return map;
  }, [existingStatements]);

  const latestSyncedMonthByAccount = useMemo(() => {
    const map = new Map<string, string>();
    accounts.forEach(a => {
      if (a.lastSyncedMonth) map.set(a.id, a.lastSyncedMonth);
    });
    existingStatements.forEach(s => {
      const prev = map.get(s.accountId) || '';
      if (s.statementMonth > prev) {
        map.set(s.accountId, s.statementMonth);
      }
    });
    return map;
  }, [accounts, existingStatements]);

  const importedEmailLookup = useMemo(() => {
    const map = new Map<string, ImportedDepositEmailRecord>();
    Object.entries(importedHistoryMap).forEach(([msgId, rec]) => {
      if (msgId && rec) {
        map.set(msgId, rec);
      }
    });

    const stmtGroups = new Map<
      string,
      { bankName: string; month: string; accountCount: number; balanceSum: number }
    >();
    existingStatements.forEach(s => {
      if (!s.sourceMessageId) return;
      const cur = stmtGroups.get(s.sourceMessageId);
      if (cur) {
        cur.accountCount += 1;
        cur.balanceSum += s.endingBalance || 0;
      } else {
        stmtGroups.set(s.sourceMessageId, {
          bankName: s.bankName || '',
          month: s.statementMonth || '',
          accountCount: 1,
          balanceSum: s.endingBalance || 0,
        });
      }
    });

    const txCounts = new Map<string, number>();
    existingTransactions.forEach(t => {
      if (t.sourceMessageId) {
        txCounts.set(t.sourceMessageId, (txCounts.get(t.sourceMessageId) || 0) + 1);
      }
    });

    stmtGroups.forEach((group, msgId) => {
      const existingRec = map.get(msgId);
      const txCount = txCounts.get(msgId) || 0;
      if (existingRec) {
        map.set(msgId, {
          ...existingRec,
          accountCount: Math.max(existingRec.accountCount || 0, group.accountCount),
          endingBalanceSum: existingRec.endingBalanceSum || group.balanceSum,
          txCount: Math.max(existingRec.txCount || 0, txCount),
        });
      } else {
        map.set(msgId, {
          messageId: msgId,
          importedAt: '',
          bankName: group.bankName,
          month: group.month,
          accountCount: group.accountCount,
          endingBalanceSum: group.balanceSum,
          txCount,
        });
      }
    });

    return map;
  }, [importedHistoryMap, existingStatements, existingTransactions]);

  const handleConnectGmail = async (forceConsent = false) => {
    setIsAuthorizing(true);
    setErrorMsg(null);
    try {
      await connectGmailWithGoogle({ forceConsent });
      setGmailConnected(true);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Google 授權未完成，請重試並確認已勾選讀取 Gmail 權限。');
      setGmailConnected(Boolean(getGmailAccessToken()));
    } finally {
      setIsAuthorizing(false);
    }
  };

  const handleSearchGmail = async () => {
    const token = getGmailAccessToken();
    if (!token) {
      setGmailConnected(false);
      setErrorMsg('請先點擊上方按鈕連結 Google 帳號並授權 Gmail 唯讀權限。');
      return;
    }

    const activeRules = rules.filter(
      r => r.enabled && (r.senderQuery.trim() || r.subjectQuery.trim())
    );
    if (activeRules.length === 0) {
      setErrorMsg('請至少啟用一個銀行信件搜尋規則，並填入寄件者或標題關鍵字。');
      return;
    }

    setIsSearching(true);
    setErrorMsg(null);
    setDrafts([]);

    try {
      const seenMessageIds = new Set<string>();
      const collected: MatchedDepositEmailItem[] = [];

      for (const rule of activeRules) {
        const gmailQuery = buildGmailSearchQuery({
          senderQuery: rule.senderQuery,
          subjectQuery: rule.subjectQuery,
        });
        if (!gmailQuery) continue;

        const emails = await searchGmailMessages(token, gmailQuery, maxPerBank);

        for (const email of emails) {
          if (seenMessageIds.has(email.messageId)) continue;
          if (yearFilter !== 'all') {
            const candidateMonth =
              email.inferredMonth || inferFallbackMonthFromEmailDate(email.date);
            if (candidateMonth && !candidateMonth.startsWith(yearFilter)) {
              continue;
            }
          }
          seenMessageIds.add(email.messageId);

          const matchedAccountId =
            rule.targetAccountId || autoMatchAccountId(rule.bankName, accounts);
          const alreadyImported = importedEmailLookup.has(email.messageId);

          collected.push({
            email,
            rule: { ...rule, targetAccountId: matchedAccountId },
            selected: !alreadyImported,
            customPassword: '',
            showCustomPassword: false,
            status: 'idle',
          });
        }
      }

      collected.sort((a, b) => {
        const da = new Date(a.email.date || 0).getTime();
        const dbTime = new Date(b.email.date || 0).getTime();
        return dbTime - da;
      });

      setMatchedEmails(collected);
      setHasSearched(true);
    } catch (err: any) {
      if (err instanceof GmailAuthExpiredError) {
        setGmailConnected(false);
      }
      setErrorMsg(err?.message || '搜尋 Gmail 存款對帳單時發生錯誤。');
    } finally {
      setIsSearching(false);
    }
  };

  const processOneEmail = async (
    item: MatchedDepositEmailItem,
    token: string
  ): Promise<ParsedDepositAccountDraft[]> => {
    const updateRow = (patch: Partial<MatchedDepositEmailItem>) => {
      setMatchedEmails(prev =>
        prev.map(m => (m.email.messageId === item.email.messageId ? { ...m, ...patch } : m))
      );
    };

    try {
      let pdfText = '';
      let pageImages: string[] = [];
      let attachmentName = '信件內文';

      const latestRule = rules.find(r => r.id === item.rule.id) || item.rule;
      const primaryPdf = item.email.pdfAttachments[0];

      if (primaryPdf) {
        attachmentName = primaryPdf.filename;
        updateRow({ status: 'downloading', errorMsg: undefined });
        const bytes = await fetchGmailAttachmentBytes(
          token,
          item.email.messageId,
          primaryPdf.attachmentId
        );

        updateRow({ status: 'decrypting' });
        const customPwd = item.customPassword.trim();
        const bankPwd = (latestRule.pdfPassword || '').trim();
        const defaultPwd = fallbackPassword.trim();

        const candidates = [
          customPwd,
          customPwd.toUpperCase(),
          customPwd.toLowerCase(),
          bankPwd,
          bankPwd.toUpperCase(),
          bankPwd.toLowerCase(),
          defaultPwd,
          defaultPwd.toUpperCase(),
          defaultPwd.toLowerCase(),
        ].filter(Boolean);

        const extracted = await decryptAndExtractPdf(bytes, candidates);
        pdfText = extracted.text;
        pageImages = extracted.pageImages;
      } else if (!item.email.bodyText && !item.email.snippet) {
        throw new Error('此信件沒有 PDF 附件且無法讀取內文');
      }

      updateRow({ status: 'parsing' });
      const parsed = await parseDepositStatementWithGemini({
        bankName: latestRule.bankName,
        subject: item.email.subject,
        from: item.email.from,
        inferredMonth: item.email.inferredMonth,
        emailDate: item.email.date,
        pdfText,
        pageImages,
        emailBodyText: item.email.bodyText || item.email.snippet,
      });

      updateRow({ status: 'parsed', errorMsg: undefined });

      const month =
        parsed.statementMonth ||
        item.email.inferredMonth ||
        inferFallbackMonthFromEmailDate(item.email.date) ||
        `${selectedYear}-01`;

      const multiEntry = parsed.accountEntries.length > 1;

      return parsed.accountEntries.map((entry, idx) => {
        const matchedAccountId = multiEntry
          ? autoMatchAccountId(
              parsed.bankName || latestRule.bankName,
              accounts,
              entry.accountLabel,
              entry.accountTypeHint
            ) ||
            latestRule.targetAccountId ||
            ''
          : latestRule.targetAccountId ||
            autoMatchAccountId(
              parsed.bankName || latestRule.bankName,
              accounts,
              entry.accountLabel,
              entry.accountTypeHint
            );

        const latestMonthForAcc = matchedAccountId
          ? latestSyncedMonthByAccount.get(matchedAccountId) || ''
          : '';
        const shouldUpdateBalance =
          Boolean(matchedAccountId) && (!latestMonthForAcc || month >= latestMonthForAcc);

        // If multi-entry, filter transactions belonging to this sub-account label when labeled, else attach to first entry
        const entryTxs =
          !multiEntry
            ? parsed.transactions
            : idx === 0
            ? parsed.transactions
            : [];

        return {
          draftId: `${item.email.messageId}::${idx}`,
          messageId: item.email.messageId,
          emailSubject: item.email.subject,
          attachmentName,
          bankName: parsed.bankName || latestRule.bankName,
          accountLabel: entry.accountLabel,
          accountNumberMask: entry.accountNumberMask,
          targetAccountId: matchedAccountId,
          month,
          statementDate: parsed.statementDate,
          endingBalance: entry.endingBalance,
          interestEarned: entry.interestEarned,
          interestRate: entry.interestRate,
          summaryNote: entry.summaryNote,
          include: Boolean(matchedAccountId),
          updateAccountBalance: shouldUpdateBalance,
          importTransactions: entryTxs.length > 0,
          transactions: entryTxs,
          showTxPreview: false,
        };
      });
    } catch (err: any) {
      if (err instanceof GmailAuthExpiredError) {
        setGmailConnected(false);
        updateRow({ status: 'error', errorMsg: err.message });
        throw err;
      }
      updateRow({
        status: 'error',
        errorMsg: err?.message || '解析失敗',
      });
      return [];
    }
  };

  const mergeDraftList = (
    current: ParsedDepositAccountDraft[],
    incoming: ParsedDepositAccountDraft[]
  ): ParsedDepositAccountDraft[] => {
    if (!incoming.length) return current;
    const msgId = incoming[0].messageId;
    const filtered = current.filter(d => d.messageId !== msgId);
    return [...filtered, ...incoming];
  };

  const handleDecryptAndParseSelected = async () => {
    const token = getGmailAccessToken();
    if (!token) {
      setGmailConnected(false);
      setErrorMsg('Gmail 授權已過期，請重新連結 Google 帳號。');
      return;
    }

    const targets = matchedEmails.filter(m => m.selected);
    if (targets.length === 0) {
      setErrorMsg('請先勾選至少一封銀行存款對帳單信件。');
      return;
    }

    setIsProcessing(true);
    setErrorMsg(null);
    let nextDrafts = [...drafts];

    try {
      for (const item of targets) {
        const parsedDrafts = await processOneEmail(item, token);
        if (parsedDrafts.length > 0) {
          nextDrafts = mergeDraftList(nextDrafts, parsedDrafts);
        }
      }
      setDrafts(nextDrafts);
    } catch (err: any) {
      setErrorMsg(err?.message || '處理過程中發生錯誤。');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRetrySingleEmail = async (item: MatchedDepositEmailItem) => {
    const token = getGmailAccessToken();
    if (!token) {
      setGmailConnected(false);
      setErrorMsg('Gmail 授權已過期，請重新連結 Google 帳號。');
      return;
    }
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const parsedDrafts = await processOneEmail(item, token);
      if (parsedDrafts.length > 0) {
        setDrafts(prev => mergeDraftList(prev, parsedDrafts));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || '重試解析失敗。');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCommitDeposits = async () => {
    const validDrafts = drafts.filter(
      d => d.include && d.targetAccountId && /^\d{4}-\d{2}$/.test(d.month)
    );
    if (validDrafts.length === 0) {
      setErrorMsg('請確認預覽清單中至少有一筆已選擇對應銀行存款帳戶與有效月份。');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    try {
      let stmtCreated = 0;
      let stmtUpdated = 0;
      let balanceUpdated = 0;
      let txCount = 0;
      const nowIso = new Date().toISOString();

      const historyByMsg = new Map<string, ImportedDepositEmailRecord>();

      for (const d of validDrafts) {
        const roundedBalance = Math.max(0, Math.round(Number(d.endingBalance) || 0));
        const roundedInterest = Math.max(0, Math.round(Number(d.interestEarned) || 0));

        const existingStmt = existingStatements.find(
          s => s.accountId === d.targetAccountId && s.statementMonth === d.month
        );

        const stmtPayload: Record<string, any> = {
          uid: user.uid,
          accountId: d.targetAccountId,
          bankName: d.bankName,
          accountLabel: d.accountLabel || '',
          statementMonth: d.month,
          statementDate: d.statementDate || '',
          endingBalance: roundedBalance,
          interestEarned: roundedInterest,
          summaryNote: d.summaryNote || '',
          source: 'gmail',
          sourceMessageId: d.messageId,
          importedAt: nowIso,
        };
        if (d.interestRate && d.interestRate > 0) {
          stmtPayload.interestRate = d.interestRate;
        }

        if (existingStmt) {
          await updateDoc(doc(db, 'bankDepositStatements', existingStmt.id), stmtPayload);
          stmtUpdated++;
        } else {
          await addDoc(collection(db, 'bankDepositStatements'), stmtPayload);
          stmtCreated++;
        }

        if (d.updateAccountBalance) {
          await updateDoc(doc(db, 'bankAccounts', d.targetAccountId), {
            balance: roundedBalance,
            lastSyncedMonth: d.month,
            lastSyncedAt: nowIso,
          });
          balanceUpdated++;
        }

        if (d.importTransactions && d.transactions.length > 0) {
          const oldImportedTxs = existingTransactions.filter(
            t =>
              t.accountId === d.targetAccountId &&
              t.statementMonth === d.month &&
              (t.source === 'gmail' || (d.messageId && t.sourceMessageId === d.messageId))
          );
          for (const oldTx of oldImportedTxs) {
            await deleteDoc(doc(db, 'bankDepositTransactions', oldTx.id));
          }

          for (const tx of d.transactions) {
            const txPayload: Record<string, any> = {
              uid: user.uid,
              accountId: d.targetAccountId,
              bankName: d.bankName,
              statementMonth: d.month,
              txDate: tx.txDate,
              description: tx.description,
              txType: tx.txType,
              amount: Math.round(Number(tx.amount) || 0),
              note: tx.note || '',
              source: 'gmail',
              sourceMessageId: d.messageId,
            };
            if (tx.balanceAfter !== undefined && !isNaN(Number(tx.balanceAfter))) {
              txPayload.balanceAfter = Math.round(Number(tx.balanceAfter));
            }
            await addDoc(collection(db, 'bankDepositTransactions'), txPayload);
            txCount++;
          }
        }

        if (d.messageId) {
          const prevRec = historyByMsg.get(d.messageId);
          const addedTxs = d.importTransactions ? d.transactions.length : 0;
          if (prevRec) {
            prevRec.accountCount += 1;
            prevRec.endingBalanceSum += roundedBalance;
            prevRec.txCount += addedTxs;
          } else {
            historyByMsg.set(d.messageId, {
              messageId: d.messageId,
              importedAt: nowIso,
              bankName: d.bankName,
              month: d.month,
              accountCount: 1,
              endingBalanceSum: roundedBalance,
              txCount: addedTxs,
            });
          }
        }
      }

      const committedHistory = Array.from(historyByMsg.values());
      if (committedHistory.length > 0) {
        await saveImportedDepositGmailHistory(user?.uid, committedHistory);
        setImportedHistoryMap(prev => {
          const next = { ...prev };
          committedHistory.forEach(r => {
            next[r.messageId] = r;
          });
          return next;
        });
      }

      const balMsg = balanceUpdated > 0 ? `，已同步更新 ${balanceUpdated} 個帳戶餘額` : '';
      const txMsg = txCount > 0 ? `、寫入 ${txCount} 筆交易明細` : '';
      onSuccess(
        `已從 Gmail 匯入 ${validDrafts.length} 筆對帳單（新增 ${stmtCreated}、更新 ${stmtUpdated}${balMsg}${txMsg}）`
      );
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || '寫入銀行對帳單與帳戶餘額時發生錯誤。');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddCustomRule = () => {
    if (!newRuleBank.trim() || (!newRuleSender.trim() && !newRuleQuery.trim())) return;
    const next: BankDepositMailRule[] = [
      ...rules,
      {
        id: `custom_dep_${Date.now()}`,
        bankName: newRuleBank.trim(),
        senderQuery: newRuleSender.trim(),
        subjectQuery: newRuleQuery.trim(),
        sampleTitle: newRuleQuery.trim() || newRuleSender.trim(),
        targetAccountId: autoMatchAccountId(newRuleBank.trim(), accounts),
        pdfPassword: newRulePassword.trim(),
        enabled: true,
      },
    ];
    updateLocalRules(next);
    setNewRuleBank('');
    setNewRuleSender('');
    setNewRuleQuery('');
    setNewRulePassword('');
  };

  if (!isOpen) return null;

  const selectedCount = matchedEmails.filter(m => m.selected).length;
  const importedInResultsCount = matchedEmails.filter(m =>
    importedEmailLookup.has(m.email.messageId)
  ).length;
  const unimportedInResultsCount = matchedEmails.length - importedInResultsCount;
  const readyDraftCount = drafts.filter(d => d.include && d.targetAccountId).length;
  const configuredPasswordCount = rules.filter(r => Boolean(r.pdfPassword?.trim())).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-emerald-600 text-white rounded-2xl flex items-center justify-center shadow-sm">
              <Landmark size={20} />
            </div>
            <div>
              <h3 className="text-lg font-black text-slate-800">Gmail 銀行存款對帳單同步</h3>
              <p className="text-xs text-slate-500">
                支援依「寄件者名稱 / Email」與「標題關鍵字」雙重篩選，自動解密 PDF 更新帳戶餘額與利息明細
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-full transition-colors"
            title="關閉"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Gmail Auth Card */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                {isSilentChecking ? (
                  <Loader2 size={16} className="animate-spin text-indigo-600" />
                ) : (
                  <ShieldCheck
                    size={16}
                    className={gmailConnected ? 'text-emerald-600' : 'text-indigo-600'}
                  />
                )}
                <span className="text-sm font-bold text-slate-800">
                  {gmailConnected
                    ? '已取得 Gmail 唯讀授權'
                    : isSilentChecking
                    ? '正在檢查 Google 授權狀態...'
                    : '步驟 1：連結 Google 帳號以讀取存款對帳單'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {gmailConnected
                  ? '與信用卡帳單共用本次分頁之 Gmail 授權，未重整頁面或登出前皆可直接搜尋同步。'
                  : '僅會依下方寄件者與標題規則搜尋對帳單並於瀏覽器端解密，不會對外傳送您的 PDF 密碼。'}
              </p>
            </div>
            <div className="flex-shrink-0">
              {gmailConnected ? (
                <button
                  onClick={() => handleConnectGmail(true)}
                  disabled={isAuthorizing}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-100 transition-colors disabled:opacity-60"
                >
                  {isAuthorizing ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <RefreshCw size={14} />
                  )}
                  切換帳號 / 重新授權
                </button>
              ) : (
                <button
                  onClick={() => handleConnectGmail(false)}
                  disabled={isAuthorizing || isSilentChecking}
                  className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-bold shadow-sm hover:bg-slate-50 transition-all disabled:opacity-60"
                >
                  {isAuthorizing || isSilentChecking ? (
                    <Loader2 size={16} className="animate-spin text-indigo-600" />
                  ) : (
                    <svg viewBox="0 0 24 24" className="w-4 h-4 flex-shrink-0" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.585-5.17 3.585-8.97z"
                      />
                      <path
                        fill="#34A853"
                        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96h-3.98v3.14C3.515 21.3 7.565 24 12.255 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.535 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62h-3.98a11.98 11.98 0 0 0 0 10.76l3.98-3.14z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0 7.565 0 3.515 2.7 1.555 6.62l3.98 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                      />
                    </svg>
                  )}
                  使用 Google 授權 Gmail
                </button>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-start gap-2.5 text-rose-700 text-xs font-medium">
              <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {settingsSavedMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 flex items-center gap-2 text-emerald-700 text-xs font-bold">
              <CheckCircle2 size={15} />
              <span>{settingsSavedMsg}</span>
            </div>
          )}

          {/* Controls */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end bg-white border border-slate-200 rounded-2xl p-4">
            <div className="md:col-span-5">
              <label className="block text-xs font-bold text-slate-600 mb-1.5 flex items-center gap-1.5">
                <Lock size={13} className="text-slate-400" />
                共用備用密碼（各銀行未單獨填寫時使用，預設帶入信用卡設定）
              </label>
              <div className="relative">
                <input
                  type={showFallbackPassword ? 'text' : 'password'}
                  value={fallbackPassword}
                  onChange={e => setFallbackPassword(e.target.value)}
                  placeholder="例如身分證字號 A123456789"
                  autoComplete="off"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-3.5 pr-10 py-2.5 text-sm font-mono font-bold text-slate-800 outline-none focus:border-indigo-500 focus:bg-white transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowFallbackPassword(v => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                  title={showFallbackPassword ? '隱藏密碼' : '顯示密碼'}
                >
                  {showFallbackPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-600 mb-1.5">對帳單年份</label>
              <select
                value={yearFilter}
                onChange={e => setYearFilter(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-700 outline-none focus:border-indigo-500"
              >
                <option value="all">全部近期信件</option>
                <option value={String(selectedYear)}>{selectedYear} 年度</option>
                <option value={String(selectedYear - 1)}>{selectedYear - 1} 年度</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-600 mb-1.5">每家上限</label>
              <select
                value={maxPerBank}
                onChange={e => setMaxPerBank(Number(e.target.value))}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-700 outline-none focus:border-indigo-500"
              >
                <option value={3}>近 3 封</option>
                <option value={5}>近 5 封</option>
                <option value={12}>近 12 封</option>
              </select>
            </div>

            <div className="md:col-span-3 flex gap-2">
              <button
                onClick={handleSearchGmail}
                disabled={isSearching || !gmailConnected}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-indigo-600 text-white px-4 py-2.5 rounded-xl font-bold text-sm hover:bg-indigo-700 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSearching ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                搜尋對帳單信件
              </button>
            </div>
          </div>

          {/* Per-bank Sender, Subject & Password Rules */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowRuleEditor(v => !v)}
                className="flex items-center gap-2 text-xs font-bold text-slate-700 hover:text-indigo-700 transition-colors"
              >
                <Settings size={15} className="text-slate-500" />
                <span>
                  各家銀行寄件者篩選、標題與專屬密碼（已啟用 {rules.filter(r => r.enabled).length} 家 · 已設專屬密碼 {configuredPasswordCount} 家）
                </span>
                {isLoadingSettings && <Loader2 size={13} className="animate-spin text-indigo-500" />}
                {showRuleEditor ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>

              <button
                type="button"
                onClick={() => handleSaveSettingsToDb()}
                disabled={isSavingSettings}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold hover:bg-slate-700 transition-colors disabled:opacity-50"
              >
                {isSavingSettings ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Save size={13} />
                )}
                儲存規則與密碼至資料庫
              </button>
            </div>

            {showRuleEditor && (
              <div className="p-4 bg-white border-t border-slate-200 space-y-3">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs min-w-[920px]">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-2 w-10 text-center">啟用</th>
                        <th className="py-2 px-2 w-32">銀行名稱</th>
                        <th className="py-2 px-2 w-40">該銀行 PDF 密碼</th>
                        <th className="py-2 px-2 w-52">
                          <span className="inline-flex items-center gap-1 text-indigo-700">
                            <AtSign size={12} /> 寄件者篩選 (名稱/Email)
                          </span>
                        </th>
                        <th className="py-2 px-2">信件標題關鍵字 (選填)</th>
                        <th className="py-2 px-2 w-44">預設寫入存款帳戶</th>
                        <th className="py-2 pl-2 w-10 text-center">刪</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rules.map(rule => {
                        const isPwdVisible = Boolean(visiblePasswords[rule.id]);
                        return (
                          <tr key={rule.id}>
                            <td className="py-2 pr-2 text-center">
                              <input
                                type="checkbox"
                                checked={rule.enabled}
                                onChange={e =>
                                  updateLocalRules(
                                    rules.map(r =>
                                      r.id === rule.id ? { ...r, enabled: e.target.checked } : r
                                    )
                                  )
                                }
                                className="w-4 h-4 accent-indigo-600 rounded"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="text"
                                value={rule.bankName}
                                onChange={e =>
                                  updateLocalRules(
                                    rules.map(r =>
                                      r.id === rule.id ? { ...r, bankName: e.target.value } : r
                                    )
                                  )
                                }
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 font-bold text-slate-800"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <div className="relative">
                                <input
                                  type={isPwdVisible ? 'text' : 'password'}
                                  value={rule.pdfPassword || ''}
                                  onChange={e =>
                                    updateLocalRules(
                                      rules.map(r =>
                                        r.id === rule.id ? { ...r, pdfPassword: e.target.value } : r
                                      )
                                    )
                                  }
                                  placeholder="身分證/生日/留空用共用"
                                  autoComplete="off"
                                  className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-2.5 pr-8 py-1.5 font-mono font-bold text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setVisiblePasswords(prev => ({
                                      ...prev,
                                      [rule.id]: !prev[rule.id],
                                    }))
                                  }
                                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                                  title={isPwdVisible ? '隱藏' : '顯示'}
                                >
                                  {isPwdVisible ? <EyeOff size={13} /> : <Eye size={13} />}
                                </button>
                              </div>
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="text"
                                value={rule.senderQuery}
                                onChange={e =>
                                  updateLocalRules(
                                    rules.map(r =>
                                      r.id === rule.id ? { ...r, senderQuery: e.target.value } : r
                                    )
                                  )
                                }
                                placeholder="寄件者名稱或 Email"
                                className="w-full bg-indigo-50/40 border border-indigo-200 rounded-lg px-2.5 py-1.5 text-slate-800 font-medium outline-none focus:border-indigo-500 focus:bg-white"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="text"
                                value={rule.subjectQuery}
                                onChange={e =>
                                  updateLocalRules(
                                    rules.map(r =>
                                      r.id === rule.id ? { ...r, subjectQuery: e.target.value } : r
                                    )
                                  )
                                }
                                placeholder="標題關鍵字（可留空只靠寄件者）"
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700"
                              />
                              {rule.sampleTitle && (
                                <div className="text-[11px] text-slate-400 mt-0.5 truncate max-w-[230px]">
                                  範本：{rule.sampleTitle}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-2">
                              <select
                                value={rule.targetAccountId || ''}
                                onChange={e =>
                                  updateLocalRules(
                                    rules.map(r =>
                                      r.id === rule.id
                                        ? { ...r, targetAccountId: e.target.value }
                                        : r
                                    )
                                  )
                                }
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 font-bold text-slate-700"
                              >
                                <option value="">-- 自動/解析後選擇 --</option>
                                {accounts.map(a => (
                                  <option key={a.id} value={a.id}>
                                    {a.bankName ? `${a.bankName} · ` : ''}
                                    {a.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2 pl-2 text-center">
                              <button
                                type="button"
                                onClick={() => updateLocalRules(rules.filter(r => r.id !== rule.id))}
                                className="p-1 text-slate-400 hover:text-rose-500 transition-colors"
                                title="移除規則"
                              >
                                <Trash2 size={14} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Add custom rule */}
                <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2 pt-2 border-t border-slate-100">
                  <input
                    type="text"
                    value={newRuleBank}
                    onChange={e => setNewRuleBank(e.target.value)}
                    placeholder="新增銀行名稱（如：臺企銀）"
                    className="lg:w-32 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-bold outline-none focus:border-indigo-500"
                  />
                  <input
                    type="password"
                    value={newRulePassword}
                    onChange={e => setNewRulePassword(e.target.value)}
                    placeholder="PDF 密碼"
                    autoComplete="off"
                    className="lg:w-32 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-mono outline-none focus:border-indigo-500"
                  />
                  <input
                    type="text"
                    value={newRuleSender}
                    onChange={e => setNewRuleSender(e.target.value)}
                    placeholder="寄件者名稱或 Email"
                    className="lg:w-48 bg-indigo-50/40 border border-indigo-200 rounded-lg px-3 py-1.5 text-xs outline-none focus:border-indigo-500"
                  />
                  <input
                    type="text"
                    value={newRuleQuery}
                    onChange={e => setNewRuleQuery(e.target.value)}
                    placeholder="標題關鍵字（選填，如：綜合對帳單）"
                    className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomRule}
                    className="inline-flex items-center justify-center gap-1 px-3 py-1.5 bg-slate-800 text-white rounded-lg text-xs font-bold hover:bg-slate-700"
                  >
                    <Plus size={14} /> 新增規則
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateLocalRules(
                        DEFAULT_BANK_DEPOSIT_MAIL_RULES.map(r => ({
                          ...r,
                          pdfPassword:
                            rules.find(existing => existing.id === r.id)?.pdfPassword || '',
                          targetAccountId: autoMatchAccountId(r.bankName, accounts),
                        }))
                      )
                    }
                    className="px-3 py-1.5 text-xs font-bold text-slate-500 hover:text-slate-700"
                  >
                    重設預設 9 家
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Matched Emails List */}
          {hasSearched && (
            <div className="border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-800 tabular-nums">
                    搜尋結果（共 {matchedEmails.length} 封 · 未匯入 {unimportedInResultsCount} 封 · 已匯入過 {importedInResultsCount} 封）
                  </span>
                  {matchedEmails.length > 0 && (
                    <div className="flex items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setMatchedEmails(prev => prev.map(m => ({ ...m, selected: true })))
                        }
                        className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 font-medium"
                      >
                        全選
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setMatchedEmails(prev =>
                            prev.map(m => ({
                              ...m,
                              selected: !importedEmailLookup.has(m.email.messageId),
                            }))
                          )
                        }
                        className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 font-bold"
                      >
                        只選未匯入
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setMatchedEmails(prev => prev.map(m => ({ ...m, selected: false })))
                        }
                        className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 font-medium"
                      >
                        全不選
                      </button>
                    </div>
                  )}
                </div>

                {matchedEmails.length > 0 && (
                  <button
                    type="button"
                    onClick={handleDecryptAndParseSelected}
                    disabled={isProcessing || selectedCount === 0}
                    className="inline-flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-emerald-700 transition-colors shadow-sm disabled:opacity-50"
                  >
                    {isProcessing ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Sparkles size={14} />
                    )}
                    解密並解析勾選對帳單（{selectedCount} 封）
                  </button>
                )}
              </div>

              {matchedEmails.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  找不到符合寄件者或標題規則的對帳單信件，請檢查寄件者名稱 / Email 或年份篩選條件。
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                  {matchedEmails.map(item => {
                    const currentRule = rules.find(r => r.id === item.rule.id) || item.rule;
                    const matchedAcc = accounts.find(a => a.id === currentRule.targetAccountId);
                    const importedRecord = importedEmailLookup.get(item.email.messageId);
                    const pdfName = item.email.pdfAttachments[0]?.filename;
                    const sentShortDate = formatEmailDateShort(item.email.date);

                    return (
                      <div
                        key={item.email.messageId}
                        className={`px-4 py-3 transition-colors space-y-2 ${
                          importedRecord
                            ? 'bg-emerald-50/35 hover:bg-emerald-50/55'
                            : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            onChange={e =>
                              setMatchedEmails(prev =>
                                prev.map(m =>
                                  m.email.messageId === item.email.messageId
                                    ? { ...m, selected: e.target.checked }
                                    : m
                                )
                              )
                            }
                            className="mt-1 w-4 h-4 accent-indigo-600 rounded"
                          />

                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-black text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                                {currentRule.bankName}
                              </span>
                              {item.email.inferredMonth ? (
                                <span className="text-xs font-mono font-bold text-slate-700 tabular-nums">
                                  {item.email.inferredMonth}
                                </span>
                              ) : sentShortDate ? (
                                <span className="text-xs font-mono font-bold text-slate-500 tabular-nums">
                                  收信 {sentShortDate}
                                </span>
                              ) : null}
                              {importedRecord && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-md">
                                  <CheckCircle2 size={11} />
                                  已匯入過
                                </span>
                              )}
                              <span className="text-sm font-bold text-slate-800 truncate">
                                {item.email.subject}
                              </span>
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                              {item.email.from && (
                                <span
                                  className="inline-flex items-center gap-1 text-slate-600 max-w-xs truncate"
                                  title={item.email.from}
                                >
                                  <AtSign size={11} className="text-slate-400 flex-shrink-0" />
                                  {item.email.from}
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1">
                                <FileText size={12} />
                                {pdfName ? pdfName : '無 PDF 附件（將解析信件內文）'}
                              </span>
                              {matchedAcc && (
                                <span className="text-slate-600 font-medium">
                                  預設帳戶：{matchedAcc.bankName} {matchedAcc.name}
                                </span>
                              )}
                              {importedRecord && (
                                <span className="text-emerald-700 font-bold tabular-nums">
                                  匯入紀錄：{importedRecord.month || '已同步'} ·{' '}
                                  {importedRecord.accountCount} 個帳戶（結餘合計 $
                                  {importedRecord.endingBalanceSum.toLocaleString()}）
                                  {importedRecord.txCount > 0
                                    ? ` · ${importedRecord.txCount} 筆明細`
                                    : ''}
                                  {importedRecord.importedAt
                                    ? ` (${importedRecord.importedAt.slice(0, 10)})`
                                    : ''}
                                </span>
                              )}
                            </div>

                            {item.errorMsg && (
                              <div className="mt-1.5 text-xs text-rose-600 font-medium flex items-center gap-1.5">
                                <AlertTriangle size={13} />
                                <span>{item.errorMsg}</span>
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setMatchedEmails(prev =>
                                  prev.map(m =>
                                    m.email.messageId === item.email.messageId
                                      ? { ...m, showCustomPassword: !m.showCustomPassword }
                                      : m
                                  )
                                )
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
                              title="若此封信件需臨時覆寫密碼，可單獨指定"
                            >
                              <KeyRound size={12} />
                              臨時密碼
                            </button>

                            {item.status === 'downloading' && (
                              <span className="text-xs font-bold text-indigo-600 inline-flex items-center gap-1">
                                <Loader2 size={13} className="animate-spin" /> 下載中
                              </span>
                            )}
                            {item.status === 'decrypting' && (
                              <span className="text-xs font-bold text-indigo-600 inline-flex items-center gap-1">
                                <Loader2 size={13} className="animate-spin" /> 解密中
                              </span>
                            )}
                            {item.status === 'parsing' && (
                              <span className="text-xs font-bold text-indigo-600 inline-flex items-center gap-1">
                                <Loader2 size={13} className="animate-spin" /> AI 解析中
                              </span>
                            )}
                            {item.status === 'parsed' && (
                              <span className="text-xs font-bold text-emerald-600 inline-flex items-center gap-1">
                                <CheckCircle2 size={14} /> 已解析
                              </span>
                            )}
                            {item.status === 'error' && (
                              <button
                                type="button"
                                onClick={() => handleRetrySingleEmail(item)}
                                disabled={isProcessing}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-50"
                              >
                                <RefreshCw size={12} /> 重試
                              </button>
                            )}
                          </div>
                        </div>

                        {item.showCustomPassword && (
                          <div className="pl-7 flex flex-wrap items-center gap-2">
                            <input
                              type="password"
                              value={item.customPassword}
                              onChange={e =>
                                setMatchedEmails(prev =>
                                  prev.map(m =>
                                    m.email.messageId === item.email.messageId
                                      ? { ...m, customPassword: e.target.value }
                                      : m
                                  )
                                )
                              }
                              placeholder="輸入此封信件專屬 PDF 密碼（例如出生年月日）"
                              autoComplete="off"
                              className="w-72 bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-mono outline-none focus:border-indigo-500"
                            />
                            {item.customPassword.trim() && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = rules.map(r =>
                                    r.id === item.rule.id
                                      ? { ...r, pdfPassword: item.customPassword.trim() }
                                      : r
                                  );
                                  updateLocalRules(next);
                                  handleSaveSettingsToDb(next);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-[11px] font-bold hover:bg-indigo-100"
                              >
                                設為「{currentRule.bankName}」預設密碼並存庫
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Step 3: Parsed Draft Preview & Commit */}
          {drafts.length > 0 && (
            <div className="border border-emerald-200 rounded-2xl overflow-hidden bg-white">
              <div className="px-4 py-3 bg-emerald-50/70 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={17} className="text-emerald-600" />
                  <span className="text-sm font-black text-slate-800">
                    解析完成預覽（請核對各帳戶餘額與利息後再寫入）
                  </span>
                </div>
                <span className="text-[11px] font-bold text-slate-500">
                  系統會依對帳單月份比對最新期別，避免舊月份蓋過最新帳戶餘額
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs min-w-[900px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <th className="p-2.5 text-center w-10">匯入</th>
                      <th className="p-2.5">銀行 / 對帳單帳戶與交易明細</th>
                      <th className="p-2.5 w-48">對應銀行帳戶</th>
                      <th className="p-2.5 w-32">對帳單月份</th>
                      <th className="p-2.5 w-36 text-right">期末餘額</th>
                      <th className="p-2.5 w-28 text-right">本期利息</th>
                      <th className="p-2.5 w-24 text-center">更新帳戶餘額</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {drafts.map(draft => {
                      const matchedAccount = accounts.find(a => a.id === draft.targetAccountId);
                      const existingStmt =
                        draft.targetAccountId && draft.month
                          ? statementLookupMap.get(`${draft.targetAccountId}::${draft.month}`)
                          : undefined;

                      return (
                        <React.Fragment key={draft.draftId}>
                          <tr className="hover:bg-slate-50/60">
                            <td className="p-2.5 text-center">
                              <input
                                type="checkbox"
                                checked={draft.include}
                                onChange={e =>
                                  setDrafts(prev =>
                                    prev.map(d =>
                                      d.draftId === draft.draftId
                                        ? { ...d, include: e.target.checked }
                                        : d
                                    )
                                  )
                                }
                                className="w-4 h-4 accent-emerald-600 rounded"
                              />
                            </td>
                            <td className="p-2.5">
                              <div className="font-bold text-slate-800">
                                {draft.bankName} · {draft.accountLabel}
                                {draft.accountNumberMask && (
                                  <span className="ml-1.5 text-[11px] font-mono text-slate-400">
                                    ({draft.accountNumberMask})
                                  </span>
                                )}
                              </div>
                              <div
                                className="text-[11px] text-slate-500 truncate max-w-xs"
                                title={draft.emailSubject}
                              >
                                {draft.attachmentName}
                                {draft.statementDate ? ` · 基準日 ${draft.statementDate}` : ''}
                              </div>
                              {draft.summaryNote && (
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                  {draft.summaryNote}
                                </div>
                              )}
                              {draft.transactions.length > 0 && (
                                <div className="mt-1.5 flex flex-wrap items-center gap-3">
                                  <label className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={draft.importTransactions}
                                      onChange={e =>
                                        setDrafts(prev =>
                                          prev.map(d =>
                                            d.draftId === draft.draftId
                                              ? { ...d, importTransactions: e.target.checked }
                                              : d
                                          )
                                        )
                                      }
                                      className="w-3.5 h-3.5 accent-indigo-600 rounded"
                                    />
                                    同時寫入 {draft.transactions.length} 筆收支/利息明細
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDrafts(prev =>
                                        prev.map(d =>
                                          d.draftId === draft.draftId
                                            ? { ...d, showTxPreview: !d.showTxPreview }
                                            : d
                                        )
                                      )
                                    }
                                    className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-indigo-600"
                                  >
                                    <ListOrdered size={12} />
                                    {draft.showTxPreview ? '收合明細' : '檢視明細'}
                                  </button>
                                </div>
                              )}
                            </td>
                            <td className="p-2.5">
                              <select
                                value={draft.targetAccountId}
                                onChange={e =>
                                  setDrafts(prev =>
                                    prev.map(d =>
                                      d.draftId === draft.draftId
                                        ? {
                                            ...d,
                                            targetAccountId: e.target.value,
                                            include: Boolean(e.target.value),
                                          }
                                        : d
                                    )
                                  )
                                }
                                className={`w-full border rounded-lg px-2 py-1.5 font-bold outline-none ${
                                  draft.targetAccountId
                                    ? 'bg-white border-slate-200 text-slate-800'
                                    : 'bg-amber-50 border-amber-300 text-amber-800'
                                }`}
                              >
                                <option value="">-- 請選擇存款帳戶 --</option>
                                {accounts.map(a => (
                                  <option key={a.id} value={a.id}>
                                    {a.bankName ? `${a.bankName} ` : ''}
                                    {a.name}
                                  </option>
                                ))}
                              </select>
                              {matchedAccount && (
                                <div className="text-[10px] text-slate-400 font-medium mt-0.5 tabular-nums">
                                  現有餘額 ${(matchedAccount.balance || 0).toLocaleString()}
                                </div>
                              )}
                              {existingStmt && (
                                <div className="text-[10px] text-amber-600 font-bold mt-0.5 tabular-nums">
                                  將更新同月紀錄 (${existingStmt.endingBalance.toLocaleString()})
                                </div>
                              )}
                            </td>
                            <td className="p-2.5">
                              <input
                                type="month"
                                value={draft.month}
                                onChange={e =>
                                  setDrafts(prev =>
                                    prev.map(d =>
                                      d.draftId === draft.draftId
                                        ? { ...d, month: e.target.value }
                                        : d
                                    )
                                  )
                                }
                                className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 font-mono font-bold text-slate-800 tabular-nums"
                              />
                            </td>
                            <td className="p-2.5">
                              <input
                                type="number"
                                value={draft.endingBalance}
                                onChange={e =>
                                  setDrafts(prev =>
                                    prev.map(d =>
                                      d.draftId === draft.draftId
                                        ? { ...d, endingBalance: Number(e.target.value) }
                                        : d
                                    )
                                  )
                                }
                                className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-right font-mono font-black text-slate-900 tabular-nums"
                              />
                            </td>
                            <td className="p-2.5">
                              <input
                                type="number"
                                value={draft.interestEarned}
                                onChange={e =>
                                  setDrafts(prev =>
                                    prev.map(d =>
                                      d.draftId === draft.draftId
                                        ? { ...d, interestEarned: Number(e.target.value) }
                                        : d
                                    )
                                  )
                                }
                                className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-right font-mono font-bold text-emerald-700 tabular-nums"
                              />
                            </td>
                            <td className="p-2.5 text-center">
                              <input
                                type="checkbox"
                                checked={draft.updateAccountBalance}
                                onChange={e =>
                                  setDrafts(prev =>
                                    prev.map(d =>
                                      d.draftId === draft.draftId
                                        ? { ...d, updateAccountBalance: e.target.checked }
                                        : d
                                    )
                                  )
                                }
                                className="w-4 h-4 accent-indigo-600 rounded"
                                title="同步更新銀行存款頁面的目前餘額"
                              />
                            </td>
                          </tr>

                          {draft.showTxPreview && draft.transactions.length > 0 && (
                            <tr className="bg-slate-50/70">
                              <td colSpan={7} className="px-4 py-3">
                                <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-xl bg-white">
                                  <table className="w-full text-left border-collapse text-[11px]">
                                    <thead>
                                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                                        <th className="p-2 w-24">日期</th>
                                        <th className="p-2 w-20">類型</th>
                                        <th className="p-2">摘要 / 交易說明</th>
                                        <th className="p-2 w-24 text-right">金額</th>
                                        <th className="p-2 w-28 text-right">交易後餘額</th>
                                        <th className="p-2 w-10 text-center">刪</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {draft.transactions.map((tx, txIdx) => (
                                        <tr key={txIdx}>
                                          <td className="p-1.5 font-mono tabular-nums text-slate-600">
                                            {tx.txDate}
                                          </td>
                                          <td className="p-1.5">
                                            <select
                                              value={tx.txType}
                                              onChange={e =>
                                                setDrafts(prev =>
                                                  prev.map(d =>
                                                    d.draftId === draft.draftId
                                                      ? {
                                                          ...d,
                                                          transactions: d.transactions.map(
                                                            (item, i) =>
                                                              i === txIdx
                                                                ? {
                                                                    ...item,
                                                                    txType: e.target.value as any,
                                                                  }
                                                                : item
                                                          ),
                                                        }
                                                      : d
                                                  )
                                                )
                                              }
                                              className="bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5 text-[11px] font-bold text-slate-700"
                                            >
                                              <option value="deposit">存入</option>
                                              <option value="withdrawal">支出</option>
                                              <option value="interest">利息</option>
                                              <option value="transfer">轉帳</option>
                                            </select>
                                          </td>
                                          <td className="p-1.5 font-medium text-slate-800">
                                            {tx.description}
                                            {tx.note ? (
                                              <span className="text-slate-400 ml-1">
                                                ({tx.note})
                                              </span>
                                            ) : null}
                                          </td>
                                          <td
                                            className={`p-1.5 text-right font-mono font-bold tabular-nums ${
                                              tx.amount >= 0 ? 'text-emerald-700' : 'text-rose-600'
                                            }`}
                                          >
                                            {tx.amount >= 0 ? '+' : ''}
                                            {tx.amount.toLocaleString()}
                                          </td>
                                          <td className="p-1.5 text-right font-mono tabular-nums text-slate-500">
                                            {tx.balanceAfter !== undefined
                                              ? `$${tx.balanceAfter.toLocaleString()}`
                                              : '-'}
                                          </td>
                                          <td className="p-1.5 text-center">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setDrafts(prev =>
                                                  prev.map(d =>
                                                    d.draftId === draft.draftId
                                                      ? {
                                                          ...d,
                                                          transactions: d.transactions.filter(
                                                            (_, i) => i !== txIdx
                                                          ),
                                                        }
                                                      : d
                                                  )
                                                )
                                              }
                                              className="text-slate-400 hover:text-rose-500"
                                              title="移除此筆明細"
                                            >
                                              <X size={12} />
                                            </button>
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            {accounts.length === 0 && (
              <span className="text-amber-600 font-bold">
                提示：您尚未建立銀行存款帳戶資料，建議先新增帳戶以對應對帳單。
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-600 font-bold text-sm hover:bg-slate-100 transition-colors"
            >
              關閉
            </button>
            {drafts.length > 0 && (
              <button
                type="button"
                onClick={handleCommitDeposits}
                disabled={isSaving || readyDraftCount === 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700 transition-colors shadow-lg shadow-emerald-100 disabled:opacity-50"
              >
                {isSaving ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <CheckCircle2 size={16} />
                )}
                確認同步銀行對帳單（{readyDraftCount} 筆）
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
