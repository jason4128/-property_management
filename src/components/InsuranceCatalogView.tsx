import React, { useMemo, useState } from 'react';
import {
  Database,
  Search,
  Sparkles,
  FileText,
  Table,
  Trash2,
  ShieldCheck,
  Building2,
  Filter
} from 'lucide-react';
import { Insurance } from '../types';
import {
  getCatalogKey,
  INSURANCE_TYPE_CATEGORIES,
  matchesTypeCategory,
  parseRateTable
} from './InsurancePolicyContent';

interface Props {
  insurances: Insurance[];
  onInspectPolicy: (id: string) => void;
  onDeletePolicy: (id: string, name: string) => Promise<void> | void;
  onOpenUploadModal: () => void;
}

export const InsuranceCatalogView: React.FC<Props> = ({
  insurances,
  onInspectPolicy,
  onDeletePolicy,
  onOpenUploadModal
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'main' | 'rider' | 'waiver'>('all');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');

  const deduplicatedCatalog = useMemo(() => {
    const map = new Map<string, Insurance & { attachedCount: number; docIds: string[] }>();
    insurances.forEach((ins) => {
      const key = getCatalogKey(ins);
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          ...ins,
          attachedCount: 1,
          docIds: [ins.id]
        });
      } else {
        existing.attachedCount += 1;
        existing.docIds.push(ins.id);
        if ((ins.clauses?.length || 0) > (existing.clauses?.length || 0) || ins.rateTableJSON || ins.termsText) {
          map.set(key, {
            ...ins,
            attachedCount: existing.attachedCount,
            docIds: existing.docIds
          });
        }
      }
    });
    return Array.from(map.values());
  }, [insurances]);

  const companies = useMemo(() => {
    const counts = new Map<string, number>();
    deduplicatedCatalog.forEach((p) => {
      const prov = p.provider || '未分類';
      counts.set(prov, (counts.get(prov) || 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [deduplicatedCatalog]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deduplicatedCatalog.filter((p) => {
      if (companyFilter !== 'ALL' && (p.provider || '未分類') !== companyFilter) return false;
      const cat = p.policyCategory || 'rider';
      if (categoryFilter !== 'all' && cat !== categoryFilter) return false;
      if (!matchesTypeCategory(p.type || '', typeFilter)) return false;
      if (q) {
        const hay = `${p.provider || ''} ${p.name || ''} ${p.code || ''} ${p.type || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [deduplicatedCatalog, companyFilter, categoryFilter, typeFilter, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Header Summary Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Database size={22} />
          </div>
          <div>
            <h3 className="text-lg font-black text-slate-800 dark:text-slate-100">已匯入商品資料庫</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              依保險公司、主/附約屬性與險種管理所有已分析的商品條款與費率資料（目前共 {deduplicatedCatalog.length} 項不重複商品）
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenUploadModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-black rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 min-h-[42px]"
        >
          <Sparkles size={15} />
          <span>AI 上傳新條款與費率</span>
        </button>
      </div>

      {/* Filters & Search */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5 relative">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜尋商品名稱、英文簡稱 (如 DCF、XDC) 或險種..."
              className="w-full pl-9 pr-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-indigo-500"
            />
          </div>

          <div className="sm:col-span-4 relative">
            <select
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-indigo-500 cursor-pointer"
            >
              <option value="ALL">全部保險公司 ({deduplicatedCatalog.length})</option>
              {companies.map(([comp, count]) => (
                <option key={comp} value={comp}>
                  {comp} ({count})
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3 relative">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as any)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-indigo-500 cursor-pointer"
            >
              <option value="all">全部保單屬性</option>
              <option value="main">主約</option>
              <option value="rider">附約</option>
              <option value="waiver">豁免附約</option>
            </select>
          </div>
        </div>

        {/* Type Filter Strip */}
        <div className="flex items-center gap-1.5 flex-wrap pt-1">
          <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1 mr-1">
            <Filter size={12} /> 險種篩選：
          </span>
          {INSURANCE_TYPE_CATEGORIES.map((tc) => {
            const count = deduplicatedCatalog.filter((p) => {
              if (companyFilter !== 'ALL' && (p.provider || '未分類') !== companyFilter) return false;
              const cat = p.policyCategory || 'rider';
              if (categoryFilter !== 'all' && cat !== categoryFilter) return false;
              return matchesTypeCategory(p.type || '', tc.id);
            }).length;
            const active = typeFilter === tc.id;
            return (
              <button
                key={tc.id}
                type="button"
                onClick={() => setTypeFilter(tc.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {tc.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Product Cards Grid */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-12 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center">
            <ShieldCheck size={28} />
          </div>
          <h4 className="text-base font-black text-slate-700 dark:text-slate-200">
            {deduplicatedCatalog.length === 0 ? '商品資料庫目前為空' : '找不到符合篩選條件的保險商品'}
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {deduplicatedCatalog.length === 0
              ? '點選右上角「AI 上傳新條款與費率」，可自動擷取保單條款與男女年齡費率表並永久保存。'
              : '請嘗試清除搜尋關鍵字或調整險種／公司篩選條件。'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProducts.map((item) => {
            const rateRows = parseRateTable(item);
            const clauseCount = item.clauses?.length || 0;
            const isNatural = item.rateType === 'natural' || rateRows.length > 0;
            const catLabel = item.policyCategory === 'main' ? '主約' : item.policyCategory === 'waiver' ? '豁免' : '附約';

            return (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4 shadow-xs hover:border-indigo-300 dark:hover:border-indigo-700 transition-all"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 flex-wrap">
                      <Building2 size={13} className="text-indigo-500 shrink-0" />
                      <span className="text-slate-700 dark:text-slate-200 font-black">{item.provider || '未分類公司'}</span>
                      <span>·</span>
                      <span>{catLabel}</span>
                      {item.type && (
                        <>
                          <span>·</span>
                          <span className="text-amber-600 dark:text-amber-400">{item.type}</span>
                        </>
                      )}
                    </div>
                    {item.code && (
                      <span className="font-mono text-[11px] font-black text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-lg shrink-0">
                        {item.code}
                      </span>
                    )}
                  </div>

                  <h4
                    onClick={() => onInspectPolicy(item.id)}
                    className="text-sm font-black text-slate-800 dark:text-slate-100 leading-snug cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                  >
                    {item.name}
                  </h4>

                  <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
                    <div>
                      計費方式：{isNatural ? '自然費率 (依年齡性別調整)' : '平準費率'}
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                      <span>條款項目：{clauseCount > 0 ? `${clauseCount} 條` : '基本條款'}</span>
                      <span>費率表：{rateRows.length > 0 ? `${rateRows.length} 筆年齡費率` : '自訂保費'}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onInspectPolicy(item.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-slate-700 dark:text-slate-200 hover:text-amber-700 dark:hover:text-amber-400 text-xs font-bold transition-colors min-h-[38px]"
                  >
                    {rateRows.length > 0 ? <Table size={14} /> : <FileText size={14} />}
                    <span>檢視條款與試算</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeletePolicy(item.id, item.name)}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors min-h-[38px] min-w-[38px] flex items-center justify-center"
                    title={`從資料庫刪除「${item.name}」`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
