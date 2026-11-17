import React, { useState, useMemo } from 'react';
import { 
  ExternalLink, 
  MoreHorizontal, 
  Plus, 
  ChevronDown, 
  X, 
  Trash2, 
  Sparkles,
  Info,
  Check,
  Edit2,
  Database,
  Layers,
  Filter,
  CheckCircle2,
  BookOpen
} from 'lucide-react';
import { Insurance, InsuranceProfile } from '../types';

export const getCatalogKey = (p: Partial<Insurance>): string => {
  const normCode = (p.code || '').trim().toUpperCase();
  const normName = (p.name || '').trim();
  const normProvider = (p.provider || '').trim();
  return normCode ? `${normProvider}__${normCode}` : `${normProvider}__${normName}`;
};

interface Props {
  insurances: Insurance[];
  activeProfile: InsuranceProfile;
  onUpdatePolicy: (id: string, updates: Partial<Insurance>) => Promise<void>;
  onDeletePolicy: (id: string, name: string) => Promise<void>;
  onAddPolicy: (policy: Partial<Insurance>) => Promise<void>;
  onLoadBabySample: () => Promise<void>;
  onInspectPolicy?: (policyId: string) => void;
  onOpenUploadModal?: () => void;
}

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

export const calculateProductPremium = (product: Partial<Insurance>, age: number, gender: string, coverageStr: string): number => {
  if (product.rateType === 'natural' && product.rateTable && product.rateTable.length > 0) {
    const row = product.rateTable.find(r => r.age === age) || product.rateTable[product.rateTable.length - 1];
    const isMale = gender === '男' || gender === '男性';
    const ratePer10k = isMale ? (row?.male || 30) : (row?.female || 30);
    const numMatch = coverageStr.match(/(\d+)/);
    const covNum = numMatch ? parseInt(numMatch[1], 10) : 100;
    return covNum * ratePer10k;
  }
  return product.firstYearPremium || 2500;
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

    // Only derive from user's actual saved/scanned insurances in database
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

  // Unique companies list strictly from actual products in database
  const allCompanies = useMemo(() => {
    return Array.from(
      new Set(
        availableCatalog.map(p => p.provider || '').filter(Boolean)
      )
    );
  }, [availableCatalog]);

  // Synchronize company filter if current selected company is no longer in database
  React.useEffect(() => {
    if (catalogCompanyFilter !== 'ALL' && allCompanies.length > 0 && !allCompanies.includes(catalogCompanyFilter)) {
      setCatalogCompanyFilter('ALL');
    }
  }, [allCompanies, catalogCompanyFilter]);

  // Filtered catalog products based on modal filters
  const filteredCatalog = useMemo(() => {
    return availableCatalog.filter(p => {
      // Company filter
      if (catalogCompanyFilter !== 'ALL' && p.provider !== catalogCompanyFilter) {
        return false;
      }
      // Policy Category filter (main / rider / waiver)
      if (catalogCategoryFilter !== 'all' && p.policyCategory !== catalogCategoryFilter) {
        return false;
      }
      // Insurance Type filter (壽險、癌症險、醫療險、重大傷病險...)
      if (!matchesTypeCategory(p.type, catalogTypeFilter)) {
        return false;
      }
      return true;
    });
  }, [availableCatalog, catalogCompanyFilter, catalogCategoryFilter, catalogTypeFilter]);

  // Filter policies for current profile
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

  // Group by insurance company
  const companies = Array.from(new Set(visiblePolicies.map(i => i.provider || '全球人壽')));
  if (companies.length === 0 && visiblePolicies.length === 0) {
    companies.push('全球人壽');
  }

  // Apply a selected product template to form fields
  const applySelectedProduct = (product: Partial<Insurance>) => {
    setSelectedProductTemplate(product);
    setNewCompany(product.provider || '全球人壽');
    setNewCode(product.code || '');
    setNewName(product.name || '');
    setNewType(product.type || '醫療險');
    
    const term = product.defaultPaymentTerm || product.planTerm || (product.policyCategory === 'main' ? '30年期' : '一年期');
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
    
    // Check if target company exists in availableCatalog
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
    
    // Find initial matching products in availableCatalog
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

  // Recalculate premium when user updates coverage if product has rateTable
  const handleCoverageChange = (val: string) => {
    setNewCoverage(val);
    if (selectedProductTemplate && selectedProductTemplate.rateType === 'natural' && selectedProductTemplate.rateTable) {
      const updatedPrem = calculateProductPremium(selectedProductTemplate, activeProfile.age, activeProfile.gender, val);
      setNewPremium(updatedPrem);
    }
  };

  const handleSaveNewPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    
    // Automatically extract code from name if DCF or brackets exist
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
      planTerm: newTerm,
      planCoverage: newCoverage,
      firstYearPremium: Number(newPremium) || 0,
      link: newLink,
      description: newDesc,
      targetPerson: activeProfile.name,
      targetPersonId: activeProfile.id
    });

    setIsAddModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Checkbox Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h3 className="text-xl font-black text-slate-800 tracking-tight">保單內容</h3>
        </div>
        <div className="flex flex-wrap items-center gap-6">
          <label className="flex items-center gap-2 cursor-pointer text-sm font-bold text-slate-600 select-none">
            <input 
              type="checkbox" 
              checked={showOldPolicies} 
              onChange={e => setShowOldPolicies(e.target.checked)} 
              className="w-4 h-4 rounded text-amber-500 border-slate-300 focus:ring-amber-400"
            />
            <span>顯示舊保單</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-sm font-bold text-slate-600 select-none">
            <input 
              type="checkbox" 
              checked={showProductDesc} 
              onChange={e => setShowProductDesc(e.target.checked)} 
              className="w-4 h-4 rounded text-amber-500 border-slate-300 focus:ring-amber-400"
            />
            <span>顯示商品說明</span>
          </label>
          <div className="relative">
            <select
              value={paymentFrequency}
              onChange={e => setPaymentFrequency(e.target.value as any)}
              className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-4 py-2 text-sm font-bold text-slate-700 outline-none pr-8 appearance-none shadow-sm cursor-pointer"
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

      {/* Subtitle */}
      <div className="text-xs font-bold text-slate-500 uppercase tracking-widest pl-1">
        新投保
      </div>

      {/* Empty State with Quick Seed button for baby or custom */}
      {visiblePolicies.length === 0 && (
        <div className="bg-white rounded-3xl border-2 border-dashed border-slate-200 p-10 text-center space-y-4 shadow-sm">
          <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto">
            <Sparkles size={32} />
          </div>
          <div>
            <h4 className="text-lg font-black text-slate-800">目前「{activeProfile.name}」尚無保單規劃</h4>
            <p className="text-xs text-slate-400 mt-1">您可以立即載入推薦試算方案，或手動新增主約與附約。</p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              onClick={onLoadBabySample}
              className="flex items-center gap-2 px-6 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-black text-sm rounded-xl shadow-md transition-all active:scale-95"
            >
              <Sparkles size={16} /> 載入新生兒/推薦保險範例 (全球人壽 9 項專案)
            </button>
            <button
              onClick={() => handleOpenAdd('main')}
              className="flex items-center gap-2 px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-xl transition-all"
            >
              <Plus size={16} /> 自訂新增主約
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
          <div key={company} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden transition-all">
            {/* Company Card Header */}
            <div className="p-4 sm:px-6 bg-slate-50/50 border-b border-slate-100 flex flex-wrap justify-between items-center gap-2">
              <div className="flex items-center gap-2">
                <span className="font-black text-slate-800 text-base">{company}</span>
                <ChevronDown size={14} className="text-slate-400" />
              </div>
              <div className="hidden md:grid grid-cols-12 gap-4 text-xs font-bold text-slate-400 w-full max-w-[620px]">
                <div className="col-span-3 text-center">繳費年期</div>
                <div className="col-span-4 text-center">保額/計畫別</div>
                <div className="col-span-4 text-right pr-4">首年保費</div>
                <div className="col-span-1"></div>
              </div>
            </div>

            {/* Policy Items List */}
            <div className="divide-y divide-slate-100">
              {companyPolicies.map((policy) => {
                const calculatedPrem = Math.round((policy.firstYearPremium || 0) * frequencyMultiplier);

                return (
                  <div key={policy.id} className="p-4 sm:px-6 hover:bg-slate-50/70 transition-colors group">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                      {/* Policy Name & External Link */}
                      <div className="md:col-span-5 flex items-center gap-2.5">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-800 text-sm group-hover:text-amber-600 transition-colors truncate">
                              {policy.name}
                            </span>
                            <ChevronDown size={13} className="text-slate-400 shrink-0" />
                          </div>
                          {showProductDesc && policy.description && (
                            <p className="text-xs text-slate-400 mt-1 line-clamp-1">{policy.description}</p>
                          )}
                        </div>
                        <button 
                          type="button"
                          onClick={() => onInspectPolicy ? onInspectPolicy(policy.id) : (policy.link && window.open(policy.link, '_blank'))}
                          className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors shrink-0"
                          title="查看條款與理賠額度分析 (依方案試算)"
                        >
                          <ExternalLink size={14} />
                        </button>
                      </div>

                      {/* Payment Term */}
                      <div className="md:col-span-2 flex flex-col md:items-center">
                        <label className="text-[10px] text-slate-400 font-bold mb-1 md:hidden">繳費年期</label>
                        <select
                          value={policy.planTerm || '一年期'}
                          onChange={(e) => onUpdatePolicy(policy.id, { planTerm: e.target.value })}
                          className="w-full md:w-32 bg-slate-50 hover:bg-white border border-slate-200 focus:border-amber-500 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-700 text-center outline-none cursor-pointer"
                        >
                          <option value="30年期">30年期</option>
                          <option value="20年期">20年期</option>
                          <option value="15年期">15年期</option>
                          <option value="10年期">10年期</option>
                          <option value="一年期">一年期</option>
                          <option value="躉繳">躉繳 (一次繳清)</option>
                        </select>
                      </div>

                      {/* Coverage / Plan Level */}
                      <div className="md:col-span-2 flex flex-col md:items-center">
                        <label className="text-[10px] text-slate-400 font-bold mb-1 md:hidden">保額/計畫別</label>
                        <input
                          type="text"
                          defaultValue={policy.planCoverage || '20 萬'}
                          onBlur={(e) => onUpdatePolicy(policy.id, { planCoverage: e.target.value })}
                          className="w-full md:w-32 bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 focus:border-amber-500 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-700 text-center outline-none transition-all"
                        />
                      </div>

                      {/* First Year Premium */}
                      <div className="md:col-span-2 flex items-center justify-between md:justify-end gap-1">
                        <label className="text-[10px] text-slate-400 font-bold md:hidden">首年保費</label>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            defaultValue={policy.firstYearPremium ?? 0}
                            onBlur={(e) => {
                              const val = parseInt(e.target.value) || 0;
                              onUpdatePolicy(policy.id, { firstYearPremium: val });
                            }}
                            className="w-24 bg-transparent hover:bg-slate-50 focus:bg-white border border-transparent hover:border-slate-200 focus:border-amber-500 rounded-lg px-2 py-1 text-sm font-black text-slate-700 text-right outline-none transition-all"
                          />
                          <span className="text-xs text-slate-500 font-medium">元</span>
                        </div>
                      </div>

                      {/* More Menu (•••) */}
                      <div className="md:col-span-1 flex justify-end relative">
                        <button
                          type="button"
                          onClick={() => setActiveMenuId(activeMenuId === policy.id ? null : policy.id)}
                          className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                          <MoreHorizontal size={16} />
                        </button>

                        {activeMenuId === policy.id && (
                          <div className="absolute right-0 top-8 bg-white border border-slate-100 rounded-xl shadow-xl py-1.5 z-20 text-xs font-bold text-slate-600 min-w-[130px]">
                            {onInspectPolicy && (
                              <button
                                onClick={() => {
                                  onInspectPolicy(policy.id);
                                  setActiveMenuId(null);
                                }}
                                className="w-full px-3 py-1.5 text-left hover:bg-amber-50 text-amber-700 flex items-center gap-2 font-bold"
                              >
                                <Sparkles size={13} /> 條款與理賠分析
                              </button>
                            )}
                            <button
                              onClick={() => {
                                const newP = prompt('修改保費金額：', String(policy.firstYearPremium || ''));
                                if (newP !== null) {
                                  onUpdatePolicy(policy.id, { firstYearPremium: parseInt(newP) || 0 });
                                }
                                setActiveMenuId(null);
                              }}
                              className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2"
                            >
                              <Edit2 size={13} /> 修改保費
                            </button>
                            <button
                              onClick={() => {
                                onUpdatePolicy(policy.id, { isOldPolicy: !policy.isOldPolicy });
                                setActiveMenuId(null);
                              }}
                              className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2"
                            >
                              {policy.isOldPolicy ? '標為新投保' : '標為舊保單'}
                            </button>
                            <button
                              onClick={() => {
                                onDeletePolicy(policy.id, policy.name);
                                setActiveMenuId(null);
                              }}
                              className="w-full px-3 py-1.5 text-left hover:bg-rose-50 text-rose-600 flex items-center gap-2"
                            >
                              <Trash2 size={13} /> 刪除項目
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Card Footer Actions & Total */}
            <div className="p-4 sm:px-6 bg-slate-50/40 border-t border-slate-100 flex flex-wrap justify-between items-center gap-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleOpenAdd('rider', company)}
                  className="px-4 py-2 border-2 border-amber-500 text-amber-600 hover:bg-amber-50 rounded-xl text-xs font-black transition-all bg-white active:scale-95 shadow-sm"
                >
                  + 新增附約
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenAdd('waiver', company)}
                  className="px-4 py-2 border-2 border-amber-500 text-amber-600 hover:bg-amber-50 rounded-xl text-xs font-black transition-all bg-white active:scale-95 shadow-sm"
                >
                  + 新增豁免
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenAdd('main', company)}
                  className="px-3 py-2 text-slate-500 hover:text-slate-800 text-xs font-bold transition-colors"
                >
                  + 新增主約
                </button>
                {onOpenUploadModal && (
                  <button
                    type="button"
                    onClick={onOpenUploadModal}
                    className="px-3 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-700 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shadow-2xs"
                  >
                    <Sparkles size={13} className="text-amber-500" />
                    <span>AI 上傳條款與費率</span>
                  </button>
                )}
              </div>

              {/* Company Total Annual Premium */}
              <div className="flex items-center gap-2 text-slate-700">
                <span className="text-xs font-bold text-slate-500">{frequencyLabel}</span>
                <span className="text-xl sm:text-2xl font-black text-slate-800 font-mono">
                  {adjustedTotal.toLocaleString()}
                </span>
                <span className="text-sm font-bold text-slate-500">元</span>
              </div>
            </div>
          </div>
        );
      })}

      {/* Add Policy Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto animate-in fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-xl w-full shadow-2xl border border-slate-100 space-y-4 my-8 max-h-[92vh] overflow-y-auto">
            
            {/* Modal Title */}
            <div className="flex justify-between items-center pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
                  <Database size={18} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-800">
                    新增 {addCategory === 'main' ? '主約' : addCategory === 'waiver' ? '豁免保費' : '附約'} 保單項目
                  </h3>
                  <p className="text-xs text-slate-400 font-medium">
                    可直接自資料庫/商品庫挑選已讀入之商品，或自訂手動填寫
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setIsAddModalOpen(false)} 
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-50 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Mode Switch Tabs */}
            <div className="flex p-1 bg-slate-100 rounded-2xl text-xs font-black">
              <button
                type="button"
                onClick={() => setIsCustomInputMode(false)}
                className={`flex-1 py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                  !isCustomInputMode 
                    ? 'bg-white text-amber-700 shadow-sm font-black' 
                    : 'text-slate-500 hover:text-slate-800 font-bold'
                }`}
              >
                <Database size={13} className={!isCustomInputMode ? 'text-amber-500' : ''} />
                <span>從資料庫選擇商品 ({availableCatalog.length})</span>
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
                    ? 'bg-white text-amber-700 shadow-sm font-black' 
                    : 'text-slate-500 hover:text-slate-800 font-bold'
                }`}
              >
                <Edit2 size={13} className={isCustomInputMode ? 'text-amber-500' : ''} />
                <span>手動輸入自訂商品</span>
              </button>
            </div>

            {/* Database Product Picker & Classifications */}
            {!isCustomInputMode && (
              availableCatalog.length === 0 ? (
                <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 text-center space-y-2">
                  <div className="flex items-center justify-center gap-1.5 text-amber-800 font-black text-sm">
                    <Info size={16} />
                    <span>目前資料庫尚無已儲存或匯入之商品</span>
                  </div>
                  <p className="text-xs text-slate-500">
                    您可以透過右上角「條款/費率辨識上傳」匯入保險商品，或直接切換至「手動輸入自訂商品」建立保單。
                  </p>
                  <div className="pt-2 flex justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsCustomInputMode(true)}
                      className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-black shadow-xs transition-colors"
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
                        className="px-3 py-1.5 bg-white border border-amber-300 hover:bg-amber-50 text-amber-800 rounded-xl text-xs font-black transition-colors"
                      >
                        開啟條款辨識上傳
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="bg-amber-50/50 border border-amber-200/80 rounded-2xl p-3.5 space-y-3">
                  <div className="flex items-center justify-between text-xs font-black text-amber-900">
                    <div className="flex items-center gap-1.5">
                      <Filter size={13} className="text-amber-600" />
                      <span>商品分類篩選</span>
                    </div>
                    <span className="text-[11px] font-bold text-amber-700/80">
                      符合商品：{filteredCatalog.length} 筆
                    </span>
                  </div>

                  {/* Company & Policy Category Filters */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <label className="block mb-1 text-[11px] font-bold text-slate-600">保險公司分類</label>
                      <select
                        value={catalogCompanyFilter}
                        onChange={(e) => setCatalogCompanyFilter(e.target.value)}
                        className="w-full p-2 bg-white border border-amber-200 rounded-xl outline-none font-bold text-slate-700 shadow-2xs"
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
                      <label className="block mb-1 text-[11px] font-bold text-slate-600">保單屬性分類</label>
                      <select
                        value={catalogCategoryFilter}
                        onChange={(e) => setCatalogCategoryFilter(e.target.value as any)}
                        className="w-full p-2 bg-white border border-amber-200 rounded-xl outline-none font-bold text-slate-700 shadow-2xs"
                      >
                        <option value="all">全部屬性 (主約/附約/豁免)</option>
                        <option value="main">主約</option>
                        <option value="rider">附約</option>
                        <option value="waiver">豁免保費</option>
                      </select>
                    </div>
                  </div>

                  {/* Insurance Type Chips / Tags */}
                  <div>
                    <label className="block mb-1 text-[11px] font-bold text-slate-600">險種分類 (壽險、癌症險等)</label>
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
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                              isSelected
                                ? 'bg-amber-500 text-white shadow-xs'
                                : 'bg-white border border-amber-200/60 text-slate-600 hover:bg-amber-100/50'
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
                    <label className="block mb-1 text-[11px] font-black text-slate-700 flex items-center justify-between">
                      <span>選擇產品 (選取後自動帶入完整條款與費率)</span>
                      {selectedProductTemplate && (
                        <span className="text-emerald-700 font-bold flex items-center gap-1 text-[10px]">
                          <CheckCircle2 size={11} /> 已成功帶入
                        </span>
                      )}
                    </label>
                    {filteredCatalog.length === 0 ? (
                      <div className="p-3 bg-white border border-amber-200 rounded-xl text-center text-xs text-slate-500">
                        無符合目前分類篩選條件的商品，請切換篩選條件或點選「全部險種」。
                      </div>
                    ) : (
                      <select
                        value={selectedCatalogKey}
                        onChange={(e) => handleSelectCatalogProduct(e.target.value)}
                        className="w-full p-2.5 bg-white border-2 border-amber-400 rounded-xl outline-none font-bold text-xs text-slate-800 shadow-sm focus:ring-2 focus:ring-amber-300"
                      >
                        <option value="">-- 請選擇資料庫商品 (共 {filteredCatalog.length} 項可選) --</option>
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
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-800 flex items-start gap-2">
                      <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-black">已載入：{selectedProductTemplate.provider} {selectedProductTemplate.name}</span>
                        <div className="text-[10px] text-emerald-700 flex flex-wrap gap-x-2 mt-0.5">
                          <span>• 費率類型：{selectedProductTemplate.rateType === 'natural' ? '自然費率 (按年齡調整)' : '平準費率'}</span>
                          <span>• 條款數：{selectedProductTemplate.clauses?.length || 0} 條</span>
                          {selectedProductTemplate.description && (
                            <span className="block w-full text-slate-500 mt-0.5">{selectedProductTemplate.description}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )
            )}

            {/* Editable Policy Form */}
            <form onSubmit={handleSaveNewPolicy} className="space-y-3.5 text-xs font-bold text-slate-700">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1">保險公司</label>
                  <input
                    type="text"
                    required
                    value={newCompany}
                    onChange={(e) => setNewCompany(e.target.value)}
                    placeholder="如: 全球人壽"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold"
                  />
                </div>
                <div>
                  <label className="block mb-1">商品英文簡稱 / 代號</label>
                  <input
                    type="text"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                    placeholder="如: DCF, XDE, XHD"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold font-mono"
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
                  placeholder="如: 醫卡讚重大傷病一年期健康保險附約"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block mb-1">險種</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold"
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
                    onChange={(e) => setNewTerm(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold"
                  >
                    <option value="一年期">一年期</option>
                    <option value="30年期">30年期</option>
                    <option value="20年期">20年期</option>
                    <option value="15年期">15年期</option>
                    <option value="10年期">10年期</option>
                    <option value="5年期">5年期</option>
                    <option value="躉繳">躉繳</option>
                  </select>
                </div>

                <div>
                  <label className="block mb-1">保額 / 計畫別</label>
                  <input
                    type="text"
                    value={newCoverage}
                    onChange={(e) => handleCoverageChange(e.target.value)}
                    placeholder="如: 100 萬 或 計劃3"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1">首年年繳保費 (元)</label>
                  <input
                    type="number"
                    required
                    value={newPremium}
                    onChange={(e) => setNewPremium(parseInt(e.target.value) || 0)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold font-mono"
                  />
                  {selectedProductTemplate?.rateType === 'natural' && (
                    <span className="text-[10px] text-amber-600 block mt-0.5">
                      * 依被保險人 ({activeProfile.gender} / {activeProfile.age}歲) 與保額自動計算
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
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-medium"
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
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-medium text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-slate-500 hover:bg-slate-100 rounded-xl font-bold"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-amber-500 hover:bg-amber-600 active:scale-95 text-white font-black rounded-xl shadow-md transition-all flex items-center gap-1.5"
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
