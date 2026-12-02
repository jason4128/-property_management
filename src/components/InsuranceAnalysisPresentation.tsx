import React, { useState, useMemo } from 'react';
import { 
  Heart, 
  Clock, 
  FileText, 
  Table, 
  Check, 
  AlertTriangle, 
  Settings, 
  ChevronDown, 
  X, 
  ArrowRight,
  ExternalLink,
  ChevronLeft,
  Calendar,
  Layers,
  Sparkles,
  Info,
  Trash2,
  Loader2,
  Search
} from 'lucide-react';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';
import { Insurance, InsuranceProfile, InsuranceClause, RateTableRow, RateType } from '../types';
import { 
  DEFAULT_DCF_CLAUSES, 
  XDC_RATE_TABLE, 
  XDC_CLAUSES, 
  XDC_TERMS_FULL_TEXT, 
  XDC_RATE_FULL_TEXT 
} from '../data/insuranceConstants';

interface Props {
  insurance: Insurance;
  allInsurances: Insurance[];
  profiles: InsuranceProfile[];
  activeProfile?: InsuranceProfile;
  onSelectInsurance: (id: string) => void;
  onBack?: () => void;
  onUpdatePolicy?: (id: string, updates: Partial<Insurance>) => Promise<void>;
  onOpenUploadModal?: () => void;
  onDeletePolicy?: (id: string) => Promise<void> | void;
}

