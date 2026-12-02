import React, { useState, useMemo, useEffect } from 'react';
import {
  ExternalLink,
  MoreHorizontal,
  Plus,
  Minus,
  ChevronDown,
  X,
  Trash2,
  Sparkles,
  Info,
  Edit2,
  Database,
  Filter,
  CheckCircle2,
  ShieldCheck
} from 'lucide-react';
import { Insurance, InsuranceProfile, RateTableRow } from '../types';
import { XDC_RATE_TABLE } from '../data/insuranceConstants';

export const getCatalogKey = (p: Partial<Insurance>): string => {
  const normCode = (p.code || '').trim().toUpperCase();
  const normName = (p.name || '').trim();
  const normProvider = (p.provider || '').trim();
  return normCode ? `${normProvider}__${normCode}` : `${normProvider}__${normName}`;
};

export const normalizeTermLabel = (term?: string): string => {
  const t = (term || '').trim();
  if (!t) return '一年期';
  if (t === '1年期' || t === '1 年期') return '一年期';
  if (t === '躉繳 (一次繳清)') return '躉繳';
  return t;
};

export const getAllowedPaymentTerms = (product: Partial<Insurance>): string[] => {
  let baseTerms: string[] = [];

  if (Array.isArray(product.paymentTerms) && product.paymentTerms.length > 0) {
    baseTerms = product.paymentTerms.map(t => normalizeTermLabel(t));
  } else if (
    product.rateType === 'natural' ||
    product.coveragePeriod === 'term' ||
    (product.code || '').toUpperCase() === 'XDC' ||
    (product.name || '').includes('一年期')
  ) {
    baseTerms = ['一年期'];
  } else {
    baseTerms = ['30年期', '20年期', '15年期', '10年期', '一年期', '躉繳'];
  }

  const currentTerm = product.planTerm ? normalizeTermLabel(product.planTerm) : '';
  if (currentTerm && !baseTerms.includes(currentTerm)) {
    baseTerms = [currentTerm, ...baseTerms];
  }

  return Array.from(new Set(baseTerms.filter(Boolean)));
};

