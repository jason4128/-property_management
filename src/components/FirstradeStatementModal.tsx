import React, { useMemo, useState } from 'react';
import {
  X,
  FileUp,
  FileText,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  RefreshCw,
  Pencil,
  Check,
  Trash2,
  ArrowRight
} from 'lucide-react';
import { collection, addDoc, updateDoc, deleteDoc, doc } from 'firebase/firestore';
import { db } from '../firebase';
import { Stock, User } from '../types';
import { genericAiCall, Type } from '../services/aiService';

interface RawStatementHolding {
  symbol: string;
  name: string;
  accountType: string;
  shares: number;
  price: number;
  marketValue: number;
  lastPeriodValue: number;
  estAnnualIncome: number;
  portfolioWeight: number;
}

interface EditableFirstradeRow {
  symbol: string;
  name: string;
  shares: number;
  price: number;
  marketValue: number;
  lastPeriodValue: number;
  estAnnualIncome: number;
  portfolioWeight: number;
  mergedSubPositions: number;
  hasLoanShares: boolean;
  averageCost: number;
  totalCost: number;
}

interface ParsedFirstradeStatement {
  statementDate: string;
  accountNumber: string;
  cashBalance: number;
  totalEquities: number;
  totalPortfolio: number;
  estAnnualIncomeTotal: number;
  ytdDividends: number;
  ytdTaxWithheld: number;
  holdings: EditableFirstradeRow[];
}

interface FirstradeStatementModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  existingStocks: Stock[];
  usdRate: number;
  onSuccess: (msg: string) => void;
}

const normalizeSymbol = (s?: string) => (s || '').trim().toUpperCase();