export const InsuranceAnalysisPresentation: React.FC<Props> = ({
  insurance,
  allInsurances,
  profiles,
  activeProfile,
  onSelectInsurance,
  onBack,
  onUpdatePolicy,
  onOpenUploadModal,
  onDeletePolicy
}) => {
  // Sub-tabs: 試算保費 | 理賠項目 | 版本紀錄 | 相關範本及討論
  const [activeTab, setActiveTab] = useState<'calc' | 'claims' | 'versions' | 'templates'>('calc');
  
  // Toggles on 理賠項目 tab
  const [showClaimDesc, setShowClaimDesc] = useState(true); // [✓ 理賠說明]
  const [showClauseTerms, setShowClauseTerms] = useState(true); // [✓ 條款用詞]
  
  // Form input state for premium calculation (試算條件)
  const [selectedProfileId, setSelectedProfileId] = useState<string>(activeProfile?.id || (profiles[0]?.id || ''));
  const [selectedAge, setSelectedAge] = useState<number>(() => {
    if (activeProfile && activeProfile.age !== undefined) return activeProfile.age;
    return 30; // default 30 as in screenshots
  });
  const [selectedGender, setSelectedGender] = useState<'男' | '女'>(() => {
    if (activeProfile && activeProfile.gender) return activeProfile.gender;
    return '女'; // default 女性 in screenshot 1
  });
  const [selectedOccupation, setSelectedOccupation] = useState<string>('不分職等');
  
  const paymentTerms = insurance.paymentTerms && insurance.paymentTerms.length > 0 
    ? insurance.paymentTerms 
    : ['30年期', '20年期', '15年期', '10年期', '一年期'];
  const [selectedTerm, setSelectedTerm] = useState<string>(insurance.defaultPaymentTerm || insurance.planTerm || paymentTerms[0] || '30年期');
  
  // Coverage Mode: amount (保額型) vs plan (計畫別型)
  const hasPlanOptions = Array.isArray(insurance.planOptions) && insurance.planOptions.length > 0;
  const isPlanConfigured = insurance.coverageType === 'plan' || (hasPlanOptions && insurance.minCoverage === undefined);
  const [activeCoverageMode, setActiveCoverageMode] = useState<'amount' | 'plan'>(isPlanConfigured ? 'plan' : 'amount');
  
  // Plan options state
  const availablePlans = hasPlanOptions ? insurance.planOptions! : ['計畫1', '計畫2', '計畫3'];
  const [selectedPlan, setSelectedPlan] = useState<string>(insurance.defaultPlan || availablePlans[0] || '計畫1');

  // Amount limits & default
  const minCov = insurance.minCoverage !== undefined ? insurance.minCoverage : 1;
  const maxCov = insurance.maxCoverage !== undefined ? insurance.maxCoverage : 200;
  const stepCov = insurance.coverageStep !== undefined && insurance.coverageStep > 0 ? insurance.coverageStep : 1;
  const defaultCov = insurance.defaultCoverage !== undefined 
    ? insurance.defaultCoverage 
    : (insurance.planCoverage ? (parseInt(insurance.planCoverage) || 20) : (insurance.minCoverage || 20));
  
  const [coverageAmountWan, setCoverageAmountWan] = useState<number>(defaultCov);
  
  // Chart yearly switch toggle [各年]
  const [showEveryYear, setShowEveryYear] = useState(false);
  
  // Comparison badge toggle
  const [isCompared, setIsCompared] = useState(true);
  
  // Legal Clause Modal state (Screenshot 6)
  const [activeClauseModal, setActiveClauseModal] = useState<InsuranceClause | null>(null);

  // Top Right Action Modals: 條款檢視彈窗 & 費率表檢視彈窗
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [showRateModal, setShowRateModal] = useState(false);
  const [rateModalSearch, setRateModalSearch] = useState<string>('');
  const [termsSearch, setTermsSearch] = useState<string>('');
  const [termsModalTab, setTermsModalTab] = useState<'clauses' | 'fullText'>('clauses');

  // Delete product confirmation modal
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [inlineToast, setInlineToast] = useState<string | null>(null);

  const triggerToast = (msg: string) => {
    setInlineToast(msg);
    setTimeout(() => setInlineToast(null), 2600);
  };

  // Available clauses: fallback to XDC or DCF clauses if policy has no parsed clauses
  const effectiveClauses: InsuranceClause[] = useMemo(() => {
    if (insurance.clauses && insurance.clauses.length > 0) {
      return insurance.clauses;
    }
    if (insurance.clausesJSON) {
      try {
        const parsed = JSON.parse(insurance.clausesJSON);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {}
    }
    if (insurance.code === 'XDC' || insurance.name?.includes('XDC') || insurance.name?.includes('醫卡照')) {
      return XDC_CLAUSES;
    }
    // Default to DCF clauses if matches DCF or fallback
    return DEFAULT_DCF_CLAUSES;
  }, [insurance]);

  // Effective Rate Table:
  const effectiveRateTable: RateTableRow[] = useMemo(() => {
    if (insurance.rateTable && insurance.rateTable.length > 0) {
      return insurance.rateTable;
    }
    if (insurance.rateTableJSON) {
      try {
        const parsed = JSON.parse(insurance.rateTableJSON);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {}
    }
    if (insurance.code === 'XDC' || insurance.name?.includes('XDC') || insurance.name?.includes('醫卡照')) {
      return XDC_RATE_TABLE;
    }
    return [];
  }, [insurance]);

  const isNaturalRate = useMemo(() => {
    if (insurance.rateType === 'natural') return true;
    if (insurance.code === 'XDC' || insurance.name?.includes('XDC') || insurance.name?.includes('醫卡照')) return true;
    if (effectiveRateTable.length > 0) return true;
    return false;
  }, [insurance, effectiveRateTable]);

  // Current per-wan rate for selectedAge & selectedGender
  const currentRatePerWan = useMemo(() => {
    if (isNaturalRate && effectiveRateTable.length > 0) {
      const match = effectiveRateTable.find(r => r.age === selectedAge);
      if (match) {
        return selectedGender === '男' ? match.male : match.female;
      }
      const last = effectiveRateTable[effectiveRateTable.length - 1];
      if (last) return selectedGender === '男' ? last.male : last.female;
    }
    return null;
  }, [isNaturalRate, effectiveRateTable, selectedAge, selectedGender]);

  // Effective Full Terms Text
  const effectiveTermsText = useMemo(() => {
    if (insurance.termsText && insurance.termsText.trim()) return insurance.termsText;
    if (insurance.code === 'XDC' || insurance.name?.includes('XDC') || insurance.name?.includes('醫卡照')) {
      return XDC_TERMS_FULL_TEXT;
    }
    if (effectiveClauses && effectiveClauses.length > 0) {
      return effectiveClauses.map(c => `【${c.articleNo} ${c.clauseTitle}】（${c.friendlyName}）\n${c.originalLegalText || c.conditionNote}\n`).join('\n');
    }
    return '目前無此保險商品之完整條款文字。';
  }, [insurance, effectiveClauses]);

  // Effective Rate Sheet Text
  const effectiveRateText = useMemo(() => {
    if (insurance.rateText && insurance.rateText.trim()) return insurance.rateText;
    if (insurance.code === 'XDC' || insurance.name?.includes('XDC') || insurance.name?.includes('醫卡照')) {
      return XDC_RATE_FULL_TEXT;
    }
    return null;
  }, [insurance]);

  // Handle profile selection
  const handleProfileChange = (pId: string) => {
    setSelectedProfileId(pId);
    const p = profiles.find(item => item.id === pId);
    if (p) {
      setSelectedAge(p.age);
      setSelectedGender(p.gender);
      if (p.occupationClass) setSelectedOccupation(p.occupationClass);
    }
  };

  // Base rate calculation per 萬元 or plan
  const calculatedAnnualPremium = useMemo(() => {
    if (activeCoverageMode === 'plan') {
      const basePrem = insurance.firstYearPremium || 3000;
      const idx = availablePlans.indexOf(selectedPlan);
      const planMultiplier = idx >= 0 ? (1 + idx * 0.4) : 1;
      return Math.round(basePrem * planMultiplier);
    }

    // Natural rate table lookup (e.g. XDC Age 38 Male = 32 元/萬 -> 100 萬 = 3,200 元)
    if (isNaturalRate && currentRatePerWan !== null) {
      return Math.round(currentRatePerWan * coverageAmountWan);
    }

    let ratePerWan = 304; // default base rate for 30 yo female 30-yr
    if (insurance.code === 'DCF') {
      if (selectedAge === 0) ratePerWan = 163;
      else if (selectedAge < 15) ratePerWan = 160 + selectedAge * 4;
      else if (selectedAge <= 30) ratePerWan = 220 + (selectedAge - 15) * 5.6;
      else if (selectedAge <= 45) ratePerWan = 304 + (selectedAge - 30) * 12;
      else ratePerWan = 484 + (selectedAge - 45) * 20;

      // Gender adjustment
      if (selectedGender === '男') ratePerWan = Math.round(ratePerWan * 1.08);

      // Term adjustment
      if (selectedTerm === '20年期') ratePerWan = Math.round(ratePerWan * 1.32);
      else if (selectedTerm === '15年期') ratePerWan = Math.round(ratePerWan * 1.6);
      else if (selectedTerm === '10年期') ratePerWan = Math.round(ratePerWan * 2.15);
    } else {
      // General formula based on firstYearPremium
      const basePrem = insurance.firstYearPremium || 3260;
      const baseCov = defaultCov || 20;
      ratePerWan = basePrem / baseCov;
    }

    return Math.round(ratePerWan * coverageAmountWan);
  }, [insurance, selectedAge, selectedGender, selectedTerm, coverageAmountWan, defaultCov, activeCoverageMode, selectedPlan, availablePlans, isNaturalRate, currentRatePerWan]);

  // Generate 30-year trend data (Age 30 to 59 as in Screenshot 2, or real natural rate progression)
  const trendData = useMemo(() => {
    const startAge = selectedAge;
    const endAge = Math.min(startAge + 29, 80);
    const data: { age: number; premium: number }[] = [];
    
    if (isNaturalRate && effectiveRateTable.length > 0) {
      for (let age = startAge; age <= endAge; age++) {
        const row = effectiveRateTable.find(r => r.age === age);
        const rate = row 
          ? (selectedGender === '男' ? row.male : row.female) 
          : (effectiveRateTable[effectiveRateTable.length - 1]?.[selectedGender === '男' ? 'male' : 'female'] || 0);
        data.push({ age, premium: Math.round(rate * coverageAmountWan) });
      }
      return data;
    }

    const isLevelTerm = insurance.policyCategory === 'main' || selectedTerm.includes('年期');
    
    for (let age = startAge; age <= endAge; age++) {
      if (isLevelTerm) {
        // Level premium for the duration of the term
        data.push({ age, premium: calculatedAnnualPremium });
      } else {
        // One-year renewable rider increases with age
        const multiplier = 1 + Math.max(0, age - startAge) * 0.04;
        data.push({ age, premium: Math.round(calculatedAnnualPremium * multiplier) });
      }
    }
    return data;
  }, [selectedAge, calculatedAnnualPremium, insurance, selectedTerm, isNaturalRate, effectiveRateTable, selectedGender, coverageAmountWan]);

  // Group clauses by Category
  const groupedClauses = useMemo(() => {
    const groups: { [key: string]: { frequency: string; clauses: InsuranceClause[] } } = {
      '因「疾病或意外」導致': { frequency: '每次', clauses: [] },
      '因「重大傷病」導致': { frequency: '終身理賠一次', clauses: [] },
      '因「特定傷病」導致': { frequency: '終身理賠一次', clauses: [] },
      '其他': { frequency: '終身理賠一次', clauses: [] }
    };

    effectiveClauses.forEach(cl => {
      let catName = '其他';
      if (cl.category === '疾病或意外') catName = '因「疾病或意外」導致';
      else if (cl.category === '重大傷病') catName = '因「重大傷病」導致';
      else if (cl.category === '特定傷病') catName = '因「特定傷病」導致';
      else if (cl.category === '身故祝壽') catName = '因「疾病或意外」導致';

      if (!groups[catName]) {
        groups[catName] = { frequency: cl.frequency || '終身理賠一次', clauses: [] };
      }
      groups[catName].clauses.push(cl);
    });

    return groups;
  }, [effectiveClauses]);

  // Calculate dynamic claim amount display based on coverageAmountWan or selectedPlan
  const getDynamicPayoutDisplay = (clause: InsuranceClause) => {
    if (activeCoverageMode === 'plan') {
      const idx = availablePlans.indexOf(selectedPlan);
      const planMultiplier = idx >= 0 ? (1 + idx * 0.4) : 1;
      if (clause.amountDescription && clause.amountDescription.includes('多賠')) {
        const extra = Math.round(20 * (clause.payoutMultiplier || 0.2) * planMultiplier);
        return `多賠 ${extra} 萬 (${selectedPlan})`;
      }
      if (clause.payoutType === 'ratio') {
        if (clause.payoutMultiplier && clause.payoutMultiplier < 0.1) {
          const dailyYuan = Math.round(200000 * clause.payoutMultiplier * planMultiplier);
          return `${dailyYuan.toLocaleString()} 元 (${selectedPlan})`;
        }
        const wan = Math.round(20 * (clause.payoutMultiplier || 1.0) * planMultiplier);
        return `${wan} 萬 (${selectedPlan})`;
      }
      if (clause.payoutType === 'fixed' && clause.fixedAmount) {
        return `${Math.round(clause.fixedAmount * planMultiplier).toLocaleString()} 元 (${selectedPlan})`;
      }
      return `${selectedPlan} 給付`;
    }

    if (clause.amountDescription && clause.amountDescription.includes('多賠')) {
      const extra = Math.round(coverageAmountWan * (clause.payoutMultiplier || 0.2));
      return `多賠 ${extra} 萬`;
    }
    if (clause.payoutType === 'ratio') {
      if (clause.payoutMultiplier && clause.payoutMultiplier < 0.1) {
        // e.g. 0.01 = 1% = 2,000 元 for 20 萬
        const dailyYuan = Math.round(coverageAmountWan * 10000 * clause.payoutMultiplier);
        return `${dailyYuan.toLocaleString()} 元`;
      }
      const wan = Math.round(coverageAmountWan * (clause.payoutMultiplier || 1.0));
      return `${wan} 萬`;
    }
    if (clause.payoutType === 'fixed' && clause.fixedAmount) {
      return `${clause.fixedAmount.toLocaleString()} 元`;
    }
    return `${coverageAmountWan} 萬`;
  };

  // Format dynamic formula note
  const getDynamicFormulaExplanation = (clause: InsuranceClause) => {
    const covStr = activeCoverageMode === 'plan' ? selectedPlan : `${coverageAmountWan} 萬`;
    const extraStr = activeCoverageMode === 'plan' ? `${selectedPlan} 額外給付` : `${Math.round(coverageAmountWan * 0.2)} 萬`;
    if (clause.formulaExplanation) {
      return clause.formulaExplanation
        .replace('{coverage}', covStr)
        .replace('{coverage * 0.2}', extraStr);
    }
    if (clause.conditionNote) {
      return clause.conditionNote
        .replace('{coverage}', covStr)
        .replace('{coverage * 0.2}', extraStr);
    }
    return '';
  };

  return (
    <div className="bg-slate-50/50 dark:bg-slate-950/60 min-h-screen pb-20 rounded-2xl">
      {inlineToast && (
        <div className="fixed bottom-24 md:bottom-6 right-4 sm:right-6 z-50 bg-slate-900 dark:bg-indigo-600 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-xl border border-slate-700/60 animate-in fade-in">
          {inlineToast}
        </div>
      )}
      {/* Top Header / Policy Selector Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30 shadow-xs rounded-t-2xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onBack && (
              <button 
                onClick={onBack}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                title="返回保單規劃"
              >
                <ChevronLeft size={20} />
              </button>
            )}
            
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-widest hidden sm:inline">商品檢視</span>
              <div className="relative">
                <select
                  value={insurance.id}
                  onChange={(e) => onSelectInsurance(e.target.value)}
                  className="bg-transparent hover:bg-slate-50 dark:hover:bg-slate-800 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-amber-500 rounded-xl px-2.5 py-1 text-sm sm:text-base font-black text-slate-800 dark:text-slate-100 outline-none cursor-pointer pr-7 max-w-[260px] sm:max-w-md truncate"
                >
                  {allInsurances.map(ins => (
                    <option key={ins.id} value={ins.id} className="dark:bg-slate-900">
                      {ins.provider} {ins.name} {ins.code ? `(${ins.code})` : ''}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenUploadModal && (
              <button
                onClick={onOpenUploadModal}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 transition-all shadow-xs"
              >
                <Sparkles size={14} className="text-amber-500" />
                <span>AI 上傳條款與費率</span>
              </button>
            )}

            <button
              onClick={() => setIsCompared(!isCompared)}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                isCompared 
                  ? 'bg-amber-500 text-white border-amber-500 shadow-xs' 
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Check size={14} />
              <span>{isCompared ? '已加入比較' : '加入比較'}</span>
            </button>

            {onDeletePolicy && (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-all shadow-xs"
                title="刪除此保險商品"
              >
                <Trash2 size={13} />
                <span>刪除商品</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12 space-y-6">
        {/* Main Header Card */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-6">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-slate-100 tracking-tight">
                {insurance.provider} {insurance.name} {insurance.code && !insurance.name.includes(insurance.code) ? `(${insurance.code})` : ''}
              </h1>
              
              {/* Clean metadata separated by middot */}
              <div className="flex flex-wrap items-center gap-2.5 mt-3 text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium">
                <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-bold">
                  <Heart size={14} className="text-slate-400" />
                  {insurance.policyCategory === 'rider' ? '附約保險' : insurance.policyCategory === 'waiver' ? '豁免附約' : '主約保險'}
                </span>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-bold">
                  <Clock size={14} className="text-slate-400" />
                  {insurance.coveragePeriod === 'term' ? '定期保險' : '終身保險'}
                </span>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <span className="text-slate-600 dark:text-slate-300 font-bold">
                  {isNaturalRate ? '自然費率 (隨年齡調整)' : '平準費率'}
                </span>
              </div>
            </div>

            {/* Document Action Buttons: [DM] [條款] [費率] [刪除商品] */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (insurance.dmUrl || insurance.link) {
                    window.open(insurance.dmUrl || insurance.link, '_blank', 'noopener,noreferrer');
                  } else {
                    triggerToast('此商品尚未設定官方 DM 或介紹連結');
                  }
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 shadow-2xs transition-all cursor-pointer whitespace-nowrap"
                title="查看商品 DM 介紹"
              >
                <FileText size={14} className="text-slate-400" />
                <span>DM</span>
              </button>
              
              <button
                type="button"
                onClick={() => setShowTermsModal(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white hover:bg-amber-50 hover:text-amber-700 hover:border-amber-300 border border-slate-200 shadow-2xs transition-all cursor-pointer"
                title="點擊檢視保單條款原文與給付說明"
              >
                <FileText size={14} className="text-amber-500" />
                <span>條款</span>
              </button>

              <button
                type="button"
                onClick={() => setShowRateModal(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-300 border border-slate-200 shadow-2xs transition-all cursor-pointer"
                title="點擊檢視各年齡男女費率表"
              >
                <Table size={14} className="text-indigo-500" />
                <span>費率</span>
              </button>

              {onDeletePolicy && (
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 shadow-2xs transition-all ml-1 cursor-pointer"
                  title="刪除此商品"
                >
                  <Trash2 size={14} />
                  <span>刪除商品</span>
                </button>
              )}
            </div>
          </div>

          {/* Sub Navigation Tabs */}
          <div className="flex border-b border-slate-100 -mx-6 sm:-mx-8 px-6 sm:px-8 overflow-x-auto custom-scrollbar">
            <button
              onClick={() => setActiveTab('calc')}
              className={`py-3.5 px-5 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${
                activeTab === 'calc'
                  ? 'border-amber-500 text-amber-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              試算保費
            </button>
            <button
              onClick={() => setActiveTab('claims')}
              className={`py-3.5 px-5 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${
                activeTab === 'claims'
                  ? 'border-amber-500 text-amber-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              理賠項目
            </button>
            <button
              onClick={() => setActiveTab('versions')}
              className={`py-3.5 px-5 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${
                activeTab === 'versions'
                  ? 'border-amber-500 text-amber-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              版本紀錄
            </button>
            <button
              onClick={() => setActiveTab('templates')}
              className={`py-3.5 px-5 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${
                activeTab === 'templates'
                  ? 'border-amber-500 text-amber-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              相關範本及討論
            </button>
          </div>
        </div>

        {/* TAB 1: 試算保費 (Exact match to Screenshot 1 & 2) */}
        {activeTab === 'calc' && (
          <div className="space-y-8 animate-in fade-in duration-200">
            {/* Calculation Controls Card */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs space-y-8">
              <h2 className="text-lg font-black text-slate-800 tracking-tight">試算保費</h2>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
                {/* Left Column: 帶入保戶條件, 年齡, 性別, 職等 */}
                <div className="space-y-6">
                  {/* 帶入保戶條件 */}
                  <div>
                    <label className="text-xs font-bold text-slate-600 mb-2 flex items-center gap-1.5">
                      <span>帶入保戶條件</span>
                      <Settings size={13} className="text-slate-400" />
                    </label>
                    <div className="relative">
                      <select
                        value={selectedProfileId}
                        onChange={(e) => handleProfileChange(e.target.value)}
                        className="w-full bg-white hover:bg-slate-50 border border-slate-200 focus:border-amber-500 rounded-xl px-4 py-2.5 text-sm font-bold text-slate-700 outline-none cursor-pointer appearance-none transition-all shadow-2xs"
                      >
                        <option value="">選擇被保險人</option>
                        {profiles.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.relationship === 'self' ? '本人' : p.relationship === 'spouse' ? '配偶' : p.relationship === 'child' ? '子女' : '其他'} / {p.age}歲)
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={16} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    </div>
                  </div>

                  {/* 年齡 & 性別 */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-bold text-slate-600 mb-2 flex items-center gap-1">
                        <span>年齡 (0 ~ 65 歲)</span>
                        <Calendar size={13} className="text-slate-400" />
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={65}
                        value={selectedAge}
                        onChange={(e) => setSelectedAge(Math.min(65, Math.max(0, parseInt(e.target.value) || 0)))}
                        className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 focus:border-amber-500 rounded-xl px-4 py-2.5 text-sm font-bold text-slate-700 outline-none transition-all shadow-2xs"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-600 mb-2 block">性別</label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedGender('男')}
                          className={`py-2 px-4 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                            selectedGender === '男'
                              ? 'border-amber-500 bg-amber-50 text-amber-700 shadow-2xs'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <span className={`w-3 h-3 rounded-full border flex items-center justify-center ${selectedGender === '男' ? 'border-amber-500 bg-amber-500' : 'border-slate-300'}`}>
                            {selectedGender === '男' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </span>
                          男
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedGender('女')}
                          className={`py-2 px-4 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                            selectedGender === '女'
                              ? 'border-amber-500 bg-amber-50 text-amber-700 shadow-2xs'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <span className={`w-3 h-3 rounded-full border flex items-center justify-center ${selectedGender === '女' ? 'border-amber-500 bg-amber-500' : 'border-slate-300'}`}>
                            {selectedGender === '女' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </span>
                          女性
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* 職等 */}
                  <div>
                    <label className="text-xs font-bold text-slate-600 mb-2 flex items-center gap-1">
                      <span>職等</span>
                      <Info size={13} className="text-slate-400" />
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={selectedOccupation}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-500 outline-none cursor-default"
                    />
                  </div>
                </div>

                {/* Right Column: 繳費年期, 投保金額, 年繳保費 */}
                <div className="space-y-6 flex flex-col justify-between">
                  <div className="space-y-6">
                    {/* 繳費年期 */}
                    <div>
                      <label className="text-xs font-bold text-slate-600 mb-2 block">繳費年期</label>
                      <div className="relative">
                        <select
                          value={selectedTerm}
                          onChange={(e) => setSelectedTerm(e.target.value)}
                          className="w-full bg-white hover:bg-slate-50 border border-slate-200 focus:border-amber-500 rounded-xl px-4 py-2.5 text-sm font-bold text-slate-700 outline-none cursor-pointer appearance-none transition-all shadow-2xs"
                        >
                          {paymentTerms.map(t => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                        <ChevronDown size={16} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                      </div>
                    </div>

                    {/* 投保金額 (保額型 vs 計畫型) */}
                    {activeCoverageMode !== 'plan' ? (
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-xs font-bold text-slate-600 block">
                            投保金額 ({minCov} ~ {maxCov} 萬)
                          </label>
                          {hasPlanOptions && (
                            <button
                              type="button"
                              onClick={() => setActiveCoverageMode('plan')}
                              className="text-[11px] font-bold text-amber-600 hover:text-amber-700 underline"
                            >
                              切換為計畫別
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={minCov}
                            max={maxCov}
                            step={stepCov}
                            value={coverageAmountWan}
                            onChange={(e) => {
                              const val = parseInt(e.target.value);
                              if (!isNaN(val)) {
                                setCoverageAmountWan(val);
                              } else {
                                setCoverageAmountWan(minCov);
                              }
                            }}
                            onBlur={() => {
                              setCoverageAmountWan(prev => Math.min(maxCov, Math.max(minCov, prev)));
                            }}
                            className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 focus:border-amber-500 rounded-xl px-4 py-2.5 text-sm font-bold text-slate-700 outline-none transition-all shadow-2xs"
                          />
                          <span className="text-sm font-bold text-slate-600 px-2">萬</span>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-xs font-bold text-slate-600 block">
                            投保計畫別
                          </label>
                          <button
                            type="button"
                            onClick={() => setActiveCoverageMode('amount')}
                            className="text-[11px] font-bold text-amber-600 hover:text-amber-700 underline"
                          >
                            切換為保額 (萬)
                          </button>
                        </div>
                        <div className="relative">
                          <select
                            value={selectedPlan}
                            onChange={(e) => setSelectedPlan(e.target.value)}
                            className="w-full bg-white hover:bg-slate-50 border border-slate-200 focus:border-amber-500 rounded-xl px-4 py-2.5 text-sm font-bold text-slate-700 outline-none cursor-pointer appearance-none transition-all shadow-2xs"
                          >
                            {availablePlans.map((planName) => (
                              <option key={planName} value={planName}>{planName}</option>
                            ))}
                          </select>
                          <ChevronDown size={16} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Calculated Output & Popular hint */}
                  <div className="pt-4 border-t border-slate-100 flex flex-wrap items-end justify-between gap-4">
                    <span className="text-xs font-bold text-slate-400 bg-slate-100 px-3 py-1.5 rounded-lg">
                      最多人選擇 {insurance.defaultPaymentTerm || '30年期'} {activeCoverageMode === 'plan' ? (insurance.defaultPlan || selectedPlan) : `${insurance.defaultCoverage || defaultCov} 萬`}
                    </span>

                    <div className="text-right">
                      <span className="text-xs text-slate-500 font-medium block">年繳保費</span>
                      <div className="text-2xl sm:text-3xl font-black text-slate-800">
                        {calculatedAnnualPremium.toLocaleString()}{' '}
                        <span className="text-base font-bold text-slate-600">元</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 保費走勢 (Screenshot 2) */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs space-y-6">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-black text-slate-800">保費走勢</h3>
                <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                  <span>各年</span>
                  <button
                    type="button"
                    onClick={() => setShowEveryYear(!showEveryYear)}
                    className={`w-9 h-5 rounded-full transition-colors relative p-0.5 ${showEveryYear ? 'bg-amber-500' : 'bg-slate-200'}`}
                  >
                    <div className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${showEveryYear ? 'translate-x-4' : 'translate-x-0'}`} />
                  </button>
                </div>
              </div>

              {/* Line Chart */}
              <div className="h-64 sm:h-72 w-full pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis 
                      dataKey="age" 
                      tickLine={false} 
                      axisLine={{ stroke: '#f1f5f9' }}
                      tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 'bold' }}
                      dy={8}
                    />
                    <YAxis 
                      tickLine={false} 
                      axisLine={false}
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      tickFormatter={(val) => val.toLocaleString()}
                    />
                    <Tooltip 
                      formatter={(val: any) => [`${Number(val).toLocaleString()} 元`, '年繳保費']}
                      labelFormatter={(label) => `${label} 歲`}
                      contentStyle={{ backgroundColor: '#1e293b', borderRadius: '12px', border: 'none', color: '#fff' }}
                    />
                    <Line 
                      type="monotone" 
                      dataKey="premium" 
                      stroke="#f59e0b" 
                      strokeWidth={2.5}
                      dot={{ fill: '#f59e0b', stroke: '#ffffff', strokeWidth: 2, r: 3.5 }}
                      activeDot={{ r: 6, fill: '#d97706', stroke: '#fff', strokeWidth: 2 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: 理賠項目 (Exact match to Screenshot 3, 4, 5, 6) */}
        {activeTab === 'claims' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-in fade-in duration-200">
            {/* Left 8 columns: Category Groups & Benefit Clauses */}
            <div className="lg:col-span-8 space-y-8">
              {/* Toggles Bar: [✓ 理賠說明] [✓ 條款用詞] [⚠ 回報有誤] */}
              <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-slate-200/60">
                <div className="flex items-center gap-3">
                  <h2 className="text-xl font-black text-slate-800 mr-2">理賠項目</h2>
                  
                  {/* Toggle 1: 理賠說明 */}
                  <label className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer text-xs font-bold text-slate-700 shadow-2xs transition-all">
                    <input
                      type="checkbox"
                      checked={showClaimDesc}
                      onChange={(e) => setShowClaimDesc(e.target.checked)}
                      className="rounded text-amber-500 focus:ring-amber-400"
                    />
                    <span>理賠說明</span>
                  </label>

                  {/* Toggle 2: 條款用詞 */}
                  <label className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer text-xs font-bold text-slate-700 shadow-2xs transition-all">
                    <input
                      type="checkbox"
                      checked={showClauseTerms}
                      onChange={(e) => setShowClauseTerms(e.target.checked)}
                      className="rounded text-amber-500 focus:ring-amber-400"
                    />
                    <span>條款用詞</span>
                  </label>
                </div>

                <button
                  onClick={() => triggerToast('感謝您的反饋，已記錄本次條款核對需求')}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-xs font-bold text-slate-500 dark:text-slate-300 hover:text-slate-700 transition-all shadow-2xs"
                >
                  <AlertTriangle size={13} className="text-slate-400" />
                  <span>回報有誤</span>
                </button>
              </div>

              {/* Categorized Benefit Clauses */}
              {Object.entries(groupedClauses).map(([categoryTitle, groupData], idx) => {
                if (groupData.clauses.length === 0) return null;

                return (
                  <div key={idx} className="space-y-4">
                    {/* Category Title & Badge */}
                    <div className="flex items-center justify-between pt-2">
                      <h3 className="text-sm font-black text-slate-800 tracking-wide">
                        {categoryTitle}
                      </h3>
                      <span className="text-xs font-bold text-amber-600">
                        {groupData.frequency}
                      </span>
                    </div>
                    {/* Orange accent divider line as shown in screenshot */}
                    <div className="h-0.5 bg-amber-400/80 w-full rounded-full" />

                    {/* Clauses in this category */}
                    <div className="space-y-6 pt-2">
                      {groupData.clauses.map(clause => {
                        const dynamicPayout = getDynamicPayoutDisplay(clause);
                        const dynamicExplanation = getDynamicFormulaExplanation(clause);

                        return (
                          <div key={clause.id} className="group transition-all">
                            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                              {/* Left: Article No, Name, and 📄 clickable icon */}
                              <div className="flex items-baseline gap-2 flex-wrap">
                                <div className="flex items-center gap-1.5">
                                  {showClauseTerms && (
                                    <span className="font-bold text-slate-800 text-sm">
                                      {clause.articleNo} {clause.clauseTitle}
                                    </span>
                                  )}
                                  {!showClauseTerms && (
                                    <span className="font-bold text-slate-800 text-sm">
                                      {clause.friendlyName}
                                    </span>
                                  )}
                                  
                                  {/* Clickable 📄 Document Icon that opens Legal Modal */}
                                  <button
                                    onClick={() => setActiveClauseModal(clause)}
                                    className="p-1 text-sky-600 hover:text-sky-800 hover:bg-sky-50 rounded transition-colors inline-flex items-center"
                                    title="查看正式法律條款原文"
                                  >
                                    <FileText size={15} />
                                  </button>
                                </div>

                                {showClauseTerms && clause.friendlyName && (
                                  <span className="text-xs font-bold text-slate-500">
                                    {clause.friendlyName}
                                  </span>
                                )}
                              </div>

                              {/* Right: Dynamic Calculated Payout Amount */}
                              <div className="text-right shrink-0">
                                <span className="text-base font-black text-slate-800">
                                  {dynamicPayout}
                                </span>
                              </div>
                            </div>

                            {/* Conditions / Explanation Note (Toggled by showClaimDesc) */}
                            {showClaimDesc && dynamicExplanation && (
                              <p className="mt-2 text-xs text-slate-500 leading-relaxed max-w-2xl whitespace-pre-line font-medium">
                                {dynamicExplanation}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* 補充說明 (Screenshot 5) */}
              <div className="space-y-3 pt-6 border-t border-slate-200/60">
                <h4 className="text-sm font-black text-slate-800">補充說明</h4>
                <div className="bg-slate-100/70 rounded-2xl p-4 text-xs font-medium text-slate-600 leading-relaxed space-y-1.5">
                  <div className="flex items-start gap-2">
                    <span className="text-slate-400 font-bold">•</span>
                    <span>{insurance.waitingPeriodNote || '等待期：一般疾病 30 天、癌症 90 天'}</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-slate-400 font-bold">•</span>
                    <span>理賠金額係以您於「試算保費」所設定之投保金額即時換算，實際給付依保險契約條款約定為準。</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right 4 columns: Sticky Selected Conditions Card (Screenshots 3 & 4) */}
            <div className="lg:col-span-4 sticky top-20">
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-5">
                <div>
                  <h3 className="text-base font-black text-slate-800 leading-tight">
                    {insurance.provider} {insurance.name} {insurance.code && !insurance.name.includes(insurance.code) ? `(${insurance.code})` : ''}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-1.5">
                    {selectedAge} 歲、{selectedGender}性、{selectedTerm}、{activeCoverageMode === 'plan' ? selectedPlan : `${coverageAmountWan} 萬`}
                  </p>
                </div>

                <div className="pt-2">
                  <span className="text-xs text-slate-400 font-medium block">年繳保費</span>
                  <div className="text-2xl font-black text-slate-800 mt-0.5">
                    {calculatedAnnualPremium.toLocaleString()}{' '}
                    <span className="text-sm font-bold text-slate-500">元</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('calc')}
                  className="w-full py-2.5 px-4 rounded-xl border border-amber-500 hover:bg-amber-50 text-amber-600 font-bold text-sm transition-all shadow-2xs flex items-center justify-center gap-1.5"
                >
                  <span>修改條件</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: 版本紀錄 */}
        {activeTab === 'versions' && (
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs space-y-6">
            <h2 className="text-lg font-black text-slate-800">版本紀錄</h2>
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex items-start gap-4">
                <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold text-xs shrink-0">
                  現行
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-800">113.01.01 依主管機關規範重大傷病範圍修正</h4>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    修訂特定傷病項目定義與加倍關懷住院保險金最高給付次數，配合全民健康保險重大傷病範圍更新。
                  </p>
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-white border border-slate-100 flex items-start gap-4">
                <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center font-bold text-xs shrink-0">
                  初版
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-800">110.07.01 商品核准開賣</h4>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    全球人壽醫卡好重大傷病終身健康保險初始發行版本。
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: 相關範本及討論 */}
        {activeTab === 'templates' && (
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs space-y-6">
            <h2 className="text-lg font-black text-slate-800">常見組合範本與建議搭配</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                <span className="text-xs font-bold text-amber-700 bg-amber-100 px-2.5 py-1 rounded-md">雙實支與重大傷病標配</span>
                <h4 className="font-black text-base text-slate-800">新生兒 / 小資族黃金防護網</h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  以 <strong>DCF 20 萬主約</strong> 搭配 <strong>XDE 一年期 180 萬</strong>，達到 200 萬重大傷病一次金，同時以 <strong>XHD 實支實付</strong> 銜接高額醫療自費雜費。
                </p>
              </div>

              <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                <span className="text-xs font-bold text-indigo-700 bg-indigo-100 px-2.5 py-1 rounded-md">終身定額保障</span>
                <h4 className="font-black text-base text-slate-800">家庭經濟支柱長期抗癌規劃</h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  強化健保 300 多項重大傷病與特定重症的一次給付，減輕標靶藥物、自費免疫治療之負擔。
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Legal Clause Modal - Matching Screenshot 6 */}
      {activeClauseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden border border-slate-100">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center">
                  <FileText size={18} />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-800">
                    {activeClauseModal.articleNo}【{activeClauseModal.clauseTitle}】
                  </h3>
                  <span className="text-xs text-slate-400 font-medium">條款原文檢視</span>
                </div>
              </div>
              <button
                onClick={() => setActiveClauseModal(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Content with full legal text */}
            <div className="p-6 sm:p-8 overflow-y-auto space-y-6 text-slate-700 text-sm leading-relaxed custom-scrollbar">
              <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-100 text-xs text-amber-900 font-medium">
                <strong>給付項目簡稱：</strong>{activeClauseModal.friendlyName} <br />
                <strong>理賠頻率：</strong>{activeClauseModal.frequency} <br />
                <strong>目前方案換算金額：</strong>{getDynamicPayoutDisplay(activeClauseModal)}
              </div>

              <div className="space-y-4">
                <h4 className="font-bold text-slate-900 text-sm">正式條款本文：</h4>
                <div className="whitespace-pre-line text-slate-600 text-xs sm:text-sm bg-slate-50 p-5 rounded-2xl border border-slate-100 leading-relaxed font-sans">
                  {activeClauseModal.originalLegalText}
                </div>
              </div>

              {activeClauseModal.conditionNote && (
                <div className="space-y-2">
                  <h4 className="font-bold text-slate-900 text-xs">適用條件與注意事項：</h4>
                  <p className="text-xs text-slate-500 leading-relaxed whitespace-pre-line">
                    {activeClauseModal.conditionNote}
                  </p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 px-6 border-t border-slate-100 bg-slate-50 flex justify-end">
              <button
                onClick={() => setActiveClauseModal(null)}
                className="px-6 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold transition-all shadow-xs"
              >
                關閉
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Product Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 space-y-5 border border-slate-100">
            <div className="flex items-center gap-3.5 text-rose-600">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 flex items-center justify-center shrink-0">
                <AlertTriangle size={24} />
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-800">確定要刪除此保險商品？</h3>
                <p className="text-xs text-slate-500 mt-0.5">刪除後此保單及其理賠條款與費率將永久移除</p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
              <div className="font-bold text-slate-800">
                商品：{insurance.provider} {insurance.name} {insurance.code ? `(${insurance.code})` : ''}
              </div>
              <div className="text-slate-500">
                類型：{insurance.policyCategory === 'rider' ? '附約保險' : '主約保險'} | 險種：{insurance.type || '未指定'}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setShowDeleteConfirm(false)}
                className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-all"
              >
                取消
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={async () => {
                  setIsDeleting(true);
                  try {
                    if (onDeletePolicy) {
                      await onDeletePolicy(insurance.id);
                    }
                    setShowDeleteConfirm(false);
                  } catch (e) {
                    console.error('Delete policy error:', e);
                  } finally {
                    setIsDeleting(false);
                  }
                }}
                className="px-5 py-2.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-all shadow-md shadow-rose-200 flex items-center gap-2"
              >
                {isDeleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                {isDeleting ? '正在刪除...' : '確認刪除商品'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 條款檢視彈窗 (Terms Modal) */}
      {showTermsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-100">
            {/* Modal Header */}
            <div className="p-5 sm:p-6 border-b border-slate-100 flex justify-between items-center bg-amber-50/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shadow-2xs shrink-0">
                  <FileText size={20} />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg sm:text-xl font-black text-slate-800">
                      {insurance.provider} {insurance.name} {insurance.code ? `(${insurance.code})` : ''} 條款檢視
                    </h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      {insurance.policyCategory === 'rider' ? '附約' : '主約'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    保單條款原文、各條款理賠要件與計算標準
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setShowTermsModal(false)}
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Sub Tabs & Search Bar */}
            <div className="p-4 px-6 border-b border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex bg-white p-1 rounded-xl border border-slate-200 shadow-2xs w-fit">
                <button
                  type="button"
                  onClick={() => setTermsModalTab('clauses')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    termsModalTab === 'clauses'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  各條給付項目分析 ({effectiveClauses.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTermsModalTab('fullText')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    termsModalTab === 'fullText'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  保單條款全文
                </button>
              </div>

              <div className="relative flex-1 max-w-sm">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="搜尋條號或關鍵字 (如: 第14條, 重大傷病, 慢性精神病)"
                  value={termsSearch}
                  onChange={(e) => setTermsSearch(e.target.value)}
                  className="w-full bg-white border border-slate-200 focus:border-amber-500 rounded-xl pl-9 pr-3 py-1.5 text-xs font-medium text-slate-700 outline-none shadow-2xs"
                />
                {termsSearch && (
                  <button 
                    onClick={() => setTermsSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 custom-scrollbar">
              {termsModalTab === 'clauses' ? (
                /* Clauses List Breakdown */
                <div className="space-y-4">
                  {effectiveClauses
                    .filter(c => {
                      if (!termsSearch.trim()) return true;
                      const q = termsSearch.toLowerCase();
                      return (
                        c.articleNo.toLowerCase().includes(q) ||
                        c.clauseTitle.toLowerCase().includes(q) ||
                        c.friendlyName.toLowerCase().includes(q) ||
                        (c.conditionNote && c.conditionNote.toLowerCase().includes(q)) ||
                        (c.originalLegalText && c.originalLegalText.toLowerCase().includes(q))
                      );
                    })
                    .map((clause, idx) => (
                      <div 
                        key={idx}
                        className="bg-white rounded-2xl border border-slate-200 hover:border-amber-300 p-4 sm:p-5 space-y-3 transition-all shadow-2xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <span className="font-black text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                              {clause.articleNo}
                            </span>
                            <div>
                              <h4 className="font-black text-sm text-slate-800">{clause.clauseTitle}</h4>
                              <span className="text-xs text-slate-400 font-bold">項目簡稱：{clause.friendlyName}</span>
                            </div>
                          </div>

                          <div className="text-right">
                            <span className="text-sm font-black text-amber-600 block">
                              {getDynamicPayoutDisplay(clause)}
                            </span>
                            <span className="text-[11px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full inline-block mt-0.5">
                              {clause.frequency}
                            </span>
                          </div>
                        </div>

                        {/* Conditions */}
                        {clause.conditionNote && (
                          <div className="p-3 rounded-xl bg-slate-50 text-xs text-slate-600 space-y-1">
                            <span className="font-bold text-slate-700 block">給付條件與要件：</span>
                            <p className="whitespace-pre-line leading-relaxed">
                              {getDynamicFormulaExplanation(clause)}
                            </p>
                          </div>
                        )}

                        {/* Legal Article Text */}
                        {clause.originalLegalText && (
                          <div className="p-3.5 rounded-xl bg-amber-50/30 border border-amber-100/60 text-xs text-slate-700 font-sans space-y-1">
                            <span className="font-bold text-amber-900 block">條款法規全文：</span>
                            <p className="whitespace-pre-line leading-relaxed text-slate-600">
                              {clause.originalLegalText}
                            </p>
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              ) : (
                /* Full Text View */
                <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                    <span className="font-bold text-xs text-slate-600">
                      條款全文內容 (共 {effectiveTermsText.length} 字)
                    </span>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard.writeText(effectiveTermsText)}
                      className="text-xs font-bold text-amber-600 hover:text-amber-700"
                    >
                      複製全文
                    </button>
                  </div>
                  <div className="text-xs sm:text-sm text-slate-700 leading-relaxed font-sans whitespace-pre-wrap select-text">
                    {effectiveTermsText}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 px-6 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
              {(insurance.clauseDocUrl || insurance.link) ? (
                <a
                  href={insurance.clauseDocUrl || insurance.link}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 text-xs font-bold text-amber-600 hover:text-amber-700"
                >
                  <ExternalLink size={14} />
                  <span>開啟官方條款網頁 / 原文 PDF</span>
                </a>
              ) : <div />}

              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="px-6 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold transition-all shadow-xs"
              >
                關閉
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 費率表檢視彈窗 (Rate Table Modal) */}
      {showRateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-100">
            {/* Modal Header */}
            <div className="p-5 sm:p-6 border-b border-slate-100 flex justify-between items-center bg-indigo-50/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center shadow-2xs shrink-0">
                  <Table size={20} />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg sm:text-xl font-black text-slate-800">
                      {insurance.provider} {insurance.name} 總保費費率表
                    </h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                      {isNaturalRate ? '自然費率 (隨年齡與性別每年調整)' : '平準費率 (固定費率)'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    計價單位：{insurance.rateUnit || '元 / 每萬元保險金額'}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setShowRateModal(false)}
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Current Simulation Condition Banner */}
            <div className="p-4 px-6 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200/70 dark:border-amber-900/60 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200 flex-wrap">
                <span>目前試算條件：</span>
                <span className="bg-white dark:bg-slate-900 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800">
                  {selectedAge} 歲
                </span>
                <span className="bg-white px-2 py-0.5 rounded-md border border-amber-200">
                  {selectedGender}性
                </span>
                <span className="bg-white px-2 py-0.5 rounded-md border border-amber-200">
                  保額 {coverageAmountWan} 萬
                </span>
                <span className="text-amber-800">
                  ➔ 對應每萬費率為 <strong className="text-amber-950 font-black">{currentRatePerWan !== null ? `${currentRatePerWan} 元` : '—'}</strong>
                </span>
              </div>

              <div className="font-black text-amber-950 text-sm">
                試算年繳保費：<span className="text-base text-amber-600 font-mono">{calculatedAnnualPremium.toLocaleString()}</span> 元
              </div>
            </div>

            {/* Quick Jump Bar */}
            <div className="p-3 px-6 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-500">快速跳轉年齡：</span>
                <div className="flex gap-1.5 flex-wrap">
                  {[0, 10, 20, 30, 38, 40, 50, 60, 70].map(a => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => {
                        setSelectedAge(a);
                        setRateModalSearch(String(a));
                      }}
                      className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                        selectedAge === a 
                          ? 'bg-amber-500 text-white shadow-xs' 
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {a} 歲
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative w-40">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="number"
                  placeholder="輸入年齡搜尋"
                  value={rateModalSearch}
                  onChange={(e) => setRateModalSearch(e.target.value)}
                  className="w-full bg-white border border-slate-200 focus:border-indigo-500 rounded-xl pl-8 pr-2.5 py-1 text-xs font-bold text-slate-700 outline-none"
                />
              </div>
            </div>

            {/* Modal Body - Rate Table */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 custom-scrollbar">
              {effectiveRateTable.length > 0 ? (
                <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200 sticky top-0 shadow-2xs z-10">
                      <tr>
                        <th className="py-3 px-4">保險年齡</th>
                        <th className="py-3 px-4 text-indigo-700">男性每萬費率 (元)</th>
                        <th className="py-3 px-4 text-rose-600">女性每萬費率 (元)</th>
                        <th className="py-3 px-4 text-right">男性年繳試算 ({coverageAmountWan}萬)</th>
                        <th className="py-3 px-4 text-right">女性年繳試算 ({coverageAmountWan}萬)</th>
                        <th className="py-3 px-4 text-center">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                      {effectiveRateTable
                        .filter(r => {
                          if (!rateModalSearch.trim()) return true;
                          return String(r.age).includes(rateModalSearch.trim());
                        })
                        .map((row) => {
                          const isCurrent = row.age === selectedAge;
                          const malePrem = Math.round(row.male * coverageAmountWan);
                          const femalePrem = Math.round(row.female * coverageAmountWan);

                          return (
                            <tr 
                              key={row.age} 
                              className={`transition-colors cursor-pointer ${
                                isCurrent 
                                  ? 'bg-amber-50 hover:bg-amber-100/70 font-bold text-amber-950 border-l-4 border-l-amber-500' 
                                  : 'hover:bg-slate-50/80'
                              }`}
                              onClick={() => setSelectedAge(row.age)}
                            >
                              <td className="py-2.5 px-4 font-black">
                                <div className="flex items-center gap-2">
                                  <span>{row.age} 歲</span>
                                  {isCurrent && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-md bg-amber-500 text-white shadow-2xs">
                                      目前試算
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-4 font-black text-indigo-700 font-mono">
                                {row.male} 元
                              </td>
                              <td className="py-2.5 px-4 font-black text-rose-600 font-mono">
                                {row.female} 元
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-800">
                                {malePrem.toLocaleString()} 元
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-800">
                                {femalePrem.toLocaleString()} 元
                              </td>
                              <td className="py-2.5 px-4 text-center">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedAge(row.age);
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                                    isCurrent
                                      ? 'bg-amber-500 text-white shadow-xs'
                                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {isCurrent ? '已套用' : '套用'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-8 text-center text-slate-400 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                  <Table size={32} className="mx-auto mb-2 text-slate-300" />
                  <p className="text-sm font-bold text-slate-600">此保險商品尚未建立結構化男女費率表</p>
                  <p className="text-xs text-slate-400 mt-1">您可以點選上方「AI 上傳條款與費率」，上傳或貼入費率表自動建立各年齡費率！</p>
                </div>
              )}

              {/* Rate Notes Text if available */}
              {effectiveRateText && (
                <div className="mt-4 p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1.5 font-sans whitespace-pre-wrap">
                  <div className="font-bold text-slate-800">費率表備註與公式說明：</div>
                  <div>{effectiveRateText}</div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 px-6 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
              {(insurance.rateDocUrl || insurance.link) ? (
                <a
                  href={insurance.rateDocUrl || insurance.link}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-700"
                >
                  <ExternalLink size={14} />
                  <span>開啟官方費率表網頁 / 原文 PDF</span>
                </a>
              ) : <div />}

              <button
                type="button"
                onClick={() => setShowRateModal(false)}
                className="px-6 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold transition-all shadow-xs"
              >
                關閉
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
