import React, { useEffect, useMemo, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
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
  Check,
  ShieldCheck,
  Save,
  ListOrdered,
} from 'lucide-react';
import { addDoc, collection, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import {
  CreditCard,
  CreditCardBill,
  CreditCardTransaction,
  SPENDING_CATEGORIES,
  User,
} from '../types';
import { genericAiCall, Type } from '../services/aiService';
import {
  BankMailRule,
  DEFAULT_BANK_MAIL_RULES,
  GmailAuthExpiredError,
  GmailBillEmailMeta,
  ImportedEmailRecord,
  connectGmailWithGoogle,
  fetchGmailAttachmentBytes,
  getGmailAccessToken,
  loadGmailSettingsFromFirestore,
  loadImportedGmailHistory,
  saveGmailSettingsToFirestore,
  saveImportedGmailHistory,
  searchGmailMessages,
  trySilentGmailConnect,
} from '../services/gmailService';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const RULES_STORAGE_KEY = 'creditCardGmailRules_v1';

interface GmailBillImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  cards: CreditCard[];
  bills: CreditCardBill[];
  existingTransactions?: CreditCardTransaction[];
  selectedYear: number;
  onSuccess: (msg: string) => void;
}

interface MatchedEmailItem {
  email: GmailBillEmailMeta;
  rule: BankMailRule;
  selected: boolean;
  customPassword: string;
  showCustomPassword: boolean;
  status: 'idle' | 'downloading' | 'decrypting' | 'parsing' | 'parsed' | 'error';
  errorMsg?: string;
}

interface ParsedTxItem {
  txDate: string;
  merchant: string;
  category: string;
  amount: number;
  note?: string;
}

interface ParsedBillDraft {
  messageId: string;
  emailSubject: string;
  attachmentName: string;
  bankName: string;
  targetCardId: string;
  month: string; // YYYY-MM
  amount: number;
  minimumPayment: number;
  dueDate: string;
  statementDate: string;
  summaryNote: string;
  isPaid: boolean;
  include: boolean;
  importTransactions: boolean;
  transactions: ParsedTxItem[];
  showTxPreview?: boolean;
}

function autoMatchCardId(bankName: string, cards: CreditCard[]): string {
  if (!cards.length) return '';
  const clean = (s: string) => s.replace(/銀行|商業|國際|\s+/g, '').toLowerCase();
  const target = clean(bankName);

  const aliases: Record<string, string[]> = {
    聯邦: ['聯邦', 'ubot'],
    台新: ['台新', 'taishin'],
    國泰世華: ['國泰', '國泰世華', 'cathay', 'cube'],
    星展: ['星展', 'dbs'],
    玉山: ['玉山', 'esun'],
    中國信託: ['中國信託', '中信', 'ctbc'],
  };

  for (const card of cards) {
    const bankClean = clean(card.bank || '');
    const nameClean = clean(card.name || '');
    if (bankClean && (bankClean.includes(target) || target.includes(bankClean))) {
      return card.id;
    }
    const keys = aliases[target] || [target];
    if (keys.some(k => bankClean.includes(k) || nameClean.includes(k))) {
      return card.id;
    }
  }
  return '';
}

function mergeRulesWithCards(baseRules: BankMailRule[], cards: CreditCard[]): BankMailRule[] {
  return baseRules.map(rule => ({
    ...rule,
    pdfPassword: rule.pdfPassword || '',
    targetCardId:
      rule.targetCardId && cards.some(c => c.id === rule.targetCardId)
        ? rule.targetCardId
        : autoMatchCardId(rule.bankName, cards),
  }));
}

function loadLocalRuleMetadata(cards: CreditCard[]): BankMailRule[] {
  let base = DEFAULT_BANK_MAIL_RULES;
  try {
    const raw = localStorage.getItem(RULES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        base = parsed;
      }
    }
  } catch {
    // ignore storage read error
  }
  return mergeRulesWithCards(base, cards);
}

