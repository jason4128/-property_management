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
import { Fund, User } from '../types';
import { genericAiCall, Type } from '../services/aiService';

interface ParsedStatementFund {
  code: string;
  name: string;
  units: number;
  nav: number;
  navDate: string;
  currency: string;
  originalValue: number;
  originalCost: number;
  exchangeRate: number;
  valueTwd: number;
  costTwd: number;
  roiWithDividend: number;
  accumulatedDividend: number;
}

interface ParsedStatementResult {
  statementDate: string;
  beneficiary: string;
  summaryTotalValueTwd: number;
  summaryTotalCostTwd: number;
  summaryRoiPercent: number;
  funds: ParsedStatementFund[];
}

interface FundStatementModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  existingFunds: Fund[];
  onSuccess: (msg: string) => void;
}

const normalizeName = (s?: string) => (s || '').replace(/\s+/g, '').trim().toLowerCase();
const normalizeCode = (s?: string) => (s || '').trim().toUpperCase();

export const FundStatementModal: React.FC<FundStatementModalProps> = ({
  isOpen,
  onClose,
  user,
  existingFunds,
  onSuccess
}) => {
  const [fileData, setFileData] = useState<{ url: string; type: string; name: string; size: number } | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedStatementResult | null>(null);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [syncRemoveMissing, setSyncRemoveMissing] = useState(true);

  const candidateExistingFunds = useMemo(
    () => existingFunds.filter(f => !f.source || f.source === 'FundRich'),
    [existingFunds]
  );

  const matchResults = useMemo(() => {
    if (!parsed) return null;

    const usedExistingIds = new Set<string>();
    const rowsWithMatch = parsed.funds.map((row) => {
      const targetCode = normalizeCode(row.code);
      const targetName = normalizeName(row.name);

      let matched = candidateExistingFunds.find(
        f => !usedExistingIds.has(f.id) && targetCode && normalizeCode(f.code) === targetCode
      );
      if (!matched) {
        matched = candidateExistingFunds.find(
          f => !usedExistingIds.has(f.id) && targetName && normalizeName(f.name) === targetName
        );
      }
      if (matched) {
        usedExistingIds.add(matched.id);
      }

      const prevValue = matched?.currentValue ?? 0;
      const valueDelta = matched ? row.valueTwd - prevValue : row.valueTwd;

      return {
        row,
        matched: matched || null,
        status: matched ? ('update' as const) : ('add' as const),
        valueDelta
      };
    });

    const missingExisting = candidateExistingFunds.filter(f => !usedExistingIds.has(f.id));
    const parsedTotalValue = parsed.funds.reduce((sum, r) => sum + (Number(r.valueTwd) || 0), 0);
    const parsedTotalCost = parsed.funds.reduce((sum, r) => sum + (Number(r.costTwd) || 0), 0);
    const existingTotalValue = candidateExistingFunds.reduce((sum, f) => sum + (Number(f.currentValue) || 0), 0);

    const hasSummaryValue = (parsed.summaryTotalValueTwd || 0) > 0;
    const hasSummaryCost = (parsed.summaryTotalCostTwd || 0) > 0;
    const valueDiff = hasSummaryValue ? parsedTotalValue - parsed.summaryTotalValueTwd : 0;
    const costDiff = hasSummaryCost ? parsedTotalCost - parsed.summaryTotalCostTwd : 0;
    const isReconciled =
      (!hasSummaryValue || Math.abs(valueDiff) <= 10) &&
      (!hasSummaryCost || Math.abs(costDiff) <= 10);

    return {
      rowsWithMatch,
      missingExisting,
      parsedTotalValue,
      parsedTotalCost,
      existingTotalValue,
      totalDelta: parsedTotalValue - existingTotalValue,
      hasSummaryValue,
      hasSummaryCost,
      valueDiff,
      costDiff,
      isReconciled
    };
  }, [parsed, candidateExistingFunds]);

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
      const prompt = `請精準解析這份「鉅亨買基金 境內外基金交易對帳單」PDF 或截圖，並嚴格輸出 JSON。

格式結構說明（極重要）：
1. 頁首有「受益人姓名」與截止日期（如「※自選基金（截止日：2026/10/30）」），請將日期填入 statementDate（格式 YYYY/MM/DD）。
2. 每檔基金在明細表格中都佔據「上下兩列（2 rows）」：
   - 上列欄位依序為：基金代碼（如 A09003）、持有單位數、淨值、計價幣別（如 台幣 / 美元 / 歐元）、原幣約當市值、原幣總投資成本、參考匯率、含息報酬率（去掉 % 轉成數字，如 400.02 或 -1.66）。
   - 下列欄位依序為：基金名稱、淨值日期（YYYY/MM/DD）、交易幣別、台幣「約當市值」、台幣「總投資成本」、匯率日期、累計配息金額（若空白或 "-" 請填 0）。
3. 請特別注意：valueTwd 與 costTwd 必須讀取「下列（台幣欄）」的整數台幣金額，切勿拿上列的原幣金額填入台幣欄位。
4. 表格最下方有「合計(台幣)」彙總列（第二頁上方也有「約當台幣總市值」），請分別提取填入 summaryTotalValueTwd、summaryTotalCostTwd、summaryRoiPercent。
5. 請完全忽略第二頁的【備註說明】法規聲明文字。
6. 若某檔基金沒有「基金代碼」，code 請填空字串或自行保留可識別代碼。`;

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          statementDate: { type: Type.STRING },
          beneficiary: { type: Type.STRING },
          summaryTotalValueTwd: { type: Type.NUMBER },
          summaryTotalCostTwd: { type: Type.NUMBER },
          summaryRoiPercent: { type: Type.NUMBER },
          funds: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                code: { type: Type.STRING },
                name: { type: Type.STRING },
                units: { type: Type.NUMBER },
                nav: { type: Type.NUMBER },
                navDate: { type: Type.STRING },
                currency: { type: Type.STRING },
                originalValue: { type: Type.NUMBER },
                originalCost: { type: Type.NUMBER },
                exchangeRate: { type: Type.NUMBER },
                valueTwd: { type: Type.NUMBER },
                costTwd: { type: Type.NUMBER },
                roiWithDividend: { type: Type.NUMBER },
                accumulatedDividend: { type: Type.NUMBER }
              },
              required: ['code', 'name', 'units', 'valueTwd', 'costTwd']
            }
          }
        },
        required: ['statementDate', 'funds']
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

      const normalizedFunds: ParsedStatementFund[] = Array.isArray(res?.funds)
        ? res.funds.map((f: any) => ({
            code: String(f.code || '').trim(),
            name: String(f.name || '').trim(),
            units: Number(f.units) || 0,
            nav: Number(f.nav) || 0,
            navDate: String(f.navDate || '').trim(),
            currency: String(f.currency || '台幣').trim(),
            originalValue: Number(f.originalValue) || 0,
            originalCost: Number(f.originalCost) || 0,
            exchangeRate: Number(f.exchangeRate) || 1,
            valueTwd: Math.round(Number(f.valueTwd) || 0),
            costTwd: Math.round(Number(f.costTwd) || 0),
            roiWithDividend: Number(f.roiWithDividend) || 0,
            accumulatedDividend: Number(f.accumulatedDividend) || 0
          }))
        : [];

      if (normalizedFunds.length === 0) {
        setErrorMsg('未能從檔案中解析出任何基金明細，請確認上傳的是「鉅亨買基金對帳單」PDF 或清晰截圖。');
        return;
      }

      setParsed({
        statementDate: String(res?.statementDate || '').trim(),
        beneficiary: String(res?.beneficiary || '').trim(),
        summaryTotalValueTwd: Math.round(Number(res?.summaryTotalValueTwd) || 0),
        summaryTotalCostTwd: Math.round(Number(res?.summaryTotalCostTwd) || 0),
        summaryRoiPercent: Number(res?.summaryRoiPercent) || 0,
        funds: normalizedFunds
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

  const handleRowChange = (idx: number, field: keyof ParsedStatementFund, rawVal: string) => {
    if (!parsed) return;
    const nextFunds = [...parsed.funds];
    const target = { ...nextFunds[idx] };
    if (field === 'code' || field === 'name' || field === 'navDate' || field === 'currency') {
      (target as any)[field] = rawVal;
    } else {
      const num = parseFloat(rawVal);
      (target as any)[field] = Number.isFinite(num) ? num : 0;
    }
    nextFunds[idx] = target;
    setParsed({ ...parsed, funds: nextFunds });
  };

  const handleRemoveParsedRow = (idx: number) => {
    if (!parsed) return;
    const nextFunds = parsed.funds.filter((_, i) => i !== idx);
    setParsed({ ...parsed, funds: nextFunds });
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

      const ops: Promise<any>[] = [];

      for (const item of matchResults.rowsWithMatch) {
        const { row, matched } = item;
        const payload: Record<string, any> = {
          uid: user.uid,
          source: 'FundRich',
          name: row.name,
          units: Number(row.units) || 0,
          cost: Math.round(Number(row.costTwd) || 0),
          currentValue: Math.round(Number(row.valueTwd) || 0)
        };
        if (row.code) payload.code = row.code;
        if (row.currency) payload.currency = row.currency;
        if (Number.isFinite(row.nav) && row.nav > 0) payload.nav = Number(row.nav);
        if (row.navDate) payload.navDate = row.navDate;
        if (Number.isFinite(row.exchangeRate) && row.exchangeRate > 0) payload.exchangeRate = Number(row.exchangeRate);
        if (Number.isFinite(row.originalValue)) payload.originalValue = Number(row.originalValue);
        if (Number.isFinite(row.originalCost)) payload.originalCost = Number(row.originalCost);
        if (Number.isFinite(row.roiWithDividend)) payload.roiWithDividend = Number(row.roiWithDividend);
        if (Number.isFinite(row.accumulatedDividend)) payload.accumulatedDividend = Number(row.accumulatedDividend);
        if (parsed.statementDate) payload.statementDate = parsed.statementDate;

        if (matched) {
          updatedCount++;
          ops.push(updateDoc(doc(db, 'funds', matched.id), payload));
        } else {
          addedCount++;
          ops.push(addDoc(collection(db, 'funds'), payload));
        }
      }

      if (syncRemoveMissing && matchResults.missingExisting.length > 0) {
        for (const missing of matchResults.missingExisting) {
          removedCount++;
          ops.push(deleteDoc(doc(db, 'funds', missing.id)));
        }
      }

      await Promise.all(ops);

      const parts = [];
      if (updatedCount > 0) parts.push(`更新 ${updatedCount} 筆`);
      if (addedCount > 0) parts.push(`新增 ${addedCount} 筆`);
      if (removedCount > 0) parts.push(`移除 ${removedCount} 筆`);
      const dateNote = parsed.statementDate ? `（截止日 ${parsed.statementDate}）` : '';

      resetState();
      onSuccess(`已同步鉅亨對帳單：${parts.join('、')}${dateNote}`);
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
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <FileText size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                匯入鉅亨買基金對帳單
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                專為鉅亨 PDF 月對帳單設計 · 自動核對台幣總市值與原幣淨值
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
            <div className="border-2 border-dashed border-slate-200 dark:border-slate-700 hover:border-amber-400 dark:hover:border-amber-500 transition-colors rounded-2xl p-8 sm:p-12 text-center bg-slate-50/50 dark:bg-slate-800/30">
              <input
                type="file"
                accept="application/pdf,image/*"
                id="fundrich-statement-upload"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) readFile(file);
                  e.target.value = '';
                }}
              />
              <label htmlFor="fundrich-statement-upload" className="cursor-pointer flex flex-col items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <FileUp size={30} />
                </div>
                <div className="space-y-1">
                  <p className="text-base font-bold text-slate-800 dark:text-slate-100">
                    點擊選擇鉅亨買基金 PDF 對帳單
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    支援電子對帳單 PDF（如 202610對帳單.pdf）或明細截圖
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
                  <img src={fileData.url} alt="對帳單預覽" className="max-h-64 w-auto object-contain" />
                </div>
              )}

              <button
                onClick={handleParseStatement}
                disabled={isParsing}
                className="w-full min-h-[48px] bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {isParsing ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    正在解析鉅亨對帳單並驗算合計...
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
              {/* Top Meta + Summary Comparison */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="text-sm text-slate-600 dark:text-slate-300">
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    共解析 {parsed.funds.length} 檔基金
                  </span>
                  {parsed.statementDate && (
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {' '}· 截止日 {parsed.statementDate}
                    </span>
                  )}
                  {parsed.beneficiary && (
                    <span className="text-slate-500 dark:text-slate-400">
                      {' '}· {parsed.beneficiary}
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
                      明細加總市值 ${matchResults.parsedTotalValue.toLocaleString()} / 成本 ${matchResults.parsedTotalCost.toLocaleString()}
                      {matchResults.hasSummaryValue &&
                        !matchResults.isReconciled &&
                        `（市值差 ${matchResults.valueDiff >= 0 ? '+' : ''}${matchResults.valueDiff.toLocaleString()}、成本差 ${matchResults.costDiff >= 0 ? '+' : ''}${matchResults.costDiff.toLocaleString()}）`}
                    </span>
                  </div>
                </div>
                {parsed.summaryRoiPercent !== 0 && (
                  <span className="text-xs font-semibold tabular-nums shrink-0">
                    整戶含息報酬 {parsed.summaryRoiPercent > 0 ? '+' : ''}{parsed.summaryRoiPercent}%
                  </span>
                )}
              </div>

              {/* Portfolio Value Before vs After */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-3.5">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">系統現有基金總市值</div>
                  <div className="text-lg font-bold text-slate-800 dark:text-slate-100 tabular-nums mt-0.5">
                    ${Math.round(matchResults.existingTotalValue).toLocaleString()} TWD
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">本次對帳單總市值</div>
                  <div className="text-lg font-bold text-indigo-600 dark:text-indigo-400 tabular-nums mt-0.5">
                    ${matchResults.parsedTotalValue.toLocaleString()} TWD
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">更新淨變動</div>
                  <div
                    className={`text-lg font-bold tabular-nums mt-0.5 ${
                      matchResults.totalDelta >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {matchResults.totalDelta >= 0 ? '+' : ''}
                    {Math.round(matchResults.totalDelta).toLocaleString()} TWD
                  </div>
                </div>
              </div>

              {/* Parsed Rows List */}
              <div className="space-y-2.5 max-h-[38vh] overflow-y-auto pr-1">
                {matchResults.rowsWithMatch.map(({ row, matched, status, valueDelta }, idx) => {
                  const isEditing = editingIdx === idx;
                  const profit = row.valueTwd - row.costTwd;

                  return (
                    <div
                      key={`${row.code}-${idx}`}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/40 space-y-2.5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-xs font-bold ${
                                status === 'add'
                                  ? 'text-indigo-600 dark:text-indigo-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {status === 'add' ? '新增' : '更新'}
                            </span>
                            {row.code && (
                              <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                                {row.code}
                              </span>
                            )}
                            <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                              {row.name}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                            {row.currency || '台幣'}
                            {row.nav > 0 && ` · 淨值 ${row.nav}`}
                            {row.navDate && ` (${row.navDate})`}
                            {row.exchangeRate > 0 && row.exchangeRate !== 1 && ` · 匯率 ${row.exchangeRate}`}
                            {row.accumulatedDividend > 0 && ` · 累計配息 $${row.accumulatedDividend.toLocaleString()}`}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-start">
                          <button
                            onClick={() => setEditingIdx(isEditing ? null : idx)}
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors"
                            title={isEditing ? '完成微調' : '微調數值'}
                          >
                            {isEditing ? <Check size={16} /> : <Pencil size={15} />}
                          </button>
                          <button
                            onClick={() => handleRemoveParsedRow(idx)}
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
                            <span className="text-slate-400 dark:text-slate-500 block">持有單位數</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {row.units.toLocaleString()}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 dark:text-slate-500 block">台幣總成本</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              ${row.costTwd.toLocaleString()}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 dark:text-slate-500 block">台幣約當市值</span>
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              ${row.valueTwd.toLocaleString()}
                            </span>
                            {matched && valueDelta !== 0 && (
                              <span
                                className={`ml-1.5 text-[11px] font-semibold ${
                                  valueDelta >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                                }`}
                              >
                                ({valueDelta >= 0 ? '+' : ''}
                                {Math.round(valueDelta).toLocaleString()})
                              </span>
                            )}
                          </div>
                          <div>
                            <span className="text-slate-400 dark:text-slate-500 block">損益 / 含息報酬</span>
                            <span
                              className={`font-bold ${
                                profit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                              }`}
                            >
                              {profit >= 0 ? '+' : ''}
                              {profit.toLocaleString()}
                              {row.roiWithDividend !== 0 && ` (${row.roiWithDividend > 0 ? '+' : ''}${row.roiWithDividend}%)`}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-700/60 text-xs">
                          <label className="space-y-1">
                            <span className="text-slate-500 dark:text-slate-400 block">持有單位數</span>
                            <input
                              type="number"
                              step="0.0001"
                              value={row.units}
                              onChange={e => handleRowChange(idx, 'units', e.target.value)}
                              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 tabular-nums"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-slate-500 dark:text-slate-400 block">台幣總成本</span>
                            <input
                              type="number"
                              value={row.costTwd}
                              onChange={e => handleRowChange(idx, 'costTwd', e.target.value)}
                              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 tabular-nums"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-slate-500 dark:text-slate-400 block">台幣約當市值</span>
                            <input
                              type="number"
                              value={row.valueTwd}
                              onChange={e => handleRowChange(idx, 'valueTwd', e.target.value)}
                              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 tabular-nums"
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Missing Existing Funds Sync Option */}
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
                      完全同步對帳單（將 {matchResults.missingExisting.length} 筆未出現在本期對帳單的舊基金移除）
                    </span>
                  </label>
                  <div className="pl-6 text-amber-700 dark:text-amber-300/90 leading-relaxed">
                    包含：{matchResults.missingExisting.map(m => m.name).join('、')}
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
              將同步 {matchResults.rowsWithMatch.length} 筆基金
              {syncRemoveMissing && matchResults.missingExisting.length > 0
                ? ` · 並移除 ${matchResults.missingExisting.length} 筆舊資料`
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
                disabled={isSyncing || parsed.funds.length === 0}
                className="flex-1 sm:flex-none min-h-[44px] px-6 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isSyncing ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    同步更新中...
                  </>
                ) : (
                  <>
                    確認同步至基金庫存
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
