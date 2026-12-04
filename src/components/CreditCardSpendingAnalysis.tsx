import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Calendar,
  CalendarDays,
  CalendarRange,
  GitCompare,
  Plus,
  Search,
  Trash2,
  Mail,
  Store,
  Tag,
  TrendingUp,
  CreditCard as CreditCardIcon,
  ChevronLeft,
  ChevronRight,
  X,
  Receipt,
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

interface CreditCardSpendingAnalysisProps {
  user: User;
  cards: CreditCard[];
  bills: CreditCardBill[];
  transactions: CreditCardTransaction[];
  selectedYear: number;
  onOpenGmailImport: () => void;
  onToast?: (msg: string) => void;
}

type GranularityMode = 'year' | 'month' | 'day' | 'compare';
type CompareSource = 'bills' | 'transactions';

const CHART_COLORS = [
  '#4f46e5',
  '#059669',
  '#d97706',
  '#e11d48',
  '#0284c7',
  '#7c3aed',
  '#0d9488',
  '#ea580c',
  '#65a30d',
  '#64748b',
];

export const CreditCardSpendingAnalysis: React.FC<CreditCardSpendingAnalysisProps> = ({
  user,
  cards,
  bills,
  transactions,
  selectedYear,
  onOpenGmailImport,
  onToast,
}) => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const currentMonthStr = todayStr.slice(0, 7);

  const [mode, setMode] = useState<GranularityMode>('year');
  const [compareSource, setCompareSource] = useState<CompareSource>(
    transactions.length > 0 ? 'transactions' : 'bills'
  );

  // Pick initial year/month/day smartly from existing transactions if available
  const latestTxDate = useMemo(() => {
    if (transactions.length === 0) return '';
    return transactions
      .map(t => t.txDate)
      .filter(Boolean)
      .sort((a, b) => b.localeCompare(a))[0];
  }, [transactions]);

  const [focusYear, setFocusYear] = useState<number>(selectedYear);
  const [focusMonth, setFocusMonth] = useState<string>(
    latestTxDate ? latestTxDate.slice(0, 7) : currentMonthStr
  );
  const [focusDay, setFocusDay] = useState<string>(latestTxDate || todayStr);
  const [cardFilter, setCardFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchKeyword, setSearchKeyword] = useState<string>('');

  // All available years across both bills and transactions
  const allAvailableYears = useMemo(() => {
    const yearSet = new Set<number>([selectedYear, new Date().getFullYear()]);
    bills.forEach(b => {
      const y = Number((b.month || '').split('-')[0]);
      if (!isNaN(y) && y > 1990) yearSet.add(y);
    });
    transactions.forEach(t => {
      const y = Number((t.txDate || t.statementMonth || '').split('-')[0]);
      if (!isNaN(y) && y > 1990) yearSet.add(y);
    });
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [bills, transactions, selectedYear]);

  const [compareYears, setCompareYears] = useState<number[]>(() =>
    allAvailableYears.slice(0, Math.min(3, allAvailableYears.length))
  );

  // Sync compareYears if new years appear and current selection has <=1
  const effectiveCompareYears = useMemo(() => {
    const valid = compareYears.filter(y => allAvailableYears.includes(y));
    if (valid.length > 0) return valid.sort((a, b) => a - b);
    return allAvailableYears.slice(0, Math.min(3, allAvailableYears.length)).sort((a, b) => a - b);
  }, [compareYears, allAvailableYears]);

  // Add manual transaction modal state
  const [isAddingTx, setIsAddingTx] = useState(false);
  const [newTx, setNewTx] = useState<{
    cardId: string;
    txDate: string;
    statementMonth: string;
    merchant: string;
    category: string;
    amount: number;
    note: string;
  }>({
    cardId: cards[0]?.id || '',
    txDate: todayStr,
    statementMonth: currentMonthStr,
    merchant: '',
    category: SPENDING_CATEGORIES[0],
    amount: 0,
    note: '',
  });
  const [isSubmittingTx, setIsSubmittingTx] = useState(false);
  const [pendingDeleteTxId, setPendingDeleteTxId] = useState<string | null>(null);

  const cardLookup = useMemo(() => {
    const map = new Map<string, CreditCard>();
    cards.forEach(c => map.set(c.id, c));
    return map;
  }, [cards]);

  const filteredBaseTransactions = useMemo(() => {
    return transactions.filter(t => {
      if (cardFilter !== 'all' && t.cardId !== cardFilter) return false;
      return true;
    });
  }, [transactions, cardFilter]);

  // Transactions scoped by current Year / Month / Day mode
  const scopedTransactions = useMemo(() => {
    const keyword = searchKeyword.trim().toLowerCase();
    return filteredBaseTransactions
      .filter(t => {
        const d = t.txDate || '';
        if (mode === 'year' && !d.startsWith(`${focusYear}-`)) return false;
        if (mode === 'month' && !d.startsWith(focusMonth)) return false;
        if (mode === 'day' && d !== focusDay) return false;
        if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
        if (
          keyword &&
          !t.merchant.toLowerCase().includes(keyword) &&
          !(t.note || '').toLowerCase().includes(keyword) &&
          !(t.bankName || '').toLowerCase().includes(keyword)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (b.txDate || '').localeCompare(a.txDate || '') || b.amount - a.amount);
  }, [filteredBaseTransactions, mode, focusYear, focusMonth, focusDay, categoryFilter, searchKeyword]);

  // Total & Stats for Year/Month/Day
  const summaryStats = useMemo(() => {
    const total = scopedTransactions.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const positiveTxs = scopedTransactions.filter(t => t.amount > 0);
    const count = scopedTransactions.length;
    const avg = positiveTxs.length > 0 ? Math.round(total / positiveTxs.length) : 0;
    const maxTx = positiveTxs.reduce<CreditCardTransaction | null>(
      (best, cur) => (!best || cur.amount > best.amount ? cur : best),
      null
    );

    // Reference bill total for the same period
    let billTotal = 0;
    if (mode === 'year') {
      billTotal = bills
        .filter(
          b =>
            b.month.startsWith(`${focusYear}-`) &&
            (cardFilter === 'all' || b.cardId === cardFilter)
        )
        .reduce((s, b) => s + (b.amount || 0), 0);
    } else if (mode === 'month') {
      billTotal = bills
        .filter(
          b => b.month === focusMonth && (cardFilter === 'all' || b.cardId === cardFilter)
        )
        .reduce((s, b) => s + (b.amount || 0), 0);
    }

    return { total, count, avg, maxTx, billTotal };
  }, [scopedTransactions, bills, mode, focusYear, focusMonth, cardFilter]);

  // Category breakdown for current Year/Month/Day
  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { name: string; value: number; count: number }>();
    scopedTransactions.forEach(t => {
      const cat = t.category || '其他消費';
      const prev = map.get(cat) || { name: cat, value: 0, count: 0 };
      prev.value += Number(t.amount) || 0;
      prev.count += 1;
      map.set(cat, prev);
    });
    return Array.from(map.values())
      .filter(c => c.value !== 0)
      .sort((a, b) => b.value - a.value);
  }, [scopedTransactions]);

  // Merchant Top 10 for current scope
  const topMerchants = useMemo(() => {
    const map = new Map<string, { merchant: string; total: number; count: number; category: string }>();
    scopedTransactions.forEach(t => {
      if (t.amount <= 0) return;
      const key = t.merchant.trim();
      const prev = map.get(key) || { merchant: key, total: 0, count: 0, category: t.category };
      prev.total += t.amount;
      prev.count += 1;
      map.set(key, prev);
    });
    return Array.from(map.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
  }, [scopedTransactions]);

  // Year mode: 1..12 monthly breakdown
  const yearlyMonthlyData = useMemo(() => {
    const arr = Array.from({ length: 12 }, (_, idx) => {
      const mStr = String(idx + 1).padStart(2, '0');
      return {
        monthKey: `${focusYear}-${mStr}`,
        name: `${idx + 1}月`,
        spending: 0,
        billTotal: 0,
        count: 0,
      };
    });

    filteredBaseTransactions.forEach(t => {
      if (!t.txDate?.startsWith(`${focusYear}-`)) return;
      const mIdx = Number(t.txDate.slice(5, 7)) - 1;
      if (mIdx >= 0 && mIdx < 12) {
        arr[mIdx].spending += Number(t.amount) || 0;
        arr[mIdx].count += 1;
      }
    });

    bills.forEach(b => {
      if (!b.month?.startsWith(`${focusYear}-`)) return;
      if (cardFilter !== 'all' && b.cardId !== cardFilter) return;
      const mIdx = Number(b.month.slice(5, 7)) - 1;
      if (mIdx >= 0 && mIdx < 12) {
        arr[mIdx].billTotal += Number(b.amount) || 0;
      }
    });

    return arr;
  }, [filteredBaseTransactions, bills, focusYear, cardFilter]);

  // Month mode: 1..31 daily breakdown
  const monthlyDailyData = useMemo(() => {
    const [y, m] = focusMonth.split('-').map(Number);
    const daysInMonth = y && m ? new Date(y, m, 0).getDate() : 31;
    const arr = Array.from({ length: daysInMonth }, (_, idx) => {
      const dStr = String(idx + 1).padStart(2, '0');
      return {
        dateKey: `${focusMonth}-${dStr}`,
        dayLabel: `${idx + 1}日`,
        amount: 0,
        count: 0,
      };
    });

    filteredBaseTransactions.forEach(t => {
      if (!t.txDate?.startsWith(focusMonth)) return;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return;
      const dIdx = Number(t.txDate.slice(8, 10)) - 1;
      if (dIdx >= 0 && dIdx < arr.length) {
        arr[dIdx].amount += Number(t.amount) || 0;
        arr[dIdx].count += 1;
      }
    });

    return arr;
  }, [filteredBaseTransactions, focusMonth, categoryFilter]);

  // Multi-Year Comparison Data
  const comparisonData = useMemo(() => {
    const years = effectiveCompareYears;

    // 1. Monthly series (Jan..Dec) with each year as a key: `y2025`, `y2026`
    const monthlySeries = Array.from({ length: 12 }, (_, idx) => {
      const mStr = String(idx + 1).padStart(2, '0');
      const row: Record<string, any> = { name: `${idx + 1}月`, monthIndex: idx + 1 };
      years.forEach(y => {
        const prefix = `${y}-${mStr}`;
        if (compareSource === 'bills') {
          row[String(y)] = bills
            .filter(
              b => b.month === prefix && (cardFilter === 'all' || b.cardId === cardFilter)
            )
            .reduce((s, b) => s + (b.amount || 0), 0);
        } else {
          row[String(y)] = filteredBaseTransactions
            .filter(t => (t.txDate || '').startsWith(prefix))
            .reduce((s, t) => s + (t.amount || 0), 0);
        }
      });
      return row;
    });

    // 2. Annual totals & YoY delta
    const annualTotals = years.map((y, idx) => {
      let total = 0;
      let count = 0;
      if (compareSource === 'bills') {
        const matched = bills.filter(
          b =>
            b.month?.startsWith(`${y}-`) &&
            (cardFilter === 'all' || b.cardId === cardFilter)
        );
        total = matched.reduce((s, b) => s + (b.amount || 0), 0);
        count = matched.filter(b => b.amount > 0).length;
      } else {
        const matched = filteredBaseTransactions.filter(t =>
          (t.txDate || '').startsWith(`${y}-`)
        );
        total = matched.reduce((s, t) => s + (t.amount || 0), 0);
        count = matched.length;
      }
      return { year: String(y), yearNum: y, total, count, avgMonthly: Math.round(total / 12), idx };
    });

    const annualWithYoY = annualTotals.map((item, idx) => {
      const prev = idx > 0 ? annualTotals[idx - 1].total : 0;
      const diff = idx > 0 ? item.total - prev : 0;
      const yoyPct = idx > 0 && prev > 0 ? Math.round((diff / prev) * 1000) / 10 : null;
      return { ...item, diff, yoyPct };
    });

    // 3. Breakdown by Category (when transactions) OR Bank (when bills)
    let groupSeries: Record<string, any>[] = [];
    if (compareSource === 'transactions') {
      groupSeries = SPENDING_CATEGORIES.map(cat => {
        const row: Record<string, any> = { name: cat };
        let sumAll = 0;
        years.forEach(y => {
          const val = filteredBaseTransactions
            .filter(t => (t.txDate || '').startsWith(`${y}-`) && t.category === cat)
            .reduce((s, t) => s + (t.amount || 0), 0);
          row[String(y)] = val;
          sumAll += val;
        });
        row._sumAll = sumAll;
        return row;
      })
        .filter(r => r._sumAll > 0)
        .sort((a, b) => b._sumAll - a._sumAll);
    } else {
      const bankGroups = Array.from(new Set(cards.map(c => c.bank).filter(Boolean)));
      groupSeries = bankGroups
        .map(bank => {
          const bankCardIds = new Set(cards.filter(c => c.bank === bank).map(c => c.id));
          const row: Record<string, any> = { name: bank };
          let sumAll = 0;
          years.forEach(y => {
            const val = bills
              .filter(
                b =>
                  b.month?.startsWith(`${y}-`) &&
                  bankCardIds.has(b.cardId) &&
                  (cardFilter === 'all' || b.cardId === cardFilter)
              )
              .reduce((s, b) => s + (b.amount || 0), 0);
            row[String(y)] = val;
            sumAll += val;
          });
          row._sumAll = sumAll;
          return row;
        })
        .filter(r => r._sumAll > 0)
        .sort((a, b) => b._sumAll - a._sumAll);
    }

    return { monthlySeries, annualWithYoY, groupSeries };
  }, [effectiveCompareYears, compareSource, bills, filteredBaseTransactions, cardFilter, cards]);

  const shiftMonth = (delta: number) => {
    const [y, m] = focusMonth.split('-').map(Number);
    if (!y || !m) return;
    const d = new Date(y, m - 1 + delta, 1);
    setFocusMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  const shiftDay = (delta: number) => {
    const [y, m, day] = focusDay.split('-').map(Number);
    if (!y || !m || !day) return;
    const d = new Date(y, m - 1, day + delta);
    setFocusDay(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`
    );
  };

  const handleSaveManualTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTx.cardId || !newTx.merchant.trim() || !newTx.txDate) return;
    setIsSubmittingTx(true);
    try {
      const card = cardLookup.get(newTx.cardId);
      await addDoc(collection(db, 'creditCardTransactions'), {
        uid: user.uid,
        cardId: newTx.cardId,
        bankName: card?.bank || '',
        statementMonth: newTx.statementMonth || newTx.txDate.slice(0, 7),
        txDate: newTx.txDate,
        merchant: newTx.merchant.trim(),
        category: newTx.category,
        amount: Math.round(Number(newTx.amount) || 0),
        currency: 'TWD',
        note: newTx.note.trim(),
        source: 'manual',
      });
      setIsAddingTx(false);
      setNewTx({
        cardId: cards[0]?.id || '',
        txDate: focusDay || todayStr,
        statementMonth: (focusDay || todayStr).slice(0, 7),
        merchant: '',
        category: SPENDING_CATEGORIES[0],
        amount: 0,
        note: '',
      });
      onToast?.('已新增消費明細');
    } catch (err) {
      console.error('Failed to add transaction:', err);
    } finally {
      setIsSubmittingTx(false);
    }
  };

  const handleUpdateTxCategory = async (txId: string, nextCategory: string) => {
    try {
      await updateDoc(doc(db, 'creditCardTransactions', txId), { category: nextCategory });
      onToast?.('已更新消費分類');
    } catch (err) {
      console.error('Failed to update transaction category:', err);
    }
  };

  const handleDeleteTx = async (txId: string) => {
    try {
      await deleteDoc(doc(db, 'creditCardTransactions', txId));
      setPendingDeleteTxId(null);
      onToast?.('已刪除該筆消費明細');
    } catch (err) {
      console.error('Failed to delete transaction:', err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Granularity Switcher */}
          <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setMode('year')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                mode === 'year'
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarRange size={14} /> 年分析
            </button>
            <button
              type="button"
              onClick={() => setMode('month')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                mode === 'month'
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Calendar size={14} /> 月分析
            </button>
            <button
              type="button"
              onClick={() => setMode('day')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                mode === 'day'
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays size={14} /> 日分析
            </button>
            <button
              type="button"
              onClick={() => setMode('compare')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                mode === 'compare'
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GitCompare size={14} /> 各年比較
            </button>
          </div>

          {/* Date Picker based on mode */}
          {mode === 'year' && (
            <select
              value={focusYear}
              onChange={e => setFocusYear(Number(e.target.value))}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-indigo-500"
            >
              {allAvailableYears.map(y => (
                <option key={y} value={y}>
                  {y} 年 ({y - 1911}年)
                </option>
              ))}
            </select>
          )}

          {mode === 'month' && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600"
                title="上個月"
              >
                <ChevronLeft size={14} />
              </button>
              <input
                type="month"
                value={focusMonth}
                onChange={e => setFocusMonth(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-mono font-bold text-slate-800 outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600"
                title="下個月"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          )}

          {mode === 'day' && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftDay(-1)}
                className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600"
                title="前一天"
              >
                <ChevronLeft size={14} />
              </button>
              <input
                type="date"
                value={focusDay}
                onChange={e => setFocusDay(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-mono font-bold text-slate-800 outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => shiftDay(1)}
                className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600"
                title="後一天"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          )}

          {/* Card Filter */}
          <select
            value={cardFilter}
            onChange={e => setCardFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-700 outline-none focus:border-indigo-500"
          >
            <option value="all">全部信用卡</option>
            {cards.map(c => (
              <option key={c.id} value={c.id}>
                {c.bank} {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenGmailImport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold hover:bg-emerald-100 transition-colors"
          >
            <Mail size={14} /> 從 Gmail 匯入帳單明細
          </button>
          <button
            type="button"
            onClick={() => {
              setNewTx(prev => ({
                ...prev,
                cardId: prev.cardId || cards[0]?.id || '',
                txDate: mode === 'day' ? focusDay : todayStr,
                statementMonth: mode === 'month' ? focusMonth : (mode === 'day' ? focusDay : todayStr).slice(0, 7),
              }));
              setIsAddingTx(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors shadow-sm"
          >
            <Plus size={14} /> 新增消費明細
          </button>
        </div>
      </div>

      {/* Multi-Year Comparison View */}
      {mode === 'compare' ? (
        <div className="space-y-6">
          {/* Compare Controls */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-500 mr-1">選擇比較年份：</span>
              {allAvailableYears.map(y => {
                const checked = effectiveCompareYears.includes(y);
                return (
                  <label
                    key={y}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                      checked
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                        : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={e => {
                        if (e.target.checked) {
                          setCompareYears(prev => Array.from(new Set([...prev, y])));
                        } else if (effectiveCompareYears.length > 1) {
                          setCompareYears(prev => prev.filter(item => item !== y));
                        }
                      }}
                      className="w-3.5 h-3.5 accent-indigo-600 rounded"
                    />
                    {y} 年 ({y - 1911})
                  </label>
                );
              })}
            </div>

            <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 self-start md:self-auto">
              <button
                type="button"
                onClick={() => setCompareSource('bills')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                  compareSource === 'bills'
                    ? 'bg-white text-indigo-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                依帳單應繳總額（含歷史全部年份）
              </button>
              <button
                type="button"
                onClick={() => setCompareSource('transactions')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                  compareSource === 'transactions'
                    ? 'bg-white text-indigo-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                依消費明細分類
              </button>
            </div>
          </div>

          {/* Year-over-Year Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {comparisonData.annualWithYoY.map((item, idx) => (
              <div
                key={item.year}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span
                    className="text-xs font-black px-2 py-0.5 rounded-md text-white"
                    style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                  >
                    {item.year} 年度 ({item.yearNum - 1911}年)
                  </span>
                  {item.yoyPct !== null && (
                    <span
                      className={`text-xs font-bold tabular-nums ${
                        item.yoyPct > 0 ? 'text-rose-600' : 'text-emerald-600'
                      }`}
                    >
                      {item.yoyPct > 0 ? `+${item.yoyPct}%` : `${item.yoyPct}%`} YoY
                    </span>
                  )}
                </div>
                <div className="text-2xl font-black text-slate-800 tabular-nums">
                  ${item.total.toLocaleString()}
                </div>
                <div className="text-xs text-slate-500 flex items-center justify-between tabular-nums">
                  <span>月均 ${item.avgMonthly.toLocaleString()}</span>
                  <span>
                    {item.count} {compareSource === 'bills' ? '筆月帳單' : '筆明細'}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Charts: Monthly YoY Line Chart + Category/Bank Multi-Year Bar Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <div className="mb-4">
                <h3 className="text-base font-black text-slate-800">1–12 月跨年同期消費趨勢比較</h3>
                <p className="text-xs text-slate-500">
                  {compareSource === 'bills'
                    ? '依每月帳單應繳金額比較各年同月變化'
                    : '依各筆消費明細統計各年同月變化'}
                </p>
              </div>
              <div className="h-[320px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={comparisonData.monthlySeries}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis
                      dataKey="name"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#64748b', fontSize: 11 }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      tickFormatter={v => `$${Math.round(v / 1000)}k`}
                    />
                    <Tooltip
                      formatter={(val: any) => [`$${Number(val).toLocaleString()}`, undefined]}
                      contentStyle={{
                        borderRadius: '14px',
                        border: 'none',
                        boxShadow: '0 10px 25px -5px rgb(0 0 0 / 0.1)',
                        fontWeight: 'bold',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', fontWeight: 'bold' }} />
                    {effectiveCompareYears.map((y, idx) => (
                      <Line
                        key={y}
                        type="monotone"
                        dataKey={String(y)}
                        name={`${y}年`}
                        stroke={CHART_COLORS[idx % CHART_COLORS.length]}
                        strokeWidth={3}
                        dot={{ r: 4 }}
                        activeDot={{ r: 6 }}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <div className="mb-4">
                <h3 className="text-base font-black text-slate-800">
                  {compareSource === 'transactions' ? '各消費類別跨年比較' : '各銀行信用卡跨年比較'}
                </h3>
                <p className="text-xs text-slate-500">
                  {compareSource === 'transactions'
                    ? '比較不同年度在各消費類別的總支出變化'
                    : '比較不同年度在各發卡銀行的總刷卡金額'}
                </p>
              </div>
              {comparisonData.groupSeries.length === 0 ? (
                <div className="h-[320px] flex flex-col items-center justify-center text-center text-sm text-slate-400 space-y-2">
                  <Receipt size={32} className="text-slate-300" />
                  <p>選定年度尚無消費明細紀錄，可切換為「依帳單應繳總額」或先從 Gmail 匯入帳單明細。</p>
                </div>
              ) : (
                <div className="h-[320px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={comparisonData.groupSeries}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis
                        dataKey="name"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#64748b', fontSize: 11 }}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#64748b', fontSize: 11 }}
                        tickFormatter={v => `$${Math.round(v / 1000)}k`}
                      />
                      <Tooltip
                        formatter={(val: any) => [`$${Number(val).toLocaleString()}`, undefined]}
                        contentStyle={{
                          borderRadius: '14px',
                          border: 'none',
                          boxShadow: '0 10px 25px -5px rgb(0 0 0 / 0.1)',
                          fontWeight: 'bold',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', fontWeight: 'bold' }} />
                      {effectiveCompareYears.map((y, idx) => (
                        <Bar
                          key={y}
                          dataKey={String(y)}
                          name={`${y}年`}
                          fill={CHART_COLORS[idx % CHART_COLORS.length]}
                          radius={[4, 4, 0, 0]}
                        />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Year / Month / Day View */
        <div className="space-y-6">
          {/* KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="text-xs font-bold text-slate-400 mb-1">
                {mode === 'year'
                  ? `${focusYear} 年消費明細總額`
                  : mode === 'month'
                    ? `${focusMonth} 消費明細總額`
                    : `${focusDay} 當日消費總額`}
              </div>
              <div className="text-2xl font-black text-slate-800 tabular-nums">
                ${summaryStats.total.toLocaleString()}
              </div>
              {summaryStats.billTotal > 0 && (
                <div className="text-xs text-slate-500 mt-1 tabular-nums">
                  同期帳單應繳總額：${summaryStats.billTotal.toLocaleString()}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="text-xs font-bold text-slate-400 mb-1">消費筆數</div>
              <div className="text-2xl font-black text-slate-800 tabular-nums">
                {summaryStats.count} 筆
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                平均單筆：${summaryStats.avg.toLocaleString()}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="text-xs font-bold text-slate-400 mb-1">最高消費類別</div>
              <div className="text-xl font-black text-indigo-700 truncate">
                {categoryBreakdown[0]?.name || '尚無資料'}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                {categoryBreakdown[0]
                  ? `$${categoryBreakdown[0].value.toLocaleString()}（${categoryBreakdown[0].count} 筆）`
                  : '匯入帳單或新增明細即可分析'}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="text-xs font-bold text-slate-400 mb-1">單筆最高消費</div>
              <div className="text-xl font-black text-slate-800 tabular-nums">
                {summaryStats.maxTx ? `$${summaryStats.maxTx.amount.toLocaleString()}` : '$0'}
              </div>
              <div className="text-xs text-slate-500 mt-1 truncate">
                {summaryStats.maxTx ? summaryStats.maxTx.merchant : '尚無消費明細'}
              </div>
            </div>
          </div>

          {/* Charts Row (Year or Month) */}
          {mode !== 'day' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Time distribution bar chart */}
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-base font-black text-slate-800">
                      {mode === 'year'
                        ? `${focusYear} 年每月消費趨勢（點擊月份可看該月每日明細）`
                        : `${focusMonth} 每日消費分佈（點擊日期可看當日明細）`}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {mode === 'year'
                        ? '藍色為消費明細加總，虛線/淡色可對照同期帳單總額'
                        : '依刷卡交易日期統計每日消費金額'}
                    </p>
                  </div>
                </div>
                <div className="h-[290px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    {mode === 'year' ? (
                      <BarChart
                        data={yearlyMonthlyData}
                        onClick={(state: any) => {
                          const key = state?.activePayload?.[0]?.payload?.monthKey;
                          if (key) {
                            setFocusMonth(key);
                            setMode('month');
                          }
                        }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis
                          dataKey="name"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: '#64748b', fontSize: 11 }}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: '#64748b', fontSize: 11 }}
                          tickFormatter={v => `$${Math.round(v / 1000)}k`}
                        />
                        <Tooltip
                          formatter={(val: any) => [`$${Number(val).toLocaleString()}`, undefined]}
                          contentStyle={{
                            borderRadius: '14px',
                            border: 'none',
                            boxShadow: '0 10px 25px -5px rgb(0 0 0 / 0.1)',
                            fontWeight: 'bold',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '12px', fontWeight: 'bold' }} />
                        <Bar
                          dataKey="spending"
                          name="消費明細總額"
                          fill="#4f46e5"
                          radius={[4, 4, 0, 0]}
                          className="cursor-pointer"
                        />
                        <Bar
                          dataKey="billTotal"
                          name="帳單應繳總額"
                          fill="#cbd5e1"
                          radius={[4, 4, 0, 0]}
                          className="cursor-pointer"
                        />
                      </BarChart>
                    ) : (
                      <BarChart
                        data={monthlyDailyData}
                        onClick={(state: any) => {
                          const key = state?.activePayload?.[0]?.payload?.dateKey;
                          if (key) {
                            setFocusDay(key);
                            setMode('day');
                          }
                        }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis
                          dataKey="dayLabel"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: '#64748b', fontSize: 10 }}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: '#64748b', fontSize: 11 }}
                          tickFormatter={v => `$${v}`}
                        />
                        <Tooltip
                          formatter={(val: any) => [`$${Number(val).toLocaleString()}`, '當日消費']}
                          contentStyle={{
                            borderRadius: '14px',
                            border: 'none',
                            boxShadow: '0 10px 25px -5px rgb(0 0 0 / 0.1)',
                            fontWeight: 'bold',
                          }}
                        />
                        <Bar
                          dataKey="amount"
                          name="當日消費"
                          fill="#059669"
                          radius={[4, 4, 0, 0]}
                          className="cursor-pointer"
                        />
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Category Pie + Top List */}
              <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col">
                <h3 className="text-base font-black text-slate-800 mb-1">消費類別佔比</h3>
                <p className="text-xs text-slate-500 mb-4">依 AI 自動分類或手動調整之消費結構</p>
                {categoryBreakdown.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center text-sm text-slate-400 py-10 space-y-2">
                    <Tag size={28} className="text-slate-300" />
                    <p>此期間尚無消費明細紀錄</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center flex-1">
                    <div className="h-[220px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={categoryBreakdown}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={48}
                            outerRadius={80}
                            paddingAngle={2}
                          >
                            {categoryBreakdown.map((entry, idx) => (
                              <Cell
                                key={entry.name}
                                fill={CHART_COLORS[idx % CHART_COLORS.length]}
                              />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(val: any) => [`$${Number(val).toLocaleString()}`, '金額']}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
                      {categoryBreakdown.map((cat, idx) => {
                        const pct =
                          summaryStats.total > 0
                            ? Math.round((cat.value / summaryStats.total) * 100)
                            : 0;
                        return (
                          <button
                            key={cat.name}
                            type="button"
                            onClick={() =>
                              setCategoryFilter(prev => (prev === cat.name ? 'all' : cat.name))
                            }
                            className={`w-full text-left p-2 rounded-xl border transition-colors ${
                              categoryFilter === cat.name
                                ? 'bg-indigo-50 border-indigo-300'
                                : 'border-slate-100 hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs font-bold">
                              <span className="flex items-center gap-1.5 text-slate-700">
                                <span
                                  className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                  style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                                />
                                {cat.name}
                              </span>
                              <span className="tabular-nums text-slate-800">
                                ${cat.value.toLocaleString()} ({pct}%)
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Top Merchants (in Year/Month when transactions exist) */}
          {mode !== 'day' && topMerchants.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center gap-2 mb-3">
                <Store size={16} className="text-indigo-600" />
                <h3 className="text-sm font-black text-slate-800">熱門消費商店 Top 10</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {topMerchants.map((m, idx) => (
                  <div
                    key={m.merchant}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold">
                      <span>#{idx + 1} · {m.category}</span>
                      <span>{m.count} 筆</span>
                    </div>
                    <div className="text-xs font-bold text-slate-800 truncate" title={m.merchant}>
                      {m.merchant}
                    </div>
                    <div className="text-sm font-black text-indigo-700 tabular-nums">
                      ${m.total.toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Transactions Detail Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <TrendingUp size={16} className="text-indigo-600" />
                <h3 className="text-sm font-black text-slate-800">
                  消費明細紀錄（{scopedTransactions.length} 筆）
                </h3>
                {mode === 'day' && (
                  <button
                    type="button"
                    onClick={() => {
                      setFocusMonth(focusDay.slice(0, 7));
                      setMode('month');
                    }}
                    className="text-xs font-bold text-indigo-600 hover:underline ml-2"
                  >
                    回到 {focusDay.slice(0, 7)} 月檢視
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchKeyword}
                    onChange={e => setSearchKeyword(e.target.value)}
                    placeholder="搜尋商店或備註..."
                    className="bg-white border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs outline-none focus:border-indigo-500"
                  />
                </div>
                <select
                  value={categoryFilter}
                  onChange={e => setCategoryFilter(e.target.value)}
                  className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-700 outline-none focus:border-indigo-500"
                >
                  <option value="all">全部分類</option>
                  {SPENDING_CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {scopedTransactions.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <CreditCardIcon size={32} className="mx-auto text-slate-300" />
                <p className="text-sm font-bold text-slate-600">此時間範圍尚無信用卡消費明細</p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  您可以點擊「從 Gmail 匯入帳單明細」自動解密並擷取每期 PDF 內的消費明細，或點擊「新增消費明細」手動紀錄。
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/60 border-b border-slate-200 text-slate-500">
                      <th className="p-3 w-28">消費日期</th>
                      <th className="p-3 w-36">銀行 / 卡片</th>
                      <th className="p-3">商店 / 消費摘要</th>
                      <th className="p-3 w-32">消費分類</th>
                      <th className="p-3 w-28 text-right">金額</th>
                      <th className="p-3 w-16 text-center">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {scopedTransactions.map(tx => {
                      const card = cardLookup.get(tx.cardId);
                      const isConfirmingDel = pendingDeleteTxId === tx.id;
                      return (
                        <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="p-3 font-mono font-bold text-slate-600 tabular-nums whitespace-nowrap">
                            {tx.txDate}
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <span className="font-bold text-slate-700">
                              {card ? `${card.bank} ${card.name}` : tx.bankName || '未知卡片'}
                            </span>
                          </td>
                          <td className="p-3">
                            <div className="font-bold text-slate-800">{tx.merchant}</div>
                            {tx.note && <div className="text-[11px] text-slate-400">{tx.note}</div>}
                          </td>
                          <td className="p-3">
                            <select
                              value={tx.category}
                              onChange={e => handleUpdateTxCategory(tx.id, e.target.value)}
                              className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-700 outline-none focus:border-indigo-500"
                            >
                              {SPENDING_CATEGORIES.map(cat => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td
                            className={`p-3 text-right font-mono font-black tabular-nums ${
                              tx.amount < 0 ? 'text-emerald-600' : 'text-slate-800'
                            }`}
                          >
                            ${tx.amount.toLocaleString()}
                          </td>
                          <td className="p-3 text-center">
                            {isConfirmingDel ? (
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTx(tx.id)}
                                  className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold"
                                >
                                  刪除
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingDeleteTxId(null)}
                                  className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[10px] font-bold"
                                >
                                  取消
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setPendingDeleteTxId(tx.id)}
                                className="p-1 text-slate-400 hover:text-rose-500 transition-colors"
                                title="刪除"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Manual Transaction Modal */}
      {isAddingTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <form
            onSubmit={handleSaveManualTx}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="text-lg font-black text-slate-800">新增信用卡消費明細</h3>
              <button
                type="button"
                onClick={() => setIsAddingTx(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-full"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-600 mb-1">信用卡</label>
                <select
                  required
                  value={newTx.cardId}
                  onChange={e => setNewTx({ ...newTx, cardId: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-bold text-slate-800"
                >
                  <option value="">-- 請選擇信用卡 --</option>
                  {cards.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.bank} {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">消費日期</label>
                  <input
                    type="date"
                    required
                    value={newTx.txDate}
                    onChange={e =>
                      setNewTx({
                        ...newTx,
                        txDate: e.target.value,
                        statementMonth: e.target.value.slice(0, 7),
                      })
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-mono font-bold text-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">歸屬帳單月份</label>
                  <input
                    type="month"
                    required
                    value={newTx.statementMonth}
                    onChange={e => setNewTx({ ...newTx, statementMonth: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-mono font-bold text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-600 mb-1">消費商店 / 摘要</label>
                <input
                  type="text"
                  required
                  value={newTx.merchant}
                  onChange={e => setNewTx({ ...newTx, merchant: e.target.value })}
                  placeholder="例如：全聯福利中心、Uber Eats..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-bold text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">消費分類</label>
                  <select
                    value={newTx.category}
                    onChange={e => setNewTx({ ...newTx, category: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-bold text-slate-800"
                  >
                    {SPENDING_CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">消費金額 (TWD)</label>
                  <input
                    type="number"
                    required
                    value={newTx.amount}
                    onChange={e => setNewTx({ ...newTx, amount: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-mono font-black text-right text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-600 mb-1">備註（選填）</label>
                <input
                  type="text"
                  value={newTx.note}
                  onChange={e => setNewTx({ ...newTx, note: e.target.value })}
                  placeholder="分期期數、外幣金額等"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-800"
                />
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex gap-3">
              <button
                type="button"
                onClick={() => setIsAddingTx(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-600 font-bold text-sm"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={isSubmittingTx}
                className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm hover:bg-indigo-700 disabled:opacity-50"
              >
                {isSubmittingTx ? '儲存中...' : '儲存明細'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