export const parseRateTable = (product: Partial<Insurance>): RateTableRow[] => {
  if (Array.isArray(product.rateTable) && product.rateTable.length > 0) {
    return product.rateTable;
  }
  if (product.rateTableJSON) {
    try {
      const parsed = JSON.parse(product.rateTableJSON);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {
      // ignore JSON parse error
    }
  }
  if ((product.code || '').toUpperCase() === 'XDC' || (product.name || '').includes('醫卡照')) {
    return XDC_RATE_TABLE;
  }
  return [];
};

export const INSURANCE_TYPE_CATEGORIES = [
  { id: 'ALL', label: '全部險種' },
  { id: '壽險', label: '壽險' },
  { id: '癌症險', label: '癌症險' },
  { id: '醫療險', label: '醫療險' },
  { id: '重大傷病險', label: '重大傷病險' },
  { id: '意外傷害險', label: '意外傷害險' },
  { id: '失能長照險', label: '失能長照險' },
  { id: '豁免保費', label: '豁免保費' }
];

export const matchesTypeCategory = (itemType: string = '', categoryId: string): boolean => {
  if (categoryId === 'ALL') return true;
  if (categoryId === '壽險') return itemType.includes('壽險');
  if (categoryId === '癌症險') return itemType.includes('癌');
  if (categoryId === '醫療險') return itemType.includes('醫療') || itemType.includes('實支') || itemType.includes('日額') || itemType.includes('自負額');
  if (categoryId === '重大傷病險') return itemType.includes('重大傷病') || itemType.includes('傷病');
  if (categoryId === '意外傷害險') return itemType.includes('意外') || itemType.includes('傷害');
  if (categoryId === '失能長照險') return itemType.includes('失能') || itemType.includes('長照');
  if (categoryId === '豁免保費') return itemType.includes('豁免');
  return itemType.includes(categoryId);
};

export const calculateProductPremium = (
  product: Partial<Insurance>,
  age: number,
  gender: string,
  coverageStr: string,
  prevCoverageStr?: string,
  prevPremium?: number
): number => {
  const rateTable = parseRateTable(product);
  const isNatural = product.rateType === 'natural' || rateTable.length > 0;

  if (isNatural && rateTable.length > 0) {
    const sorted = [...rateTable].sort((a, b) => a.age - b.age);
    const exact = sorted.find(r => r.age === age);
    const row = exact || sorted.find(r => r.age >= age) || sorted[sorted.length - 1];
    const isMale = gender === '男' || gender === '男性';
    const ratePer10k = isMale ? (row?.male || 30) : (row?.female || 30);
    const numMatch = (coverageStr || '').match(/(\d+(?:\.\d+)?)/);
    const covNum = numMatch ? parseFloat(numMatch[1]) : (product.defaultCoverage || 100);
    return Math.round(covNum * ratePer10k);
  }

  // Plan-based option scaling
  if (product.coverageType === 'plan' || (Array.isArray(product.planOptions) && product.planOptions.length > 0)) {
    const plans = product.planOptions || [];
    const newIdx = plans.indexOf(coverageStr);
    const oldIdx = prevCoverageStr ? plans.indexOf(prevCoverageStr) : plans.indexOf(product.defaultPlan || '');
    const basePrem = prevPremium ?? product.firstYearPremium ?? 3000;
    if (newIdx >= 0 && oldIdx >= 0 && oldIdx !== newIdx) {
      const oldMult = 1 + oldIdx * 0.4;
      const newMult = 1 + newIdx * 0.4;
      return Math.round(basePrem * (newMult / oldMult));
    }
    if (newIdx >= 0 && oldIdx < 0) {
      return Math.round((product.firstYearPremium || 3000) * (1 + newIdx * 0.4));
    }
    return basePrem;
  }

  // Flat-rate proportional scaling if coverage amount changed
  const newMatch = (coverageStr || '').match(/(\d+(?:\.\d+)?)/);
  const oldMatch = (prevCoverageStr || product.planCoverage || (product.defaultCoverage ? `${product.defaultCoverage}` : '')).match(/(\d+(?:\.\d+)?)/);
  const basePrem = prevPremium ?? product.firstYearPremium ?? 2500;
  if (newMatch && oldMatch) {
    const newNum = parseFloat(newMatch[1]);
    const oldNum = parseFloat(oldMatch[1]);
    if (newNum > 0 && oldNum > 0 && basePrem > 0) {
      return Math.round(basePrem * (newNum / oldNum));
    }
  }

  return product.firstYearPremium || 2500;
};

interface Props {
  insurances: Insurance[];
  activeProfile: InsuranceProfile;
  onUpdatePolicy: (id: string, updates: Partial<Insurance>) => Promise<void>;
  onDeletePolicy: (id: string, name: string) => Promise<void> | void;
  onAddPolicy: (policy: Partial<Insurance>) => Promise<void>;
  onLoadBabySample: () => Promise<void>;
  onInspectPolicy?: (policyId: string) => void;
  onOpenUploadModal?: () => void;
}

interface PolicyRowProps {
  policy: Insurance;
  activeProfile: InsuranceProfile;
  frequencyMultiplier: number;
  showProductDesc: boolean;
  onUpdatePolicy: (id: string, updates: Partial<Insurance>) => Promise<void>;
  onInspectPolicy?: (policyId: string) => void;
  onOpenMenu: (policy: Insurance) => void;
  activeMenuId: string | null;
  onCloseMenu: () => void;
  onEditPremiumModal: (policy: Insurance) => void;
  onDeletePolicy: (id: string, name: string) => Promise<void> | void;
}

const PolicyItemRow: React.FC<PolicyRowProps> = ({
  policy,
  activeProfile,
  frequencyMultiplier,
  showProductDesc,
  onUpdatePolicy,
  onInspectPolicy,
  onOpenMenu,
  activeMenuId,
  onCloseMenu,
  onEditPremiumModal,
  onDeletePolicy
}) => {
  const allowedTerms = useMemo(() => getAllowedPaymentTerms(policy), [policy]);
  const currentTerm = normalizeTermLabel(policy.planTerm || allowedTerms[0] || '一年期');
  const isPlanMode = policy.coverageType === 'plan' || (Array.isArray(policy.planOptions) && policy.planOptions.length > 0);
  const planOptions = policy.planOptions && policy.planOptions.length > 0 ? policy.planOptions : [];

  const [localCoverage, setLocalCoverage] = useState<string>(policy.planCoverage || '20 萬');
  const [localPremium, setLocalPremium] = useState<string>(String(policy.firstYearPremium ?? 0));

  useEffect(() => {
    setLocalCoverage(policy.planCoverage || '20 萬');
  }, [policy.planCoverage]);

  useEffect(() => {
    setLocalPremium(String(policy.firstYearPremium ?? 0));
  }, [policy.firstYearPremium]);

  const commitCoverageUpdate = async (nextCoverage: string) => {
    const trimmed = nextCoverage.trim();
    if (!trimmed) {
      setLocalCoverage(policy.planCoverage || '20 萬');
      return;
    }

    const nextPrem = calculateProductPremium(
      policy,
      activeProfile.age,
      activeProfile.gender,
      trimmed,
      policy.planCoverage,
      policy.firstYearPremium
    );

    setLocalCoverage(trimmed);
    setLocalPremium(String(nextPrem));

    await onUpdatePolicy(policy.id, {
      planCoverage: trimmed,
      firstYearPremium: nextPrem
    });
  };

  const handleStepCoverage = async (deltaSign: 1 | -1) => {
    const match = localCoverage.match(/(\d+(?:\.\d+)?)/);
    const currentNum = match ? parseFloat(match[1]) : (policy.defaultCoverage || 20);
    const step = policy.coverageStep && policy.coverageStep > 0
      ? policy.coverageStep
      : (policy.maxCoverage && policy.maxCoverage <= 20 ? 1 : 10);
    const minVal = policy.minCoverage !== undefined ? policy.minCoverage : 1;
    const maxVal = policy.maxCoverage !== undefined ? policy.maxCoverage : 1000;
    const nextNum = Math.max(minVal, Math.min(maxVal, currentNum + deltaSign * step));
    const unitSuffix = localCoverage.includes('萬') ? ' 萬' : (localCoverage.replace(/[\d.\s]/g, '') || ' 萬');
    const nextStr = `${nextNum}${unitSuffix.startsWith(' ') ? unitSuffix : ` ${unitSuffix}`}`.trim();
    await commitCoverageUpdate(nextStr);
  };

  const handleCommitPremium = async () => {
    const parsed = Math.max(0, parseInt(localPremium, 10) || 0);
    setLocalPremium(String(parsed));
    if (parsed !== (policy.firstYearPremium ?? 0)) {
      await onUpdatePolicy(policy.id, { firstYearPremium: parsed });
    }
  };

  const displayPremium = Math.round((Number(localPremium) || 0) * frequencyMultiplier);
  const categoryLabel = policy.policyCategory === 'main' ? '主約' : policy.policyCategory === 'waiver' ? '豁免' : '附約';

  return (
    <div className="p-4 sm:px-6 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors group">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 lg:gap-4 items-center">
        {/* Policy Name & Metadata */}
        <div className="lg:col-span-5 flex items-start lg:items-center justify-between gap-2.5 min-w-0">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => onInspectPolicy ? onInspectPolicy(policy.id) : undefined}
                className="font-bold text-slate-800 dark:text-slate-100 text-sm hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors truncate text-left"
                title={policy.name}
              >
                {policy.name}
              </button>
              {onInspectPolicy && (
                <button
                  type="button"
                  onClick={() => onInspectPolicy(policy.id)}
                  className="p-1.5 min-h-[36px] min-w-[36px] lg:min-h-0 lg:min-w-0 flex items-center justify-center text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg transition-colors shrink-0"
                  title="查看條款原文與理賠額度試算"
                >
                  <ExternalLink size={14} />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
              <span>{categoryLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{policy.type || '保險'}</span>
              {policy.rateType === 'natural' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-600 dark:text-amber-400 font-semibold">自然費率</span>
                </>
              )}
              {policy.isOldPolicy && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>舊保單</span>
                </>
              )}
            </div>
            {showProductDesc && policy.description && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{policy.description}</p>
            )}
          </div>

          {/* Mobile/Tablet Action Menu Trigger */}
          <button
            type="button"
            onClick={() => onOpenMenu(policy)}
            className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors shrink-0"
            aria-label="保單操作選項"
          >
            <MoreHorizontal size={18} />
          </button>
        </div>

        {/* Responsive Controls Grid on Mobile/Tablet, Flat Columns on Desktop */}
        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3 items-center">
          {/* Payment Term (Synced with DB paymentTerms) */}
          <div className="lg:col-span-2 flex flex-col lg:items-center">
            <label className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold mb-1 lg:hidden">繳費年期</label>
            <div className="relative w-full lg:w-32">
              <select
                value={currentTerm}
                disabled={allowedTerms.length <= 1}
                onChange={(e) => onUpdatePolicy(policy.id, { planTerm: e.target.value })}
                className={`w-full border rounded-xl px-2.5 py-2 lg:py-1.5 text-xs font-bold outline-none appearance-none pr-7 text-center transition-colors min-h-[40px] lg:min-h-0 ${
                  allowedTerms.length <= 1
                    ? 'bg-slate-100/80 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-default'
                    : 'bg-slate-50 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 border-slate-200 dark:border-slate-700 focus:border-indigo-500 text-slate-700 dark:text-slate-100 cursor-pointer'
                }`}
              >
                {allowedTerms.map((term) => (
                  <option key={term} value={term}>
                    {term}
                  </option>
                ))}
              </select>
              {allowedTerms.length > 1 && (
                <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              )}
            </div>
          </div>

          {/* Coverage / Plan Level with Stepper or Select */}
          <div className="lg:col-span-2 flex flex-col lg:items-center">
            <label className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold mb-1 lg:hidden">保額 / 計畫別</label>
            {isPlanMode && planOptions.length > 0 ? (
              <div className="relative w-full lg:w-36">
                <select
                  value={planOptions.includes(localCoverage) ? localCoverage : planOptions[0]}
                  onChange={(e) => commitCoverageUpdate(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 hover:bg-white border border-slate-200 dark:border-slate-700 focus:border-indigo-500 rounded-xl px-2.5 py-2 lg:py-1.5 text-xs font-bold text-slate-700 dark:text-slate-100 text-center outline-none appearance-none pr-7 min-h-[40px] lg:min-h-0 cursor-pointer"
                >
                  {planOptions.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
                <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>
            ) : (
              <div className="flex items-center w-full lg:w-40 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus-within:border-indigo-500 focus-within:bg-white dark:focus-within:bg-slate-900 rounded-xl overflow-hidden min-h-[40px] lg:min-h-0">
                <button
                  type="button"
                  onClick={() => handleStepCoverage(-1)}
                  className="px-2.5 py-2 lg:py-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shrink-0"
                  title="減少保額"
                >
                  <Minus size={13} />
                </button>
                <input
                  type="text"
                  value={localCoverage}
                  onChange={(e) => setLocalCoverage(e.target.value)}
                  onBlur={() => commitCoverageUpdate(localCoverage)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.currentTarget.blur();
                    }
                  }}
                  className="w-full bg-transparent px-1 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-100 text-center outline-none tabular-nums min-w-0"
                />
                <button
                  type="button"
                  onClick={() => handleStepCoverage(1)}
                  className="px-2.5 py-2 lg:py-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shrink-0"
                  title="增加保額"
                >
                  <Plus size={13} />
                </button>
              </div>
            )}
          </div>

          {/* First Year Premium */}
          <div className="col-span-2 sm:col-span-1 lg:col-span-2 flex items-center justify-between lg:justify-end gap-1.5 pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
            <label className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold lg:hidden">
              {frequencyMultiplier === 1 ? '首年保費' : '折算期繳'}
            </label>
            <div className="flex items-center gap-1">
              {frequencyMultiplier === 1 ? (
                <input
                  type="number"
                  value={localPremium}
                  onChange={(e) => setLocalPremium(e.target.value)}
                  onBlur={handleCommitPremium}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                  }}
                  className="w-24 bg-transparent hover:bg-slate-100/70 dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-indigo-500 rounded-lg px-2 py-1 text-sm font-black text-slate-800 dark:text-slate-100 text-right outline-none transition-all tabular-nums font-mono"
                />
              ) : (
                <span className="text-sm font-black text-slate-800 dark:text-slate-100 tabular-nums font-mono px-2 py-1">
                  {displayPremium.toLocaleString()}
                </span>
              )}
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">元</span>
            </div>
          </div>

          {/* Desktop Action Menu (•••) */}
          <div className="hidden lg:flex lg:col-span-1 justify-end relative">
            <button
              type="button"
              onClick={() => (activeMenuId === policy.id ? onCloseMenu() : onOpenMenu(policy))}
              className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              aria-label="更多操作"
            >
              <MoreHorizontal size={16} />
            </button>

            {activeMenuId === policy.id && (
              <div className="absolute right-0 top-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-1.5 z-30 text-xs font-bold text-slate-700 dark:text-slate-200 min-w-[156px]">
                {onInspectPolicy && (
                  <button
                    type="button"
                    onClick={() => {
                      onInspectPolicy(policy.id);
                      onCloseMenu();
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center gap-2 font-bold"
                  >
                    <Sparkles size={13} /> 條款與理賠分析
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onEditPremiumModal(policy);
                    onCloseMenu();
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                >
                  <Edit2 size={13} /> 修改保費
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdatePolicy(policy.id, { isOldPolicy: !policy.isOldPolicy });
                    onCloseMenu();
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                >
                  <ShieldCheck size={13} /> {policy.isOldPolicy ? '標為新投保' : '標為舊保單'}
                </button>
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                <button
                  type="button"
                  onClick={() => {
                    onDeletePolicy(policy.id, policy.name);
                    onCloseMenu();
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center gap-2"
                >
                  <Trash2 size={13} /> 刪除項目
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const InsurancePolicyContent: React.FC<Props> = ({
  insurances,
  activeProfile,
  onUpdatePolicy,
  onDeletePolicy,
  onAddPolicy,
  onLoadBabySample,
  onInspectPolicy,
  onOpenUploadModal
}) => {
  const [showOldPolicies, setShowOldPolicies] = useState(false);
  const [showProductDesc, setShowProductDesc] = useState(false);
  const [paymentFrequency, setPaymentFrequency] = useState<'annual' | 'semi-annual' | 'quarterly' | 'monthly'>('annual');
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [mobileSheetPolicy, setMobileSheetPolicy] = useState<Insurance | null>(null);

  // Inline Edit Premium Modal (Replaces window.prompt)
  const [editingPremiumPolicy, setEditingPremiumPolicy] = useState<Insurance | null>(null);
  const [tempPremiumValue, setTempPremiumValue] = useState<string>('');

  // Add policy modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isCustomInputMode, setIsCustomInputMode] = useState(false);
  const [addCategory, setAddCategory] = useState<'main' | 'rider' | 'waiver'>('rider');

  // Categorization filter states in modal
  const [catalogCompanyFilter, setCatalogCompanyFilter] = useState('ALL');
  const [catalogTypeFilter, setCatalogTypeFilter] = useState('ALL');
  const [catalogCategoryFilter, setCatalogCategoryFilter] = useState<'all' | 'main' | 'rider' | 'waiver'>('rider');
  const [selectedCatalogKey, setSelectedCatalogKey] = useState<string>('');
  const [selectedProductTemplate, setSelectedProductTemplate] = useState<Partial<Insurance> | null>(null);

  // Form input fields
  const [newCompany, setNewCompany] = useState('全球人壽');
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newType, setNewType] = useState('醫療險');
  const [newTerm, setNewTerm] = useState('一年期');
  const [newCoverage, setNewCoverage] = useState('計劃3');
  const [newPremium, setNewPremium] = useState<number>(3000);
  const [newLink, setNewLink] = useState('https://www.transglobe.com.tw');
  const [newDesc, setNewDesc] = useState('');

  // Frequency multiplier
  const frequencyMultiplier = {
    'annual': 1,
    'semi-annual': 0.52,
    'quarterly': 0.262,
    'monthly': 0.088
  }[paymentFrequency];

  const frequencyLabel = {
    'annual': '年繳保費',
    'semi-annual': '半年繳保費',
    'quarterly': '季繳保費',
    'monthly': '月繳保費'
  }[paymentFrequency];

  // Deduplicate products strictly from user's saved/scanned insurances in database
  const availableCatalog = useMemo(() => {
    const map = new Map<string, Partial<Insurance>>();

    insurances.forEach(p => {
      const key = getCatalogKey(p);
      if (!key) return;

      const existing = map.get(key);
      if (!existing || (!existing.clauses?.length && p.clauses?.length) || (!existing.rateTable?.length && p.rateTable?.length)) {
        map.set(key, {
          provider: p.provider,
          name: p.name,
          code: p.code,
          type: p.type,
          policyCategory: p.policyCategory || 'rider',
          coveragePeriod: p.coveragePeriod,
          rateType: p.rateType,
          rateUnit: p.rateUnit,
          rateTable: p.rateTable,
          rateTableJSON: p.rateTableJSON,
          termsText: p.termsText,
          rateText: p.rateText,
          clauses: p.clauses,
          clausesJSON: p.clausesJSON,
          planTerm: p.planTerm,
          planCoverage: p.planCoverage,
          paymentTerms: p.paymentTerms,
          defaultPaymentTerm: p.defaultPaymentTerm,
          minCoverage: p.minCoverage,
          maxCoverage: p.maxCoverage,
          coverageStep: p.coverageStep,
          defaultCoverage: p.defaultCoverage,
          coverageType: p.coverageType,
          planOptions: p.planOptions,
          defaultPlan: p.defaultPlan,
          firstYearPremium: p.firstYearPremium,
          link: p.link,
          description: p.description,
          waitingPeriodNote: p.waitingPeriodNote
        });
      }
    });

    return Array.from(map.values());
  }, [insurances]);

  const allCompanies = useMemo(() => {
    return Array.from(
      new Set(
        availableCatalog.map(p => p.provider || '').filter(Boolean)
      )
    );
  }, [availableCatalog]);

  React.useEffect(() => {
    if (catalogCompanyFilter !== 'ALL' && allCompanies.length > 0 && !allCompanies.includes(catalogCompanyFilter)) {
      setCatalogCompanyFilter('ALL');
    }
  }, [allCompanies, catalogCompanyFilter]);

  const filteredCatalog = useMemo(() => {
    return availableCatalog.filter(p => {
      if (catalogCompanyFilter !== 'ALL' && p.provider !== catalogCompanyFilter) return false;
      if (catalogCategoryFilter !== 'all' && p.policyCategory !== catalogCategoryFilter) return false;
      if (!matchesTypeCategory(p.type, catalogTypeFilter)) return false;
      return true;
    });
  }, [availableCatalog, catalogCompanyFilter, catalogCategoryFilter, catalogTypeFilter]);

  const profilePolicies = insurances.filter(ins => {
    if (ins.targetPerson) {
      return ins.targetPerson === activeProfile.name || ins.targetPersonId === activeProfile.id;
    }
    return activeProfile.name === '本人' || activeProfile.relationship === 'self';
  });

  const visiblePolicies = profilePolicies.filter(ins => {
    if (!showOldPolicies && ins.isOldPolicy) return false;
    return true;
  });

  const companies = Array.from(new Set(visiblePolicies.map(i => i.provider || '全球人壽')));

  const modalAllowedTerms = useMemo(() => {
    if (selectedProductTemplate) {
      return getAllowedPaymentTerms(selectedProductTemplate);
    }
    return ['一年期', '30年期', '20年期', '15年期', '10年期', '5年期', '躉繳'];
  }, [selectedProductTemplate]);

  const applySelectedProduct = (product: Partial<Insurance>) => {
    setSelectedProductTemplate(product);
    setNewCompany(product.provider || '全球人壽');
    setNewCode(product.code || '');
    setNewName(product.name || '');
    setNewType(product.type || '醫療險');

    const allowed = getAllowedPaymentTerms(product);
    const preferredTerm = normalizeTermLabel(product.defaultPaymentTerm || product.planTerm);
    const term = allowed.includes(preferredTerm) ? preferredTerm : (allowed[0] || '一年期');
    setNewTerm(term);

    const cov = product.defaultCoverage
      ? `${product.defaultCoverage} 萬`
      : (product.defaultPlan || product.planCoverage || (product.policyCategory === 'main' ? '20 萬' : '100 萬'));
    setNewCoverage(cov);

    const prem = calculateProductPremium(product, activeProfile.age, activeProfile.gender, cov);
    setNewPremium(prem);

    setNewLink(product.link || 'https://www.transglobe.com.tw');
    setNewDesc(product.description || '');
  };

  const handleOpenAdd = (category: 'main' | 'rider' | 'waiver', company: string = '') => {
    setAddCategory(category);
    setCatalogCategoryFilter(category);

    const targetComp = company && allCompanies.includes(company) ? company : 'ALL';
    setCatalogCompanyFilter(targetComp);
    setCatalogTypeFilter('ALL');

    if (availableCatalog.length === 0) {
      setIsCustomInputMode(true);
      setSelectedCatalogKey('');
      setSelectedProductTemplate(null);
      setNewCompany(company || '全球人壽');
      setNewName('');
      setNewCode('');
      setNewType(category === 'waiver' ? '豁免保費' : '醫療險');
      setNewTerm(category === 'main' ? '30年期' : '一年期');
      setNewCoverage(category === 'main' ? '20 萬' : '100 萬');
      setNewPremium(2500);
      setNewDesc('');
      setIsAddModalOpen(true);
      return;
    }

    setIsCustomInputMode(false);

    const initialMatches = availableCatalog.filter(p =>
      (targetComp === 'ALL' || p.provider === targetComp) &&
      (p.policyCategory === category)
    );

    if (initialMatches.length > 0) {
      const first = initialMatches[0];
      const key = getCatalogKey(first);
      setSelectedCatalogKey(key);
      applySelectedProduct(first);
    } else {
      setSelectedCatalogKey('');
      setSelectedProductTemplate(null);
      setNewCompany(company || (allCompanies[0] || '全球人壽'));
      setNewName('');
      setNewCode('');
      setNewType(category === 'waiver' ? '豁免保費' : '醫療險');
      setNewTerm(category === 'main' ? '30年期' : '一年期');
      setNewCoverage(category === 'main' ? '20 萬' : '100 萬');
      setNewPremium(2500);
      setNewDesc('');
    }

    setIsAddModalOpen(true);
  };

  const handleSelectCatalogProduct = (key: string) => {
    setSelectedCatalogKey(key);
    if (!key) {
      setSelectedProductTemplate(null);
      return;
    }
    const found = availableCatalog.find(p => getCatalogKey(p) === key);
    if (found) {
      applySelectedProduct(found);
    }
  };

  const handleCoverageChange = (val: string) => {
    setNewCoverage(val);
    if (selectedProductTemplate) {
      const updatedPrem = calculateProductPremium(selectedProductTemplate, activeProfile.age, activeProfile.gender, val);
      setNewPremium(updatedPrem);
    }
  };

  const handleSaveNewPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    let codeToUse = newCode.trim();
    if (!codeToUse) {
      const match = newName.match(/\(([A-Za-z0-9]+)\)/);
      if (match) codeToUse = match[1];
    }

    const fullName = codeToUse && !newName.includes(`(${codeToUse})`) ? `${newName} (${codeToUse})` : newName;

    await onAddPolicy({
      ...selectedProductTemplate,
      name: fullName,
      code: codeToUse || 'POL',
      provider: newCompany,
      type: newType,
      policyCategory: addCategory,
      planTerm: normalizeTermLabel(newTerm),
      planCoverage: newCoverage,
      firstYearPremium: Number(newPremium) || 0,
      link: newLink,
      description: newDesc,
      targetPerson: activeProfile.name,
      targetPersonId: activeProfile.id
    });

    setIsAddModalOpen(false);
  };

  const grandTotalAnnual = visiblePolicies.reduce((sum, p) => sum + (p.firstYearPremium || 0), 0);
  const grandTotalAdjusted = Math.round(grandTotalAnnual * frequencyMultiplier);

  return (
    <div className="space-y-6">
      {/* Top Header & Checkbox Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h3 className="text-xl font-black text-slate-800 dark:text-slate-100 tracking-tight">保單明細與試算</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            調整年期或保額將自動重算自然費率與保費總額
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          <label className="flex items-center gap-2 cursor-pointer text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300 select-none min-h-[36px]">
            <input
              type="checkbox"
              checked={showOldPolicies}
              onChange={e => setShowOldPolicies(e.target.checked)}
              className="w-4 h-4 rounded text-indigo-600 border-slate-300 focus:ring-indigo-500"
            />
            <span>顯示舊保單</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300 select-none min-h-[36px]">
            <input
              type="checkbox"
              checked={showProductDesc}
              onChange={e => setShowProductDesc(e.target.checked)}
              className="w-4 h-4 rounded text-indigo-600 border-slate-300 focus:ring-indigo-500"
            />
            <span>顯示商品說明</span>
          </label>
          <div className="relative">
            <select
              value={paymentFrequency}
              onChange={e => setPaymentFrequency(e.target.value as any)}
              className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-slate-300 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-100 outline-none pr-8 appearance-none shadow-2xs cursor-pointer"
            >
              <option value="annual">年繳保費</option>
              <option value="semi-annual">半年繳保費</option>
              <option value="quarterly">季繳保費</option>
              <option value="monthly">月繳保費</option>
            </select>
            <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Empty State */}
      {visiblePolicies.length === 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-8 sm:p-10 text-center space-y-4">
          <div className="w-14 h-14 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 rounded-2xl flex items-center justify-center mx-auto">
            <ShieldCheck size={28} />
          </div>
          <div>
            <h4 className="text-lg font-black text-slate-800 dark:text-slate-100">目前「{activeProfile.name}」尚無保單規劃</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              可從資料庫選擇已匯入商品，或透過 AI 上傳條款與費率表快速建檔。
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {onOpenUploadModal && (
              <button
                type="button"
                onClick={onOpenUploadModal}
                className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl shadow-sm transition-all active:scale-95"
              >
                <Sparkles size={16} /> AI 上傳條款與費率
              </button>
            )}
            <button
              type="button"
              onClick={() => handleOpenAdd('main')}
              className="flex items-center gap-2 px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-sm rounded-xl transition-all"
            >
              <Plus size={16} /> 新增主約 / 附約
            </button>
            <button
              type="button"
              onClick={onLoadBabySample}
              className="flex items-center gap-2 px-4 py-2.5 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-xs rounded-xl transition-all"
            >
              載入推薦範例專案
            </button>
          </div>
        </div>
      )}

      {/* Insurance Company Cards */}
      {companies.map(company => {
        const companyPolicies = visiblePolicies.filter(p => (p.provider || '全球人壽') === company);
        const companyAnnualTotal = companyPolicies.reduce((sum, p) => sum + (p.firstYearPremium || 0), 0);
        const adjustedTotal = Math.round(companyAnnualTotal * frequencyMultiplier);

        return (
          <div key={company} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs transition-all">
            {/* Company Card Header */}
            <div className="p-4 sm:px-6 bg-slate-50/70 dark:bg-slate-800/50 border-b border-slate-200/70 dark:border-slate-800 rounded-t-2xl grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
              <div className="lg:col-span-5 flex items-center justify-between lg:justify-start gap-2">
                <span className="font-black text-slate-800 dark:text-slate-100 text-base">{company}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                  · {companyPolicies.length} 項
                </span>
              </div>
              <div className="hidden lg:grid lg:col-span-7 grid-cols-7 gap-3 text-xs font-bold text-slate-400">
                <div className="col-span-2 text-center">繳費年期</div>
                <div className="col-span-2 text-center">保額 / 計畫別</div>
                <div className="col-span-2 text-right pr-2">首年保費</div>
                <div className="col-span-1"></div>
              </div>
            </div>

            {/* Policy Items List */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {companyPolicies.map((policy) => (
                <PolicyItemRow
                  key={policy.id}
                  policy={policy}
                  activeProfile={activeProfile}
                  frequencyMultiplier={frequencyMultiplier}
                  showProductDesc={showProductDesc}
                  onUpdatePolicy={onUpdatePolicy}
                  onInspectPolicy={onInspectPolicy}
                  onOpenMenu={(pol) => {
                    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                      setMobileSheetPolicy(pol);
                    } else {
                      setActiveMenuId(pol.id);
                    }
                  }}
                  activeMenuId={activeMenuId}
                  onCloseMenu={() => setActiveMenuId(null)}
                  onEditPremiumModal={(pol) => {
                    setEditingPremiumPolicy(pol);
                    setTempPremiumValue(String(pol.firstYearPremium ?? 0));
                  }}
                  onDeletePolicy={onDeletePolicy}
                />
              ))}
            </div>

            {/* Card Footer Actions & Total */}
            <div className="p-4 sm:px-6 bg-slate-50/40 dark:bg-slate-800/30 border-t border-slate-100 dark:border-slate-800 rounded-b-2xl flex flex-wrap justify-between items-center gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenAdd('rider', company)}
                  className="px-4 py-2 border border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-xl text-xs font-bold transition-all bg-white dark:bg-slate-900 active:scale-95"
                >
                  + 新增附約
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenAdd('waiver', company)}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl text-xs font-bold transition-all bg-white dark:bg-slate-900 active:scale-95"
                >
                  + 新增豁免
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenAdd('main', company)}
                  className="px-3 py-2 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 text-xs font-bold transition-colors"
                >
                  + 新增主約
                </button>
                {onOpenUploadModal && (
                  <button
                    type="button"
                    onClick={onOpenUploadModal}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800 hover:bg-amber-100 rounded-xl text-xs font-bold transition-all"
                  >
                    <Sparkles size={13} />
                    <span>AI 匯入新商品</span>
                  </button>
                )}
              </div>

              <div className="flex items-baseline gap-2.5 ml-auto">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{frequencyLabel}</span>
                <span className="text-xl font-black text-slate-900 dark:text-white tracking-tight tabular-nums font-mono">
                  {adjustedTotal.toLocaleString()}
                </span>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">元</span>
              </div>
            </div>
          </div>
        );
      })}

      {/* Cross-Company Grand Total Strip when multiple companies or policies exist */}
      {visiblePolicies.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-slate-900 dark:bg-slate-800 text-white rounded-2xl">
          <div className="text-xs font-medium text-slate-300 flex items-center gap-2">
            <span className="font-bold text-white">{activeProfile.name}</span>
            <span aria-hidden="true">·</span>
            <span>共 {visiblePolicies.length} 項保障</span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xs text-slate-300 font-bold">總計{frequencyLabel}</span>
            <span className="text-xl font-black tabular-nums font-mono">${grandTotalAdjusted.toLocaleString()}</span>
            <span className="text-xs text-slate-300">元</span>
          </div>
        </div>
      )}

      {/* Mobile/Tablet Bottom Sheet Action Drawer (44px+ Touch Targets) */}
      {mobileSheetPolicy && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-[90] flex items-end justify-center animate-in fade-in"
          onClick={() => setMobileSheetPolicy(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-t-3xl p-5 pb-8 space-y-2 shadow-2xl border-t border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3" />
            <div className="px-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <p className="text-sm font-black text-slate-800 dark:text-slate-100 truncate">{mobileSheetPolicy.name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {mobileSheetPolicy.provider} · {mobileSheetPolicy.planTerm || '一年期'} · {mobileSheetPolicy.planCoverage}
              </p>
            </div>
            {onInspectPolicy && (
              <button
                type="button"
                onClick={() => {
                  onInspectPolicy(mobileSheetPolicy.id);
                  setMobileSheetPolicy(null);
                }}
                className="w-full min-h-[48px] px-4 rounded-xl text-left font-bold text-sm text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 flex items-center gap-3"
              >
                <Sparkles size={18} /> 條款與理賠額度分析
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setEditingPremiumPolicy(mobileSheetPolicy);
                setTempPremiumValue(String(mobileSheetPolicy.firstYearPremium ?? 0));
                setMobileSheetPolicy(null);
              }}
              className="w-full min-h-[48px] px-4 rounded-xl text-left font-bold text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-3"
            >
              <Edit2 size={18} /> 修改首年保費金額
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdatePolicy(mobileSheetPolicy.id, { isOldPolicy: !mobileSheetPolicy.isOldPolicy });
                setMobileSheetPolicy(null);
              }}
              className="w-full min-h-[48px] px-4 rounded-xl text-left font-bold text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-3"
            >
              <ShieldCheck size={18} /> {mobileSheetPolicy.isOldPolicy ? '標記為新投保' : '標記為舊保單'}
            </button>
            <button
              type="button"
              onClick={() => {
                const target = mobileSheetPolicy;
                setMobileSheetPolicy(null);
                onDeletePolicy(target.id, target.name);
              }}
              className="w-full min-h-[48px] px-4 rounded-xl text-left font-bold text-sm text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-3"
            >
              <Trash2 size={18} /> 刪除此保險項目
            </button>
            <button
              type="button"
              onClick={() => setMobileSheetPolicy(null)}
              className="w-full min-h-[44px] mt-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl font-bold text-sm"
            >
              取消
            </button>
          </div>
        </div>
      )}

      {/* Inline Edit Premium Modal (Replaces window.prompt) */}
      {editingPremiumPolicy && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-[95] flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-black text-slate-800 dark:text-slate-100">修改首年保費</h4>
              <button
                type="button"
                onClick={() => setEditingPremiumPolicy(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{editingPremiumPolicy.name}</p>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">首年年繳保費 (元)</label>
              <input
                type="number"
                autoFocus
                value={tempPremiumValue}
                onChange={(e) => setTempPremiumValue(e.target.value)}
                onKeyDown={async (e) => {
                  if (e.key === 'Enter') {
                    await onUpdatePolicy(editingPremiumPolicy.id, { firstYearPremium: parseInt(tempPremiumValue, 10) || 0 });
                    setEditingPremiumPolicy(null);
                  }
                }}
                className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500 text-base font-black font-mono tabular-nums text-slate-800 dark:text-slate-100"
              />
            </div>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEditingPremiumPolicy(null)}
                className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl font-bold text-xs"
              >
                取消
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onUpdatePolicy(editingPremiumPolicy.id, { firstYearPremium: parseInt(tempPremiumValue, 10) || 0 });
                  setEditingPremiumPolicy(null);
                }}
                className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs"
              >
                儲存更新
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add New Policy Modal (Database Picker with Category Filters & Custom Entry) */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 max-w-xl w-full shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 my-8 max-h-[92vh] overflow-y-auto">
            {/* Modal Title */}
            <div className="flex justify-between items-center pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 rounded-xl">
                  <Database size={18} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-800 dark:text-slate-100">
                    新增 {addCategory === 'main' ? '主約' : addCategory === 'waiver' ? '豁免保費' : '附約'} 保單項目
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    可直接自資料庫挑選已匯入商品，或手動填寫自訂商品
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Mode Switch Tabs */}
            <div className="flex p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl text-xs font-black">
              <button
                type="button"
                onClick={() => setIsCustomInputMode(false)}
                className={`flex-1 py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                  !isCustomInputMode
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs font-black'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-bold'
                }`}
              >
                <Database size={13} />
                <span>從資料庫選擇 ({availableCatalog.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsCustomInputMode(true);
                  setSelectedCatalogKey('');
                  setSelectedProductTemplate(null);
                }}
                className={`flex-1 py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                  isCustomInputMode
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs font-black'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-bold'
                }`}
              >
                <Edit2 size={13} />
                <span>手動輸入自訂</span>
              </button>
            </div>

            {/* Database Product Picker & Classifications */}
            {!isCustomInputMode && (
              availableCatalog.length === 0 ? (
                <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 text-center space-y-2">
                  <div className="flex items-center justify-center gap-1.5 text-slate-800 dark:text-slate-100 font-black text-sm">
                    <Info size={16} className="text-indigo-500" />
                    <span>目前資料庫尚無已匯入商品</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    您可以先透過「AI 上傳條款與費率」建立商品庫，或直接切換為手動輸入。
                  </p>
                  <div className="pt-2 flex justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsCustomInputMode(true)}
                      className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors"
                    >
                      切換為手動輸入
                    </button>
                    {onOpenUploadModal && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsAddModalOpen(false);
                          onOpenUploadModal();
                        }}
                        className="px-3.5 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-colors"
                      >
                        開啟條款辨識上傳
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-2xl p-3.5 space-y-3">
                  <div className="flex items-center justify-between text-xs font-black text-slate-700 dark:text-slate-200">
                    <div className="flex items-center gap-1.5">
                      <Filter size={13} className="text-indigo-600 dark:text-indigo-400" />
                      <span>商品分類篩選</span>
                    </div>
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      符合：{filteredCatalog.length} 筆
                    </span>
                  </div>

                  {/* Company & Policy Category Filters */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <label className="block mb-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">保險公司分類</label>
                      <select
                        value={catalogCompanyFilter}
                        onChange={(e) => setCatalogCompanyFilter(e.target.value)}
                        className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl outline-none font-bold text-slate-700 dark:text-slate-100"
                      >
                        <option value="ALL">全部保險公司 ({availableCatalog.length})</option>
                        {allCompanies.map(c => (
                          <option key={c} value={c}>
                            {c} ({availableCatalog.filter(p => p.provider === c).length})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block mb-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">保單屬性分類</label>
                      <select
                        value={catalogCategoryFilter}
                        onChange={(e) => setCatalogCategoryFilter(e.target.value as any)}
                        className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl outline-none font-bold text-slate-700 dark:text-slate-100"
                      >
                        <option value="all">全部屬性 (主約/附約/豁免)</option>
                        <option value="main">主約</option>
                        <option value="rider">附約</option>
                        <option value="waiver">豁免保費</option>
                      </select>
                    </div>
                  </div>

                  {/* Insurance Type Filter Buttons */}
                  <div>
                    <label className="block mb-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">險種分類</label>
                    <div className="flex flex-wrap gap-1.5">
                      {INSURANCE_TYPE_CATEGORIES.map(tc => {
                        const isSelected = catalogTypeFilter === tc.id;
                        const count = availableCatalog.filter(p => {
                          if (catalogCompanyFilter !== 'ALL' && p.provider !== catalogCompanyFilter) return false;
                          if (catalogCategoryFilter !== 'all' && p.policyCategory !== catalogCategoryFilter) return false;
                          return matchesTypeCategory(p.type, tc.id);
                        }).length;

                        return (
                          <button
                            key={tc.id}
                            type="button"
                            onClick={() => setCatalogTypeFilter(tc.id)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                              isSelected
                                ? 'bg-indigo-600 text-white'
                                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            {tc.label}
                            {count > 0 && <span className="ml-1 opacity-75 text-[10px]">({count})</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Product Dropdown Selector */}
                  <div className="pt-1">
                    <label className="block mb-1 text-[11px] font-black text-slate-700 dark:text-slate-200 flex items-center justify-between">
                      <span>選擇產品 (選取後自動帶入條款與費率)</span>
                      {selectedProductTemplate && (
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1 text-[10px]">
                          <CheckCircle2 size={11} /> 已成功帶入
                        </span>
                      )}
                    </label>
                    {filteredCatalog.length === 0 ? (
                      <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-center text-xs text-slate-500">
                        無符合目前分類條件的商品，請調整上方篩選條件。
                      </div>
                    ) : (
                      <select
                        value={selectedCatalogKey}
                        onChange={(e) => handleSelectCatalogProduct(e.target.value)}
                        className="w-full p-2.5 bg-white dark:bg-slate-900 border-2 border-indigo-400 rounded-xl outline-none font-bold text-xs text-slate-800 dark:text-slate-100"
                      >
                        <option value="">-- 請選擇資料庫商品 (共 {filteredCatalog.length} 項) --</option>
                        {filteredCatalog.map(p => {
                          const key = getCatalogKey(p);
                          const categoryTag = p.policyCategory === 'main' ? '主約' : p.policyCategory === 'waiver' ? '豁免' : '附約';
                          return (
                            <option key={key} value={key}>
                              [{categoryTag}] {p.provider} | {p.code ? `${p.code} - ` : ''}{p.name} ({p.type})
                            </option>
                          );
                        })}
                      </select>
                    )}
                  </div>

                  {selectedProductTemplate && (
                    <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl text-[11px] text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
                      <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-black">已載入：{selectedProductTemplate.provider} {selectedProductTemplate.name}</span>
                        <div className="text-[10px] text-emerald-700 dark:text-emerald-400 flex flex-wrap gap-x-2 mt-0.5">
                          <span>• {selectedProductTemplate.rateType === 'natural' ? '自然費率 (按年齡調整)' : '平準費率'}</span>
                          <span>• 條款數：{selectedProductTemplate.clauses?.length || 0} 條</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )
            )}

            {/* Editable Policy Form */}
            <form onSubmit={handleSaveNewPolicy} className="space-y-3.5 text-xs font-bold text-slate-700 dark:text-slate-200">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1">保險公司</label>
                  <input
                    type="text"
                    required
                    value={newCompany}
                    onChange={(e) => setNewCompany(e.target.value)}
                    placeholder="如: 全球人壽"
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none font-bold"
                  />
                </div>
                <div>
                  <label className="block mb-1">商品英文簡稱 / 代號</label>
                  <input
                    type="text"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                    placeholder="如: DCF, XDC"
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none font-bold font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block mb-1">保險產品全名</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="如: 醫卡照重大傷病一年期健康保險附約"
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none font-bold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block mb-1">險種</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none font-bold"
                  >
                    <option value="重大傷病險">重大傷病險</option>
                    <option value="實支實付醫療險">實支醫療險</option>
                    <option value="定額日額醫療險">日額醫療險</option>
                    <option value="自負額醫療險">自負額醫療險</option>
                    <option value="意外傷害險">意外險</option>
                    <option value="意外傷害失能險">意外失能險</option>
                    <option value="意外實支實付">意外實支</option>
                    <option value="防癌險">防癌險</option>
                    <option value="定期壽險">壽險</option>
                    <option value="失能長照險">失能險</option>
                    <option value="豁免保費">豁免保費</option>
                  </select>
                </div>

                <div>
                  <label className="block mb-1">繳費年期</label>
                  <select
                    value={newTerm}
                    disabled={modalAllowedTerms.length <= 1}
                    onChange={(e) => setNewTerm(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none font-bold disabled:opacity-80"
                  >
                    {modalAllowedTerms.map((term) => (
                      <option key={term} value={term}>{term}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block mb-1">保額 / 計畫別</label>
                  <input
                    type="text"
                    value={newCoverage}
                    onChange={(e) => handleCoverageChange(e.target.value)}
                    placeholder="如: 100 萬 或 計劃3"
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1">首年年繳保費 (元)</label>
                  <input
                    type="number"
                    required
                    value={newPremium}
                    onChange={(e) => setNewPremium(parseInt(e.target.value, 10) || 0)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none font-bold font-mono tabular-nums"
                  />
                  {selectedProductTemplate?.rateType === 'natural' && (
                    <span className="text-[10px] text-amber-600 dark:text-amber-400 block mt-0.5">
                      * 依 {activeProfile.gender} / {activeProfile.age} 歲與保額自動試算
                    </span>
                  )}
                </div>
                <div>
                  <label className="block mb-1">條款/介紹連結 (選填)</label>
                  <input
                    type="text"
                    value={newLink}
                    onChange={(e) => setNewLink(e.target.value)}
                    placeholder="https://..."
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block mb-1">商品說明 / 備註 (選填)</label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="如: 確診重大傷病一次給付..."
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none font-medium text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-bold"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-black rounded-xl shadow-sm transition-all flex items-center gap-1.5"
                >
                  <Plus size={15} />
                  <span>確認新增</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