function normalizeTxDate(rawDate: string | undefined, statementMonth: string): string {
  const fallbackMonth = /^\d{4}-\d{2}$/.test(statementMonth)
    ? statementMonth
    : new Date().toISOString().slice(0, 7);
  if (!rawDate) return `${fallbackMonth}-01`;

  const s = rawDate.trim();
  // YYYY-MM-DD or YYYY/MM/DD
  const adFull = s.match(/^(20\d{2})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (adFull) {
    return `${adFull[1]}-${adFull[2].padStart(2, '0')}-${adFull[3].padStart(2, '0')}`;
  }
  // ROC YYY/MM/DD (e.g. 115/10/05)
  const rocFull = s.match(/^(1[0-3]\d)[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (rocFull) {
    return `${Number(rocFull[1]) + 1911}-${rocFull[2].padStart(2, '0')}-${rocFull[3].padStart(2, '0')}`;
  }
  // MM/DD or MM-DD -> infer year relative to statementMonth
  const mmdd = s.match(/^(\d{1,2})[/\-.](\d{1,2})$/);
  if (mmdd) {
    const [stmtY, stmtM] = fallbackMonth.split('-').map(Number);
    const txM = Number(mmdd[1]);
    const txD = Number(mmdd[2]);
    if (txM >= 1 && txM <= 12 && txD >= 1 && txD <= 31) {
      // If statement is Jan (1) and tx is Dec (12), tx year is stmtY - 1
      const year = stmtM <= 2 && txM >= 11 ? stmtY - 1 : stmtY;
      return `${year}-${String(txM).padStart(2, '0')}-${String(txD).padStart(2, '0')}`;
    }
  }
  return `${fallbackMonth}-01`;
}

async function decryptAndExtractPdf(
  pdfBytes: Uint8Array,
  passwordCandidates: string[]
): Promise<{ text: string; pageImages: string[]; numPages: number }> {
  const uniqueCandidates = Array.from(
    new Set(passwordCandidates.map(p => (p || '').trim()).filter(Boolean))
  );
  const attempts: (string | undefined)[] =
    uniqueCandidates.length > 0 ? [...uniqueCandidates, undefined] : [undefined];

  let pdfDoc: pdfjsLib.PDFDocumentProxy | null = null;
  let activeTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
  let lastPasswordError = false;

  for (const pwd of attempts) {
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    try {
      loadingTask = pdfjsLib.getDocument({
        data: pdfBytes.slice(),
        password: pwd,
        verbosity: 0,
      });
      pdfDoc = await loadingTask.promise;
      activeTask = loadingTask;
      break;
    } catch (err: any) {
      if (loadingTask) {
        try {
          await loadingTask.destroy();
        } catch {
          // ignore
        }
      }
      if (err?.name === 'PasswordException' || err?.code === 1 || err?.code === 2) {
        lastPasswordError = true;
        continue;
      }
      throw new Error(err?.message || 'PDF 檔案讀取失敗');
    }
  }

  if (!pdfDoc) {
    if (lastPasswordError) {
      throw new Error(
        uniqueCandidates.length > 0
          ? 'PDF 密碼錯誤（請確認該銀行專屬密碼或身分證+生日規則）'
          : '此 PDF 已加密，請先為該銀行設定解密密碼'
      );
    }
    throw new Error('無法開啟 PDF 檔案');
  }

  try {
    const numPages = pdfDoc.numPages;
    const textPages = Math.min(numPages, 12);
    const textChunks: string[] = [];

    for (let pageNo = 1; pageNo <= textPages; pageNo++) {
      const page = await pdfDoc.getPage(pageNo);
      try {
        const textContent = await page.getTextContent();
        const pageStr = textContent.items
          .map((item: any) => ('str' in item ? item.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (pageStr) {
          textChunks.push(`[第 ${pageNo} 頁]\n${pageStr}`);
        }
      } catch {
        // ignore text extraction issues on custom font encodings
      }
    }

    const combinedText = textChunks.join('\n\n').slice(0, 22000);
    // Render more pages as images if extracted text is sparse (custom font encoding PDFs)
    const imagePages = combinedText.length < 1500 ? Math.min(numPages, 5) : Math.min(numPages, 3);
    const pageImages: string[] = [];

    for (let pageNo = 1; pageNo <= imagePages; pageNo++) {
      const page = await pdfDoc.getPage(pageNo);
      const viewport = page.getViewport({ scale: 1.65 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
        const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        const base64 = dataUrl.split(',')[1];
        if (base64) {
          pageImages.push(base64);
        }
      }
    }

    return {
      text: combinedText,
      pageImages,
      numPages,
    };
  } finally {
    try {
      await pdfDoc.cleanup();
      await activeTask?.destroy();
    } catch {
      // ignore cleanup error
    }
  }
}

async function parseStatementWithGemini(params: {
  bankName: string;
  subject: string;
  inferredMonth: string | null;
  pdfText: string;
  pageImages: string[];
  emailBodyText: string;
}): Promise<{
  bankName: string;
  statementMonth: string;
  totalAmountDue: number;
  minimumPayment: number;
  dueDate: string;
  statementDate: string;
  summaryNote: string;
  transactions: ParsedTxItem[];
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

  parts.push({
    text: `請解析這份台灣銀行信用卡電子帳單（預期銀行：${params.bankName}，信件主旨：${params.subject}，主旨推測帳單月份：${params.inferredMonth || '未知'}）。

【特別注意事項】
1. 帳單總額：請依帳單上的「本期應繳總金額 / 本期應繳金額 / 本期應付總額 / 應繳總額 / Total Amount Due」為準（新台幣整數）。請勿誤抓「最低應繳金額」或「上期應繳金額」。若本期應繳為 0 或負數（溢繳），totalAmountDue 請填 0。
2. 帳單月份 statementMonth 必須是「YYYY-MM」西元年格式。若帳單或主旨寫民國年（例如 115年10月 或 11510），請務必加 1911 換算為西元年（例如 2026-10）。
3. 消費明細 transactions：請儘可能完整擷取本期帳單內的每一筆「新增消費明細 / 刷卡消費 / 分期入帳 / 國外消費 / 退刷」：
   - 不包含「上期應繳金額」、「自動扣繳/自行繳款入帳」等還款紀錄。
   - txDate 請轉成「YYYY-MM-DD」（民國年請加 1911；若帳單只有 MM/DD，依帳單月份推算正確西元年份）。
   - category 必須從以下選擇：${SPENDING_CATEGORIES.join('、')}。
   - amount 為新台幣金額（一般消費為正數，退刷或折抵回饋為負數）。
4. 只擷取帳單財務數值，不要回傳身分證或完整卡號。

${params.pdfText ? `--- PDF 擷取文字 ---\n${params.pdfText}\n` : ''}
${params.emailBodyText ? `--- 信件內文參考 ---\n${params.emailBodyText.slice(0, 2000)}\n` : ''}`,
  });

  const result = await genericAiCall({
    model: 'gemini-4-hydrogen',
    contents: [{ parts }],
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        bankName: { type: Type.STRING, description: '發卡銀行名稱' },
        statementMonth: {
          type: Type.STRING,
          description: '帳單月份，格式必須為 YYYY-MM，例如 2026-08',
        },
        totalAmountDue: {
          type: Type.NUMBER,
          description: '本期應繳總金額（新台幣整數，不可用最低應繳金額代替）',
        },
        minimumPayment: {
          type: Type.NUMBER,
          description: '本期最低應繳金額（新台幣整數，找不到填 0）',
        },
        dueDate: {
          type: Type.STRING,
          description: '繳款截止日，格式 YYYY-MM-DD 或帳單顯示文字',
        },
        statementDate: {
          type: Type.STRING,
          description: '帳單結帳日，格式 YYYY-MM-DD 或帳單顯示文字',
        },
        summaryNote: {
          type: Type.STRING,
          description: '30字以內辨識摘要，說明應繳總額與繳款期限',
        },
        transactions: {
          type: Type.ARRAY,
          description: '本期刷卡消費明細陣列',
          items: {
            type: Type.OBJECT,
            properties: {
              txDate: { type: Type.STRING, description: '消費日期 YYYY-MM-DD' },
              merchant: { type: Type.STRING, description: '消費商店或摘要名稱' },
              category: {
                type: Type.STRING,
                enum: [...SPENDING_CATEGORIES],
                description: '消費分類',
              },
              amount: { type: Type.NUMBER, description: '新台幣金額' },
              note: { type: Type.STRING, description: '選填備註' },
            },
            required: ['txDate', 'merchant', 'category', 'amount'],
          },
        },
      },
      required: ['statementMonth', 'totalAmountDue'],
    },
  });

  const resolvedMonth = /^\d{4}-\d{2}$/.test(result?.statementMonth || '')
    ? result.statementMonth
    : params.inferredMonth || '';

  const rawTxs = Array.isArray(result?.transactions) ? result.transactions : [];
  const validCatSet = new Set<string>(SPENDING_CATEGORIES);
  const transactions: ParsedTxItem[] = rawTxs
    .filter((t: any) => t && t.merchant && !isNaN(Number(t.amount)))
    .map((t: any) => ({
      txDate: normalizeTxDate(t.txDate, resolvedMonth),
      merchant: String(t.merchant).trim().slice(0, 120),
      category: validCatSet.has(t.category) ? t.category : '其他消費',
      amount: Math.round(Number(t.amount) || 0),
      note: t.note ? String(t.note).trim().slice(0, 120) : '',
    }));

  return {
    bankName: result?.bankName || params.bankName,
    statementMonth: resolvedMonth,
    totalAmountDue: Math.max(0, Math.round(Number(result?.totalAmountDue) || 0)),
    minimumPayment: Math.max(0, Math.round(Number(result?.minimumPayment) || 0)),
    dueDate: result?.dueDate || '',
    statementDate: result?.statementDate || '',
    summaryNote: result?.summaryNote || '',
    transactions,
  };
}

export const GmailBillImportModal: React.FC<GmailBillImportModalProps> = ({
  isOpen,
  onClose,
  user,
  cards,
  bills,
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
  const [importedHistoryMap, setImportedHistoryMap] = useState<Record<string, ImportedEmailRecord>>({});

  const [isSearching, setIsSearching] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [yearFilter, setYearFilter] = useState<string>('all');
  const [maxPerBank, setMaxPerBank] = useState<number>(5);
  const [showRuleEditor, setShowRuleEditor] = useState(true);
  const [rules, setRules] = useState<BankMailRule[]>(() => loadLocalRuleMetadata(cards));
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [newRuleBank, setNewRuleBank] = useState('');
  const [newRuleQuery, setNewRuleQuery] = useState('');
  const [newRulePassword, setNewRulePassword] = useState('');

  const [matchedEmails, setMatchedEmails] = useState<MatchedEmailItem[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [drafts, setDrafts] = useState<ParsedBillDraft[]>([]);
  const [markImportedAsPaid, setMarkImportedAsPaid] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const hasMemoryToken = Boolean(getGmailAccessToken());
    setGmailConnected(hasMemoryToken);
    setErrorMsg(null);
    setSettingsSavedMsg(null);

    let active = true;
    setIsLoadingSettings(true);
    Promise.all([
      loadGmailSettingsFromFirestore(user?.uid),
      loadImportedGmailHistory(user?.uid),
    ])
      .then(([saved, importedHist]) => {
        if (!active) return;
        if (saved && Array.isArray(saved.rules) && saved.rules.length > 0) {
          setRules(mergeRulesWithCards(saved.rules, cards));
          setFallbackPassword(saved.fallbackPassword || '');
        } else {
          setRules(loadLocalRuleMetadata(cards));
        }
        if (importedHist) {
          setImportedHistoryMap(importedHist);
        }
      })
      .catch(() => {
        if (active) setRules(loadLocalRuleMetadata(cards));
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
          // ignore; user can still click connect button
        })
        .finally(() => {
          if (active) setIsSilentChecking(false);
        });
    }

    return () => {
      active = false;
    };
  }, [isOpen, user?.uid, user?.email, cards]);

  const updateLocalRules = (next: BankMailRule[]) => {
    setRules(next);
    try {
      // Cache only non-password rule metadata locally; passwords live in Firestore
      const nonSensitive = next.map(({ pdfPassword: _omit, ...rest }) => rest);
      localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify(nonSensitive));
    } catch {
      // ignore storage quota errors
    }
  };

  const handleSaveSettingsToDb = async (overrideRules?: BankMailRule[]) => {
    setIsSavingSettings(true);
    setErrorMsg(null);
    setSettingsSavedMsg(null);
    const targetRules = overrideRules || rules;
    try {
      await saveGmailSettingsToFirestore(user?.uid, {
        rules: targetRules,
        fallbackPassword: fallbackPassword.trim(),
      });
      setSettingsSavedMsg('各銀行密碼與對應設定已儲存至資料庫');
      setTimeout(() => setSettingsSavedMsg(null), 3500);
    } catch (err: any) {
      setErrorMsg(err?.message || '儲存銀行密碼至資料庫時發生錯誤。');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const billLookupMap = useMemo(() => {
    const map = new Map<string, CreditCardBill>();
    bills.forEach(b => map.set(`${b.cardId}::${b.month}`, b));
    return map;
  }, [bills]);

  const importedEmailLookup = useMemo(() => {
    const map = new Map<string, ImportedEmailRecord>();

    Object.entries(importedHistoryMap).forEach(([msgId, rec]) => {
      if (msgId && rec) {
        map.set(msgId, rec);
      }
    });

    const txGroups = new Map<
      string,
      { count: number; bankName: string; month: string; cardId: string }
    >();
    existingTransactions.forEach(t => {
      if (!t.sourceMessageId) return;
      const cur = txGroups.get(t.sourceMessageId);
      if (cur) {
        cur.count += 1;
      } else {
        txGroups.set(t.sourceMessageId, {
          count: 1,
          bankName: t.bankName || '',
          month: t.statementMonth || '',
          cardId: t.cardId || '',
        });
      }
    });

    txGroups.forEach((group, msgId) => {
      const existingRec = map.get(msgId);
      const linkedBill =
        group.cardId && group.month
          ? billLookupMap.get(`${group.cardId}::${group.month}`)
          : undefined;
      if (existingRec) {
        map.set(msgId, {
          ...existingRec,
          txCount: Math.max(existingRec.txCount || 0, group.count),
          amount: existingRec.amount || linkedBill?.amount || 0,
        });
      } else {
        map.set(msgId, {
          messageId: msgId,
          importedAt: '',
          bankName: group.bankName,
          month: group.month,
          amount: linkedBill?.amount || 0,
          cardId: group.cardId,
          txCount: group.count,
        });
      }
    });

    return map;
  }, [importedHistoryMap, existingTransactions, billLookupMap]);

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

    const activeRules = rules.filter(r => r.enabled && r.subjectQuery.trim());
    if (activeRules.length === 0) {
      setErrorMsg('請至少啟用一個銀行信件搜尋規則。');
      return;
    }

    setIsSearching(true);
    setErrorMsg(null);
    setDrafts([]);

    try {
      const seenMessageIds = new Set<string>();
      const collected: MatchedEmailItem[] = [];

      for (const rule of activeRules) {
        const cleanQuery = rule.subjectQuery.trim();
        const gmailQuery = `subject:(${cleanQuery})`;
        const emails = await searchGmailMessages(token, gmailQuery, maxPerBank);

        for (const email of emails) {
          if (seenMessageIds.has(email.messageId)) continue;
          if (yearFilter !== 'all' && email.inferredMonth && !email.inferredMonth.startsWith(yearFilter)) {
            continue;
          }
          seenMessageIds.add(email.messageId);

          const matchedCardId = rule.targetCardId || autoMatchCardId(rule.bankName, cards);
          const existingBill =
            matchedCardId && email.inferredMonth
              ? billLookupMap.get(`${matchedCardId}::${email.inferredMonth}`)
              : undefined;
          const alreadyImported = importedEmailLookup.has(email.messageId);

          collected.push({
            email,
            rule: { ...rule, targetCardId: matchedCardId },
            selected: !alreadyImported && !(existingBill && existingBill.amount > 0),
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
      setErrorMsg(err?.message || '搜尋 Gmail 帳單時發生錯誤。');
    } finally {
      setIsSearching(false);
    }
  };

  const processOneEmail = async (item: MatchedEmailItem, token: string): Promise<ParsedBillDraft | null> => {
    const updateRow = (patch: Partial<MatchedEmailItem>) => {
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
      const parsed = await parseStatementWithGemini({
        bankName: latestRule.bankName,
        subject: item.email.subject,
        inferredMonth: item.email.inferredMonth,
        pdfText,
        pageImages,
        emailBodyText: item.email.bodyText || item.email.snippet,
      });

      updateRow({ status: 'parsed', errorMsg: undefined });

      const targetCardId =
        latestRule.targetCardId || autoMatchCardId(parsed.bankName || latestRule.bankName, cards);
      const month = parsed.statementMonth || item.email.inferredMonth || `${selectedYear}-01`;
      const existingBill = targetCardId ? billLookupMap.get(`${targetCardId}::${month}`) : undefined;

      return {
        messageId: item.email.messageId,
        emailSubject: item.email.subject,
        attachmentName,
        bankName: parsed.bankName || latestRule.bankName,
        targetCardId,
        month,
        amount: parsed.totalAmountDue,
        minimumPayment: parsed.minimumPayment,
        dueDate: parsed.dueDate,
        statementDate: parsed.statementDate,
        summaryNote: parsed.summaryNote,
        isPaid: existingBill ? Boolean(existingBill.isPaid) : markImportedAsPaid,
        include: Boolean(targetCardId),
        importTransactions: parsed.transactions.length > 0,
        transactions: parsed.transactions,
        showTxPreview: false,
      };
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
      return null;
    }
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
      setErrorMsg('請先勾選至少一封電子帳單信件。');
      return;
    }

    setIsProcessing(true);
    setErrorMsg(null);
    const nextDrafts: ParsedBillDraft[] = [...drafts];

    try {
      for (const item of targets) {
        const draft = await processOneEmail(item, token);
        if (draft) {
          const idx = nextDrafts.findIndex(d => d.messageId === draft.messageId);
          if (idx >= 0) {
            nextDrafts[idx] = draft;
          } else {
            nextDrafts.push(draft);
          }
        }
      }
      setDrafts(nextDrafts);
    } catch (err: any) {
      setErrorMsg(err?.message || '處理過程中發生錯誤。');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRetrySingleEmail = async (item: MatchedEmailItem) => {
    const token = getGmailAccessToken();
    if (!token) {
      setGmailConnected(false);
      setErrorMsg('Gmail 授權已過期，請重新連結 Google 帳號。');
      return;
    }
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const draft = await processOneEmail(item, token);
      if (draft) {
        setDrafts(prev => {
          const idx = prev.findIndex(d => d.messageId === draft.messageId);
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = draft;
            return copy;
          }
          return [...prev, draft];
        });
      }
    } catch (err: any) {
      setErrorMsg(err?.message || '重試解析失敗。');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCommitBills = async () => {
    const validDrafts = drafts.filter(
      d => d.include && d.targetCardId && /^\d{4}-\d{2}$/.test(d.month)
    );
    if (validDrafts.length === 0) {
      setErrorMsg('請確認預覽清單中至少有一筆已選擇對應信用卡與有效月份。');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    try {
      let created = 0;
      let updated = 0;
      let txCount = 0;

      const committedHistory: ImportedEmailRecord[] = [];
      const nowIso = new Date().toISOString();

      for (const d of validDrafts) {
        const roundedAmount = Math.max(0, Math.round(Number(d.amount) || 0));
        const existing = bills.find(b => b.cardId === d.targetCardId && b.month === d.month);
        if (existing) {
          await updateDoc(doc(db, 'creditCardBills', existing.id), {
            amount: roundedAmount,
            isPaid: d.isPaid,
            uid: existing.uid || user.uid,
          });
          updated++;
        } else {
          await addDoc(collection(db, 'creditCardBills'), {
            cardId: d.targetCardId,
            month: d.month,
            amount: roundedAmount,
            isPaid: d.isPaid,
            uid: user.uid,
          });
          created++;
        }

        if (d.importTransactions && d.transactions.length > 0) {
          // Avoid duplicate lines if re-importing the same card & statement month from Gmail
          const oldImportedTxs = existingTransactions.filter(
            t =>
              t.cardId === d.targetCardId &&
              t.statementMonth === d.month &&
              (t.source === 'gmail' || (d.messageId && t.sourceMessageId === d.messageId))
          );
          for (const oldTx of oldImportedTxs) {
            await deleteDoc(doc(db, 'creditCardTransactions', oldTx.id));
          }

          for (const tx of d.transactions) {
            await addDoc(collection(db, 'creditCardTransactions'), {
              uid: user.uid,
              cardId: d.targetCardId,
              bankName: d.bankName,
              statementMonth: d.month,
              txDate: tx.txDate,
              merchant: tx.merchant,
              category: tx.category,
              amount: Math.round(Number(tx.amount) || 0),
              currency: 'TWD',
              note: tx.note || '',
              source: 'gmail',
              sourceMessageId: d.messageId,
            });
            txCount++;
          }
        }

        if (d.messageId) {
          committedHistory.push({
            messageId: d.messageId,
            importedAt: nowIso,
            bankName: d.bankName,
            month: d.month,
            amount: roundedAmount,
            cardId: d.targetCardId,
            txCount: d.importTransactions ? d.transactions.length : 0,
          });
        }
      }

      if (committedHistory.length > 0) {
        await saveImportedGmailHistory(user?.uid, committedHistory);
        setImportedHistoryMap(prev => {
          const next = { ...prev };
          committedHistory.forEach(r => {
            next[r.messageId] = r;
          });
          return next;
        });
      }

      const txMsg = txCount > 0 ? `，並寫入 ${txCount} 筆消費明細供分析` : '';
      onSuccess(`已從 Gmail 匯入 ${validDrafts.length} 筆帳單（新增 ${created}、更新 ${updated}${txMsg}）`);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || '寫入信用卡帳單時發生錯誤。');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddCustomRule = () => {
    if (!newRuleBank.trim() || !newRuleQuery.trim()) return;
    const next: BankMailRule[] = [
      ...rules,
      {
        id: `custom_${Date.now()}`,
        bankName: newRuleBank.trim(),
        subjectQuery: newRuleQuery.trim(),
        sampleTitle: newRuleQuery.trim(),
        targetCardId: autoMatchCardId(newRuleBank.trim(), cards),
        pdfPassword: newRulePassword.trim(),
        enabled: true,
      },
    ];
    updateLocalRules(next);
    setNewRuleBank('');
    setNewRuleQuery('');
    setNewRulePassword('');
  };

  if (!isOpen) return null;

  const selectedCount = matchedEmails.filter(m => m.selected).length;
  const importedInResultsCount = matchedEmails.filter(m =>
    importedEmailLookup.has(m.email.messageId)
  ).length;
  const unimportedInResultsCount = matchedEmails.length - importedInResultsCount;
  const readyDraftCount = drafts.filter(d => d.include && d.targetCardId).length;
  const configuredPasswordCount = rules.filter(r => Boolean(r.pdfPassword?.trim())).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-600 text-white rounded-2xl flex items-center justify-center shadow-sm">
              <Mail size={20} />
            </div>
            <div>
              <h3 className="text-lg font-black text-slate-800">Gmail 信用卡電子帳單匯入</h3>
              <p className="text-xs text-slate-500">
                可為每家銀行自訂專屬 PDF 解密密碼並儲存於資料庫，同時自動擷取消費明細供分析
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
                  <ShieldCheck size={16} className={gmailConnected ? 'text-emerald-600' : 'text-indigo-600'} />
                )}
                <span className="text-sm font-bold text-slate-800">
                  {gmailConnected
                    ? '已取得 Gmail 唯讀授權'
                    : isSilentChecking
                    ? '正在檢查 Google 授權狀態...'
                    : '步驟 1：連結 Google 帳號以讀取電子帳單'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {gmailConnected
                  ? '授權保留於目前瀏覽器頁面記憶體中，未重整或登出前皆可直接搜尋匯入；僅於需要切換 Google 帳號或授權逾期時再點右側重新連結。'
                  : '僅會依下方標題規則搜尋帳單信件並下載附件於瀏覽器端解密，不會對外傳送您的 PDF 密碼。因瀏覽器安全性限制，重新整理網頁後需快速驗證一次 Google 帳號即可繼續使用。'}
              </p>
            </div>
            <div className="flex-shrink-0">
              {gmailConnected ? (
                <button
                  onClick={() => handleConnectGmail(true)}
                  disabled={isAuthorizing}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-100 transition-colors disabled:opacity-60"
                >
                  {isAuthorizing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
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

          {/* Controls: Fallback Password + Filter + Search */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end bg-white border border-slate-200 rounded-2xl p-4">
            <div className="md:col-span-5">
              <label className="block text-xs font-bold text-slate-600 mb-1.5 flex items-center gap-1.5">
                <Lock size={13} className="text-slate-400" />
                共用備用密碼（各銀行若未單獨填寫時使用）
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
              <label className="block text-xs font-bold text-slate-600 mb-1.5">帳單年份篩選</label>
              <select
                value={yearFilter}
                onChange={e => setYearFilter(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-700 outline-none focus:border-indigo-500"
              >
                <option value="all">全部近期帳單</option>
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
                搜尋帳單信件
              </button>
            </div>
          </div>

          {/* Per-bank Passwords & Subject Rules */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowRuleEditor(v => !v)}
                className="flex items-center gap-2 text-xs font-bold text-slate-700 hover:text-indigo-700 transition-colors"
              >
                <Settings size={15} className="text-slate-500" />
                <span>
                  各家銀行專屬 PDF 密碼與標題規則（已啟用 {rules.filter(r => r.enabled).length} 家 · 已設專屬密碼 {configuredPasswordCount} 家）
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
                {isSavingSettings ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                儲存密碼與設定至資料庫
              </button>
            </div>

            {showRuleEditor && (
              <div className="p-4 bg-white border-t border-slate-200 space-y-3">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-2 w-10 text-center">啟用</th>
                        <th className="py-2 px-2 w-24">銀行</th>
                        <th className="py-2 px-2 w-48">該銀行 PDF 密碼</th>
                        <th className="py-2 px-2">信件標題搜尋關鍵字</th>
                        <th className="py-2 px-2 w-44">寫入對應信用卡</th>
                        <th className="py-2 pl-2 w-10 text-center">刪除</th>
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
                                  placeholder="身分證 / 生日 / 留空用共用"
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
                                value={rule.subjectQuery}
                                onChange={e =>
                                  updateLocalRules(
                                    rules.map(r =>
                                      r.id === rule.id ? { ...r, subjectQuery: e.target.value } : r
                                    )
                                  )
                                }
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700"
                              />
                              {rule.sampleTitle && (
                                <div className="text-[11px] text-slate-400 mt-0.5 truncate max-w-[240px]">
                                  範本：{rule.sampleTitle}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-2">
                              <select
                                value={rule.targetCardId || ''}
                                onChange={e =>
                                  updateLocalRules(
                                    rules.map(r =>
                                      r.id === rule.id ? { ...r, targetCardId: e.target.value } : r
                                    )
                                  )
                                }
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 font-bold text-slate-700"
                              >
                                <option value="">-- 請選擇卡片 --</option>
                                {cards.map(c => (
                                  <option key={c.id} value={c.id}>
                                    {c.bank} {c.name}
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
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-100">
                  <input
                    type="text"
                    value={newRuleBank}
                    onChange={e => setNewRuleBank(e.target.value)}
                    placeholder="新增銀行名稱（如：富邦）"
                    className="sm:w-32 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-bold outline-none focus:border-indigo-500"
                  />
                  <input
                    type="password"
                    value={newRulePassword}
                    onChange={e => setNewRulePassword(e.target.value)}
                    placeholder="該銀行 PDF 密碼"
                    autoComplete="off"
                    className="sm:w-40 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-mono outline-none focus:border-indigo-500"
                  />
                  <input
                    type="text"
                    value={newRuleQuery}
                    onChange={e => setNewRuleQuery(e.target.value)}
                    placeholder="信件主旨關鍵字（如：台北富邦銀行信用卡電子帳單）"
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
                        DEFAULT_BANK_MAIL_RULES.map(r => ({
                          ...r,
                          pdfPassword:
                            rules.find(existing => existing.id === r.id)?.pdfPassword || '',
                          targetCardId: autoMatchCardId(r.bankName, cards),
                        }))
                      )
                    }
                    className="px-3 py-1.5 text-xs font-bold text-slate-500 hover:text-slate-700"
                  >
                    重設預設 6 家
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
                    解密並解析勾選帳單（{selectedCount} 封）
                  </button>
                )}
              </div>

              {matchedEmails.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  找不到符合標題規則的帳單信件，請檢查上方「銀行信件標題規則」或年份篩選條件。
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                  {matchedEmails.map(item => {
                    const currentRule = rules.find(r => r.id === item.rule.id) || item.rule;
                    const matchedCard = cards.find(c => c.id === currentRule.targetCardId);
                    const existing =
                      matchedCard && item.email.inferredMonth
                        ? billLookupMap.get(`${matchedCard.id}::${item.email.inferredMonth}`)
                        : undefined;
                    const importedRecord = importedEmailLookup.get(item.email.messageId);
                    const pdfName = item.email.pdfAttachments[0]?.filename;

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
                              {item.email.inferredMonth && (
                                <span className="text-xs font-mono font-bold text-slate-700 tabular-nums">
                                  {item.email.inferredMonth}
                                </span>
                              )}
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
                              <span className="inline-flex items-center gap-1">
                                <FileText size={12} />
                                {pdfName ? pdfName : '無 PDF 附件（將解析信件內文）'}
                              </span>
                              {matchedCard ? (
                                <span className="text-slate-600 font-medium">
                                  對應卡片：{matchedCard.bank} {matchedCard.name}
                                </span>
                              ) : (
                                <span className="text-amber-600 font-medium">尚未自動對應卡片（解析後可選）</span>
                              )}
                              {currentRule.pdfPassword ? (
                                <span className="text-indigo-600 font-medium">已設銀行專屬密碼</span>
                              ) : null}
                              {importedRecord ? (
                                <span className="text-emerald-700 font-bold tabular-nums">
                                  匯入紀錄：{importedRecord.month || item.email.inferredMonth || '已入帳'}
                                  {importedRecord.txCount > 0 ? ` · ${importedRecord.txCount} 筆明細` : ''}
                                  {importedRecord.amount > 0
                                    ? ` · 帳單 $${importedRecord.amount.toLocaleString()}`
                                    : ''}
                                  {importedRecord.importedAt ? ` (${importedRecord.importedAt.slice(0, 10)})` : ''}
                                </span>
                              ) : (
                                existing &&
                                existing.amount > 0 && (
                                  <span className="text-emerald-600 font-bold tabular-nums">
                                    目前已記錄 ${existing.amount.toLocaleString()}
                                  </span>
                                )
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
                    解析完成預覽（請確認後再寫入帳單與消費明細）
                  </span>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={markImportedAsPaid}
                    onChange={e => {
                      const checked = e.target.checked;
                      setMarkImportedAsPaid(checked);
                      setDrafts(prev => prev.map(d => ({ ...d, isPaid: checked })));
                    }}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                  全部標記為已繳費
                </label>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <th className="p-2.5 text-center w-10">匯入</th>
                      <th className="p-2.5">銀行 / 帳單資訊與消費明細</th>
                      <th className="p-2.5 w-44">對應信用卡</th>
                      <th className="p-2.5 w-32">帳單月份</th>
                      <th className="p-2.5 w-36 text-right">本期應繳總額</th>
                      <th className="p-2.5 w-20 text-center">已繳費</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {drafts.map(draft => {
                      const existing =
                        draft.targetCardId && draft.month
                          ? billLookupMap.get(`${draft.targetCardId}::${draft.month}`)
                          : undefined;

                      return (
                        <React.Fragment key={draft.messageId}>
                          <tr className="hover:bg-slate-50/60">
                            <td className="p-2.5 text-center">
                              <input
                                type="checkbox"
                                checked={draft.include}
                                onChange={e =>
                                  setDrafts(prev =>
                                    prev.map(d =>
                                      d.messageId === draft.messageId
                                        ? { ...d, include: e.target.checked }
                                        : d
                                    )
                                  )
                                }
                                className="w-4 h-4 accent-emerald-600 rounded"
                              />
                            </td>
                            <td className="p-2.5">
                              <div className="font-bold text-slate-800">{draft.bankName}</div>
                              <div className="text-[11px] text-slate-500 truncate max-w-xs" title={draft.emailSubject}>
                                {draft.attachmentName}
                              </div>
                              {(draft.summaryNote || draft.dueDate || draft.minimumPayment > 0) && (
                                <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                                  {draft.dueDate ? `截止 ${draft.dueDate}` : ''}
                                  {draft.minimumPayment > 0
                                    ? `${draft.dueDate ? ' · ' : ''}最低應繳 $${draft.minimumPayment.toLocaleString()}`
                                    : ''}
                                  {draft.summaryNote ? ` · ${draft.summaryNote}` : ''}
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
                                            d.messageId === draft.messageId
                                              ? { ...d, importTransactions: e.target.checked }
                                              : d
                                          )
                                        )
                                      }
                                      className="w-3.5 h-3.5 accent-indigo-600 rounded"
                                    />
                                    同時寫入 {draft.transactions.length} 筆消費明細
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDrafts(prev =>
                                        prev.map(d =>
                                          d.messageId === draft.messageId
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
                                value={draft.targetCardId}
                                onChange={e =>
                                  setDrafts(prev =>
                                    prev.map(d =>
                                      d.messageId === draft.messageId
                                        ? {
                                            ...d,
                                            targetCardId: e.target.value,
                                            include: Boolean(e.target.value),
                                          }
                                        : d
                                    )
                                  )
                                }
                                className={`w-full border rounded-lg px-2 py-1.5 font-bold outline-none ${
                                  draft.targetCardId
                                    ? 'bg-white border-slate-200 text-slate-800'
                                    : 'bg-amber-50 border-amber-300 text-amber-800'
                                }`}
                              >
                                <option value="">-- 請選擇卡片 --</option>
                                {cards.map(c => (
                                  <option key={c.id} value={c.id}>
                                    {c.bank} {c.name}
                                  </option>
                                ))}
                              </select>
                              {existing && existing.amount > 0 && (
                                <div className="text-[10px] text-amber-600 font-bold mt-0.5 tabular-nums">
                                  將覆蓋原金額 ${existing.amount.toLocaleString()}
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
                                      d.messageId === draft.messageId ? { ...d, month: e.target.value } : d
                                    )
                                  )
                                }
                                className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 font-mono font-bold text-slate-800 tabular-nums"
                              />
                            </td>
                            <td className="p-2.5">
                              <input
                                type="number"
                                value={draft.amount}
                                onChange={e =>
                                  setDrafts(prev =>
                                    prev.map(d =>
                                      d.messageId === draft.messageId
                                        ? { ...d, amount: Number(e.target.value) }
                                        : d
                                    )
                                  )
                                }
                                className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-right font-mono font-black text-slate-900 tabular-nums"
                              />
                            </td>
                            <td className="p-2.5 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setDrafts(prev =>
                                    prev.map(d =>
                                      d.messageId === draft.messageId ? { ...d, isPaid: !d.isPaid } : d
                                    )
                                  )
                                }
                                className={`p-1.5 rounded-lg transition-colors ${
                                  draft.isPaid
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-slate-100 text-slate-400 hover:text-slate-600'
                                }`}
                                title={draft.isPaid ? '已繳費' : '未繳費'}
                              >
                                <Check size={14} strokeWidth={3} />
                              </button>
                            </td>
                          </tr>

                          {draft.showTxPreview && draft.transactions.length > 0 && (
                            <tr className="bg-slate-50/70">
                              <td colSpan={6} className="px-4 py-3">
                                <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-xl bg-white">
                                  <table className="w-full text-left border-collapse text-[11px]">
                                    <thead>
                                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                                        <th className="p-2 w-24">消費日期</th>
                                        <th className="p-2">消費商店 / 摘要</th>
                                        <th className="p-2 w-28">類別</th>
                                        <th className="p-2 w-24 text-right">金額</th>
                                        <th className="p-2 w-10 text-center">刪</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {draft.transactions.map((tx, txIdx) => (
                                        <tr key={txIdx}>
                                          <td className="p-1.5 font-mono tabular-nums text-slate-600">
                                            {tx.txDate}
                                          </td>
                                          <td className="p-1.5 font-medium text-slate-800">
                                            {tx.merchant}
                                            {tx.note ? (
                                              <span className="text-slate-400 ml-1">({tx.note})</span>
                                            ) : null}
                                          </td>
                                          <td className="p-1.5">
                                            <select
                                              value={tx.category}
                                              onChange={e =>
                                                setDrafts(prev =>
                                                  prev.map(d =>
                                                    d.messageId === draft.messageId
                                                      ? {
                                                          ...d,
                                                          transactions: d.transactions.map((item, i) =>
                                                            i === txIdx
                                                              ? { ...item, category: e.target.value }
                                                              : item
                                                          ),
                                                        }
                                                      : d
                                                  )
                                                )
                                              }
                                              className="bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5 text-[11px] font-bold text-slate-700"
                                            >
                                              {SPENDING_CATEGORIES.map(cat => (
                                                <option key={cat} value={cat}>
                                                  {cat}
                                                </option>
                                              ))}
                                            </select>
                                          </td>
                                          <td className="p-1.5 text-right font-mono font-bold tabular-nums text-slate-800">
                                            ${tx.amount.toLocaleString()}
                                          </td>
                                          <td className="p-1.5 text-center">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setDrafts(prev =>
                                                  prev.map(d =>
                                                    d.messageId === draft.messageId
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
            {cards.length === 0 && (
              <span className="text-amber-600 font-bold">
                提示：您尚未建立信用卡卡片資料，建議先新增各銀行卡片以對應帳單。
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
                onClick={handleCommitBills}
                disabled={isSaving || readyDraftCount === 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-100 disabled:opacity-50"
              >
                {isSaving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                確認匯入帳單（{readyDraftCount} 筆）
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