const formatUsd = (val: number) =>
  val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const FirstradeStatementModal: React.FC<FirstradeStatementModalProps> = ({
  isOpen,
  onClose,
  user,
  existingStocks,
  usdRate,
  onSuccess
}) => {
  const [fileData, setFileData] = useState<{ url: string; type: string; name: string; size: number } | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedFirstradeStatement | null>(null);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [syncRemoveMissing, setSyncRemoveMissing] = useState(true);

  const existingFirstradeStocks = useMemo(
    () => existingStocks.filter(s => s.source === 'Firstrade'),
    [existingStocks]
  );

  const matchResults = useMemo(() => {
    if (!parsed) return null;

    const usedExistingIds = new Set<string>();
    const rowsWithMatch = parsed.holdings.map((row) => {
      const targetSym = normalizeSymbol(row.symbol);
      const matched = existingFirstradeStocks.find(
        s => !usedExistingIds.has(s.id) && normalizeSymbol(s.symbol) === targetSym
      );
      if (matched) {
        usedExistingIds.add(matched.id);
      }

      const prevValue = matched
        ? (matched.totalValue != null ? matched.totalValue : matched.shares * matched.currentPrice)
        : 0;
      const valueDelta = matched ? row.marketValue - prevValue : row.marketValue;

      return {
        row,
        matched: matched || null,
        status: matched ? ('update' as const) : ('add' as const),
        valueDelta
      };
    });

    const missingExisting = existingFirstradeStocks.filter(s => !usedExistingIds.has(s.id));
    const parsedTotalEquities = parsed.holdings.reduce((sum, r) => sum + (Number(r.marketValue) || 0), 0);
    const existingTotalEquities = existingFirstradeStocks.reduce(
      (sum, s) => sum + (s.totalValue != null ? s.totalValue : s.shares * s.currentPrice),
      0
    );

    const hasSummaryEquities = (parsed.totalEquities || 0) > 0;
    const equitiesDiff = hasSummaryEquities ? parsedTotalEquities - parsed.totalEquities : 0;
    const isReconciled = !hasSummaryEquities || Math.abs(equitiesDiff) <= 1.0;

    return {
      rowsWithMatch,
      missingExisting,
      parsedTotalEquities,
      existingTotalEquities,
      totalDeltaUsd: parsedTotalEquities - existingTotalEquities,
      hasSummaryEquities,
      equitiesDiff,
      isReconciled
    };
  }, [parsed, existingFirstradeStocks]);

  if (!isOpen) return null;

  const resetState = () => {
    setFileData(null);
    setParsed(null);
    setErrorMsg(null);
    setEditingIdx(null);
    setIsParsing(false);
    setIsSyncing(false);
  };

  const handleClose = () => {
    if (isParsing || isSyncing) return;
    resetState();
    onClose();
  };

  const readFile = (file: File) => {
    setErrorMsg(null);
    setParsed(null);
    const reader = new FileReader();
    reader.onloadend = () => {
      setFileData({
        url: reader.result as string,
        type: file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png'),
        name: file.name,
        size: file.size
      });
    };
    reader.readAsDataURL(file);
  };

  const handleParseStatement = async () => {
    if (!fileData) return;
    setIsParsing(true);
    setErrorMsg(null);
    setEditingIdx(null);

    try {
      const base64Data = fileData.url.split(',')[1];
      const prompt = `請精準解析這份「Firstrade (第一證券) 月對帳單 / Account Statement」PDF 或截圖，並嚴格輸出 JSON。

格式與萃取規則（極重要）：
1. 頁首期間（如 "October 1, 2026 - October 31, 2026"）請取結束日轉成 YYYY/MM/DD 格式填入 statementDate（例如 "2026/10/31"）。
2. accountNumber 填入 ACCOUNT NUMBER（如 "914-53941-11 RR WWW"）。
3. 從第一頁 ACCOUNT SUMMARY 與 PORTFOLIO SUMMARY 底部彙總讀取（皆為美元 USD 數字）：
   - cashBalance: Total Cash (Net Portfolio Balance) / Cash account CLOSING BALANCE
   - totalEquities: Total Equities / Securities CLOSING BALANCE
   - totalPortfolio: TOTAL PRICED PORTFOLIO / Total Equity Holdings
   - estAnnualIncomeTotal: Total Equities 那一列的 EST. ANNUAL INCOME
   - ytdDividends: INCOME AND EXPENSE SUMMARY 的 Taxable dividends (YEAR TO DATE)
   - ytdTaxWithheld: INCOME AND EXPENSE SUMMARY 的 Non-resident tax paid (YEAR TO DATE，保留負號或數字)
4. 跨頁讀取所有 "PORTFOLIO SUMMARY" 與 "PORTFOLIO SUMMARY (CONTINUED)" 的 "EQUITIES / OPTIONS" 明細（通常在第 3、4、5 頁）：
   - 每個持股列請萃取：symbol (SYMBOL/CUSIP)、name (主要公司/ETF名稱)、accountType (ACCOUNT TYPE 欄位，通常是 "C" 或 "O")、shares (QUANTITY)、price (PRICE)、marketValue (MARKET VALUE)、lastPeriodValue (LAST PERIOD'S MARKET VALUE，若為 N/A 填 0)、estAnnualIncome (EST. ANNUAL INCOME，若空白填 0)、portfolioWeight (% OF TOTAL PORTFOLIO，去掉 % 符號，例如 23.222)。
   - 注意：同一支股票可能同時有 accountType "C"（零股/現金）與 "O"（出借整股），例如 IBB、NUMG、XLP，請將每一列都完整提取出來，不要遺漏任何一頁的明細。
5. 請完全忽略後面頁數的 "ACCOUNT ACTIVITY"（DIVIDENDS / REINVEST / JOURNAL 明細）以及 "IMPORTANT INFORMATION / ANNOUNCEMENTS" 法規條文。`;

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          statementDate: { type: Type.STRING },
          accountNumber: { type: Type.STRING },
          cashBalance: { type: Type.NUMBER },
          totalEquities: { type: Type.NUMBER },
          totalPortfolio: { type: Type.NUMBER },
          estAnnualIncomeTotal: { type: Type.NUMBER },
          ytdDividends: { type: Type.NUMBER },
          ytdTaxWithheld: { type: Type.NUMBER },
          holdings: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                symbol: { type: Type.STRING },
                name: { type: Type.STRING },
                accountType: { type: Type.STRING },
                shares: { type: Type.NUMBER },
                price: { type: Type.NUMBER },
                marketValue: { type: Type.NUMBER },
                lastPeriodValue: { type: Type.NUMBER },
                estAnnualIncome: { type: Type.NUMBER },
                portfolioWeight: { type: Type.NUMBER }
              },
              required: ['symbol', 'name', 'shares', 'price', 'marketValue']
            }
          }
        },
        required: ['statementDate', 'holdings']
      };

      const res = await genericAiCall({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: fileData.type,
                data: base64Data
              }
            }
          ]
        },
        responseSchema,
        responseMimeType: 'application/json'
      });

      const rawHoldings: RawStatementHolding[] = Array.isArray(res?.holdings)
        ? res.holdings
            .map((h: any) => ({
              symbol: normalizeSymbol(h.symbol),
              name: String(h.name || '').trim(),
              accountType: String(h.accountType || 'C').trim().toUpperCase(),
              shares: Number(h.shares) || 0,
              price: Number(h.price) || 0,
              marketValue: Number(h.marketValue) || 0,
              lastPeriodValue: Number(h.lastPeriodValue) || 0,
              estAnnualIncome: Number(h.estAnnualIncome) || 0,
              portfolioWeight: Number(h.portfolioWeight) || 0
            }))
            .filter((h: RawStatementHolding) => h.symbol.length > 0 && h.shares > 0)
        : [];

      if (rawHoldings.length === 0) {
        setErrorMsg('未能解析出任何 Firstrade 持股明細，請確認上傳的是 Firstrade 對帳單 PDF 或完整 Portfolio Summary 截圖。');
        return;
      }

      // Merge split C (Cash) and O (FPSL Loaned) positions for the same symbol
      const mergedMap = new Map<string, EditableFirstradeRow>();
      for (const h of rawHoldings) {
        const existingMatched = existingFirstradeStocks.find(s => normalizeSymbol(s.symbol) === h.symbol);
        const existingRow = mergedMap.get(h.symbol);

        if (!existingRow) {
          const preservedAvgCost = existingMatched?.averageCost ?? 0;
          const preservedTotalCost =
            existingMatched?.totalCost != null
              ? Number(existingMatched.totalCost)
              : preservedAvgCost > 0
                ? Number((preservedAvgCost * h.shares).toFixed(2))
                : 0;

          mergedMap.set(h.symbol, {
            symbol: h.symbol,
            name: h.name || existingMatched?.name || h.symbol,
            shares: Number(h.shares.toFixed(6)),
            price: h.price,
            marketValue: Number(h.marketValue.toFixed(2)),
            lastPeriodValue: Number(h.lastPeriodValue.toFixed(2)),
            estAnnualIncome: Number(h.estAnnualIncome.toFixed(2)),
            portfolioWeight: Number(h.portfolioWeight.toFixed(3)),
            mergedSubPositions: 1,
            hasLoanShares: h.accountType === 'O',
            averageCost: preservedAvgCost,
            totalCost: preservedTotalCost
          });
        } else {
          existingRow.shares = Number((existingRow.shares + h.shares).toFixed(6));
          existingRow.marketValue = Number((existingRow.marketValue + h.marketValue).toFixed(2));
          existingRow.lastPeriodValue = Number((existingRow.lastPeriodValue + h.lastPeriodValue).toFixed(2));
          existingRow.estAnnualIncome = Number((existingRow.estAnnualIncome + h.estAnnualIncome).toFixed(2));
          existingRow.portfolioWeight = Number((existingRow.portfolioWeight + h.portfolioWeight).toFixed(3));
          if (h.price > 0) existingRow.price = h.price;
          existingRow.mergedSubPositions += 1;
          if (h.accountType === 'O') existingRow.hasLoanShares = true;
          if (existingMatched && existingMatched.totalCost == null && existingMatched.averageCost > 0) {
            existingRow.totalCost = Number((existingMatched.averageCost * existingRow.shares).toFixed(2));
          }
        }
      }

      setParsed({
        statementDate: String(res?.statementDate || '').trim(),
        accountNumber: String(res?.accountNumber || '').trim(),
        cashBalance: Number(res?.cashBalance) || 0,
        totalEquities: Number(res?.totalEquities) || 0,
        totalPortfolio: Number(res?.totalPortfolio) || 0,
        estAnnualIncomeTotal: Number(res?.estAnnualIncomeTotal) || 0,
        ytdDividends: Number(res?.ytdDividends) || 0,
        ytdTaxWithheld: Number(res?.ytdTaxWithheld) || 0,
        holdings: Array.from(mergedMap.values())
      });
    } catch (err: any) {
      const msg = err?.message || '未知錯誤';
      if (msg.includes('The document has no pages')) {
        setErrorMsg('PDF 或圖片內容空白無法讀取，請確認檔案未損毀。');
      } else {
        setErrorMsg(`對帳單解析失敗：${msg}`);
      }
    } finally {
      setIsParsing(false);
    }
  };

  const handleRowChange = (idx: number, field: keyof EditableFirstradeRow, rawVal: string) => {
    if (!parsed) return;
    const nextHoldings = [...parsed.holdings];
    const target = { ...nextHoldings[idx] };
    if (field === 'symbol' || field === 'name') {
      (target as any)[field] = field === 'symbol' ? rawVal.toUpperCase() : rawVal;
    } else {
      const num = parseFloat(rawVal);
      const safeNum = Number.isFinite(num) ? num : 0;
      (target as any)[field] = safeNum;
      if (field === 'averageCost' && target.shares > 0) {
        target.totalCost = Number((safeNum * target.shares).toFixed(2));
      } else if (field === 'totalCost' && target.shares > 0) {
        target.averageCost = Number((safeNum / target.shares).toFixed(4));
      }
    }
    nextHoldings[idx] = target;
    setParsed({ ...parsed, holdings: nextHoldings });
  };

  const handleRemoveRow = (idx: number) => {
    if (!parsed) return;
    setParsed({ ...parsed, holdings: parsed.holdings.filter((_, i) => i !== idx) });
    if (editingIdx === idx) setEditingIdx(null);
  };

  const handleConfirmSync = async () => {
    if (!parsed || !matchResults) return;
    setIsSyncing(true);
    setErrorMsg(null);

    try {
      let updatedCount = 0;
      let addedCount = 0;
      let removedCount = 0;
      const nowIso = new Date().toISOString();

      const ops: Promise<any>[] = [];

      for (const { row, matched } of matchResults.rowsWithMatch) {
        const displayName = matched?.name ? matched.name : row.name;
        const payload: Record<string, any> = {
          uid: user.uid,
          source: 'Firstrade',
          symbol: row.symbol,
          name: displayName,
          shares: Number(row.shares) || 0,
          averageCost: Number(row.averageCost) || 0,
          currentPrice: Number(row.price) || 0,
          totalCost: Number(row.totalCost) || 0,
          totalValue: Number(row.marketValue) || 0,
          lastPriceUpdate: nowIso
        };

        if (parsed.statementDate) payload.statementDate = parsed.statementDate;
        if (Number.isFinite(row.lastPeriodValue)) payload.lastPeriodValue = Number(row.lastPeriodValue);
        if (Number.isFinite(row.estAnnualIncome)) {
          payload.estAnnualIncome = Number(row.estAnnualIncome);
          if (row.estAnnualIncome > 0 && row.shares > 0) {
            payload.expectedDividendPerShare = Number((row.estAnnualIncome / row.shares).toFixed(4));
          } else if (matched?.expectedDividendPerShare != null) {
            payload.expectedDividendPerShare = matched.expectedDividendPerShare;
          }
        }
        if (Number.isFinite(row.portfolioWeight)) payload.portfolioWeight = Number(row.portfolioWeight);
        if (matched?.dividendFrequency) payload.dividendFrequency = matched.dividendFrequency;
        if (matched?.dividendRatio54C != null) payload.dividendRatio54C = matched.dividendRatio54C;

        if (matched) {
          updatedCount++;
          ops.push(updateDoc(doc(db, 'stocks', matched.id), payload));
        } else {
          addedCount++;
          ops.push(addDoc(collection(db, 'stocks'), payload));
        }
      }

      if (syncRemoveMissing && matchResults.missingExisting.length > 0) {
        for (const missing of matchResults.missingExisting) {
          removedCount++;
          ops.push(deleteDoc(doc(db, 'stocks', missing.id)));
        }
      }

      await Promise.all(ops);

      const parts = [];
      if (updatedCount > 0) parts.push(`更新 ${updatedCount} 檔`);
      if (addedCount > 0) parts.push(`新增 ${addedCount} 檔`);
      if (removedCount > 0) parts.push(`移除 ${removedCount} 檔`);
      const dateNote = parsed.statementDate ? `（截止日 ${parsed.statementDate}）` : '';

      resetState();
      onSuccess(`已同步 Firstrade 對帳單：${parts.join('、')}${dateNote}`);
      onClose();
    } catch (err: any) {
      setErrorMsg(`寫入資料庫失敗：${err?.message || '請稍後再試'}`);
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <FileText size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                匯入 Firstrade 美股對帳單
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                支援跨頁 PDF 解析 · 自動合併 C/O 部位並保留既有買入成本
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            disabled={isParsing || isSyncing}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-40"
            aria-label="關閉"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div
          className="p-5 overflow-y-auto flex-1 space-y-5"
          onPaste={(e) => {
            if (parsed) return;
            const item = e.clipboardData.items[0];
            if (item && (item.type.startsWith('image') || item.type === 'application/pdf')) {
              const file = item.getAsFile();
              if (file) readFile(file);
            }
          }}
        >
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 flex items-start gap-2.5 text-sm text-rose-700 dark:text-rose-300">
              <AlertTriangle size={18} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!fileData && (
            <div className="border-2 border-dashed border-slate-200 dark:border-slate-700 hover:border-sky-400 dark:hover:border-sky-500 transition-colors rounded-2xl p-8 sm:p-12 text-center bg-slate-50/50 dark:bg-slate-800/30">
              <input
                type="file"
                accept="application/pdf,image/*"
                id="firstrade-statement-upload"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) readFile(file);
                  e.target.value = '';
                }}
              />
              <label htmlFor="firstrade-statement-upload" className="cursor-pointer flex flex-col items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-sky-100 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                  <FileUp size={30} />
                </div>
                <div className="space-y-1">
                  <p className="text-base font-bold text-slate-800 dark:text-slate-100">
                    點擊選擇 Firstrade 月對帳單 PDF
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    支援多頁 Account Statement PDF 或 Portfolio Summary 截圖
                  </p>
                </div>
              </label>
            </div>
          )}

          {fileData && !parsed && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-500 flex items-center justify-center shrink-0">
                    <FileText size={22} />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-slate-800 dark:text-slate-100 truncate">
                      {fileData.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {fileData.type === 'application/pdf' ? 'PDF 文件' : '圖片檔案'} · {(fileData.size / 1024).toFixed(0)} KB
                    </p>
                  </div>
                </div>
                <button
                  onClick={resetState}
                  disabled={isParsing}
                  className="min-h-[44px] px-3 text-xs font-semibold text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 transition-colors disabled:opacity-40"
                >
                  更換檔案
                </button>
              </div>

              {fileData.type !== 'application/pdf' && (
                <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex justify-center">
                  <img src={fileData.url} alt="Firstrade 對帳單預覽" className="max-h-64 w-auto object-contain" />
                </div>
              )}

              <button
                onClick={handleParseStatement}
                disabled={isParsing}
                className="w-full min-h-[48px] bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-xl transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {isParsing ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    正在跨頁解析美股持股並驗算總市值...
                  </>
                ) : (
                  <>
                    <Sparkles size={18} />
                    開始解析對帳單
                  </>
                )}
              </button>
            </div>
          )}

          {parsed && matchResults && (
            <div className="space-y-4">
              {/* Top Meta */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="text-sm text-slate-600 dark:text-slate-300">
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    共解析 {parsed.holdings.length} 檔美股持股
                  </span>
                  {parsed.statementDate && (
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {' '}· 截止日 {parsed.statementDate}
                    </span>
                  )}
                  {parsed.accountNumber && (
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {' '}· 帳號 {parsed.accountNumber}
                    </span>
                  )}
                </div>
                <button
                  onClick={resetState}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 flex items-center gap-1.5"
                >
                  <RefreshCw size={13} /> 重新上傳
                </button>
              </div>

              {/* Reconciliation Banner */}
              <div
                className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm ${
                  matchResults.isReconciled
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-300'
                    : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300'
                }`}
              >
                <div className="flex items-start sm:items-center gap-2">
                  {matchResults.isReconciled ? (
                    <CheckCircle2 size={18} className="shrink-0 mt-0.5 sm:mt-0" />
                  ) : (
                    <AlertTriangle size={18} className="shrink-0 mt-0.5 sm:mt-0" />
                  )}
                  <div>
                    <span className="font-bold">
                      {matchResults.isReconciled ? '對帳驗算吻合' : '加總與對帳單合計略有差異'}
                    </span>
                    <span className="text-xs ml-2 opacity-90 tabular-nums">
                      股票加總 ${formatUsd(matchResults.parsedTotalEquities)} USD
                      {parsed.cashBalance > 0 && ` · 現金餘額 $${formatUsd(parsed.cashBalance)}`}
                      {matchResults.hasSummaryEquities &&
                        !matchResults.isReconciled &&
                        `（與 Total Equities 差 ${matchResults.equitiesDiff >= 0 ? '+' : ''}${formatUsd(matchResults.equitiesDiff)} USD）`}
                    </span>
                  </div>
                </div>
                {(parsed.estAnnualIncomeTotal > 0 || parsed.ytdDividends > 0) && (
                  <span className="text-xs font-semibold tabular-nums shrink-0">
                    {parsed.estAnnualIncomeTotal > 0 ? `預估年股息 $${parsed.estAnnualIncomeTotal.toLocaleString()}` : ''}
                    {parsed.estAnnualIncomeTotal > 0 && parsed.ytdDividends > 0 ? ' · ' : ''}
                    {parsed.ytdDividends > 0 ? `YTD 股息 $${formatUsd(parsed.ytdDividends)}` : ''}
                  </span>
                )}
              </div>

              {/* Portfolio Value Before vs After */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-3.5 tabular-nums">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">系統現有 Firstrade 市值</div>
                  <div className="text-lg font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                    ${formatUsd(matchResults.existingTotalEquities)} USD
                  </div>
                  <div className="text-[11px] text-slate-400">
                    約 ${Math.round(matchResults.existingTotalEquities * usdRate).toLocaleString()} TWD
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">本次對帳單股票總市值</div>
                  <div className="text-lg font-bold text-sky-600 dark:text-sky-400 mt-0.5">
                    ${formatUsd(matchResults.parsedTotalEquities)} USD
                  </div>
                  <div className="text-[11px] text-slate-400">
                    約 ${Math.round(matchResults.parsedTotalEquities * usdRate).toLocaleString()} TWD
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">市值淨變動</div>
                  <div
                    className={`text-lg font-bold mt-0.5 ${
                      matchResults.totalDeltaUsd >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {matchResults.totalDeltaUsd >= 0 ? '+' : ''}
                    {formatUsd(matchResults.totalDeltaUsd)} USD
                  </div>
                  <div className="text-[11px] text-slate-400">
                    已自動保留既有買入成本
                  </div>
                </div>
              </div>

              {/* Parsed Rows */}
              <div className="space-y-2.5 max-h-[38vh] overflow-y-auto pr-1">
                {matchResults.rowsWithMatch.map(({ row, matched, status, valueDelta }, idx) => {
                  const isEditing = editingIdx === idx;
                  const hasCost = row.totalCost > 0;
                  const profitUsd = hasCost ? row.marketValue - row.totalCost : 0;

                  return (
                    <div
                      key={`${row.symbol}-${idx}`}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/40 space-y-2.5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-xs font-bold ${
                                status === 'add'
                                  ? 'text-sky-600 dark:text-sky-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {status === 'add' ? '新增' : '更新'}
                            </span>
                            <span className="text-sm font-mono font-bold text-slate-900 dark:text-slate-100">
                              {row.symbol}
                            </span>
                            <span className="text-sm font-medium text-slate-600 dark:text-slate-300 truncate">
                              {matched?.name || row.name}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                            現價 ${row.price.toFixed(2)}
                            {row.portfolioWeight > 0 && ` · 權重 ${row.portfolioWeight}%`}
                            {row.estAnnualIncome > 0 && ` · 預估年息 $${row.estAnnualIncome}`}
                            {row.hasLoanShares && ` · 已自動合併現金與出借部位 (C+O)`}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-start">
                          <button
                            onClick={() => setEditingIdx(isEditing ? null : idx)}
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors"
                            title={isEditing ? '完成微調' : '微調股數 / 成本'}
                          >
                            {isEditing ? <Check size={16} /> : <Pencil size={15} />}
                          </button>
                          <button
                            onClick={() => handleRemoveRow(idx)}
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors"
                            title="排除此筆"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>

                      {!isEditing ? (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-700/60 text-xs tabular-nums">
                          <div>
                            <span className="text-slate-400 dark:text-slate-500 block">持有股數</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {row.shares.toLocaleString(undefined, { maximumFractionDigits: 5 })}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 dark:text-slate-500 block">
                              成本基準 {matched ? '(沿用既有)' : '(對帳單未含)'}
                            </span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {hasCost ? `$${formatUsd(row.totalCost)}` : '未設定（可點編輯補填）'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 dark:text-slate-500 block">目前市值 (USD)</span>
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              ${formatUsd(row.marketValue)}
                            </span>
                            {matched && Math.abs(valueDelta) >= 0.01 && (
                              <span
                                className={`ml-1.5 text-[11px] font-semibold ${
                                  valueDelta >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                                }`}
                              >
                                ({valueDelta >= 0 ? '+' : ''}
                                {formatUsd(valueDelta)})
                              </span>
                            )}
                          </div>
                          <div>
                            <span className="text-slate-400 dark:text-slate-500 block">上期比較 / 損益</span>
                            {hasCost ? (
                              <span className={`font-bold ${profitUsd >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                                {profitUsd >= 0 ? '+' : ''}${formatUsd(profitUsd)} USD
                              </span>
                            ) : row.lastPeriodValue > 0 ? (
                              <span className="text-slate-600 dark:text-slate-300 font-medium">
                                上期 ${formatUsd(row.lastPeriodValue)}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-700/60 text-xs">
                          <label className="space-y-1">
                            <span className="text-slate-500 dark:text-slate-400 block">持有股數</span>
                            <input
                              type="number"
                              step="0.00001"
                              value={row.shares}
                              onChange={e => handleRowChange(idx, 'shares', e.target.value)}
                              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 tabular-nums"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-slate-500 dark:text-slate-400 block">每股現價 (USD)</span>
                            <input
                              type="number"
                              step="0.01"
                              value={row.price}
                              onChange={e => handleRowChange(idx, 'price', e.target.value)}
                              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 tabular-nums"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-slate-500 dark:text-slate-400 block">總市值 (USD)</span>
                            <input
                              type="number"
                              step="0.01"
                              value={row.marketValue}
                              onChange={e => handleRowChange(idx, 'marketValue', e.target.value)}
                              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 tabular-nums"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-slate-500 dark:text-slate-400 block">總買入成本 (USD)</span>
                            <input
                              type="number"
                              step="0.01"
                              value={row.totalCost}
                              onChange={e => handleRowChange(idx, 'totalCost', e.target.value)}
                              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 tabular-nums"
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Missing Existing Stocks Sync Option */}
              {matchResults.missingExisting.length > 0 && (
                <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 space-y-2 text-xs">
                  <label className="flex items-start gap-2.5 cursor-pointer text-amber-900 dark:text-amber-200 font-semibold">
                    <input
                      type="checkbox"
                      checked={syncRemoveMissing}
                      onChange={e => setSyncRemoveMissing(e.target.checked)}
                      className="mt-0.5 rounded"
                    />
                    <span>
                      完全同步對帳單（將 {matchResults.missingExisting.length} 檔未出現在本期對帳單的舊 Firstrade 持股移除）
                    </span>
                  </label>
                  <div className="pl-6 text-amber-700 dark:text-amber-300/90 leading-relaxed">
                    包含：{matchResults.missingExisting.map(m => `${m.symbol} (${m.name})`).join('、')}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        {parsed && matchResults && (
          <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              將同步 {matchResults.rowsWithMatch.length} 檔 Firstrade 持股
              {syncRemoveMissing && matchResults.missingExisting.length > 0
                ? ` · 並移除 ${matchResults.missingExisting.length} 檔已清倉股票`
                : ''}
            </div>
            <div className="flex items-center gap-2.5">
              <button
                onClick={handleClose}
                disabled={isSyncing}
                className="flex-1 sm:flex-none min-h-[44px] px-5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-40"
              >
                取消
              </button>
              <button
                onClick={handleConfirmSync}
                disabled={isSyncing || parsed.holdings.length === 0}
                className="flex-1 sm:flex-none min-h-[44px] px-6 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isSyncing ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    同步更新中...
                  </>
                ) : (
                  <>
                    確認同步至美股庫存
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
