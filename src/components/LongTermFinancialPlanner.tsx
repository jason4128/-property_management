import React, { useState, useEffect, useMemo } from 'react';
import { 
  TrendingUp, 
  TrendingDown, 
  Calendar, 
  Baby, 
  ShieldCheck, 
  Wallet, 
  DollarSign, 
  Plus, 
  Trash2, 
  Edit3, 
  Check, 
  Save, 
  RotateCcw, 
  Sliders, 
  PieChart as PieChartIcon, 
  BarChart3, 
  AlertTriangle, 
  ArrowUpRight, 
  GraduationCap, 
  Car, 
  Home, 
  Plane, 
  HelpCircle,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Layers,
  Heart
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  ComposedChart, 
  AreaChart, 
  Area, 
  Bar, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend 
} from 'recharts';
import { collection, doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { User, Insurance, InsuranceProfile, SalaryRecord, Budget } from '../types';
import { BABY_SAMPLE_POLICIES, DEFAULT_INSURANCE_PROFILES } from '../data/insuranceConstants';

export interface MilestoneEvent {
  id: string;
  year: number;
  title: string;
  amount: number;
  category: 'car' | 'home' | 'travel' | 'education' | 'other';
}

export interface ChildStageConfig {
  id: string;
  name: string;
  startAge: number;
  endAge: number;
  monthlyGrossCost: number; // 月花費 (保母費 / 幼兒園學費 / 安親補習)
  monthlySubsidy: number;   // 月補助 (托育補助 / 育兒津貼)
  extraMonthlyCost: number; // 奶粉尿布 / 生活雜費 / 才藝
  icon: string;
  description: string;
}

export const DEFAULT_CHILD_STAGES: ChildStageConfig[] = [
  {
    id: 'stage_nanny',
    name: '保母 / 托嬰時期',
    startAge: 0,
    endAge: 2,
    monthlyGrossCost: 26000,
    monthlySubsidy: 13000,
    extraMonthlyCost: 6000,
    icon: '🍼',
    description: '0~2歲送準公共托嬰或居家保母，扣除托育補助 $13,000/月'
  },
  {
    id: 'stage_kindergarten',
    name: '幼兒園時期 (小班~大班)',
    startAge: 3,
    endAge: 5,
    monthlyGrossCost: 10000,
    monthlySubsidy: 5000,
    extraMonthlyCost: 4000,
    icon: '🎒',
    description: '3~5歲幼兒園學費及課後才藝，扣除育兒津貼/就學補助'
  },
  {
    id: 'stage_elementary',
    name: '國小安親時期',
    startAge: 6,
    endAge: 11,
    monthlyGrossCost: 10000,
    monthlySubsidy: 0,
    extraMonthlyCost: 4000,
    icon: '📚',
    description: '公立國小免學費，含課後安親班、英文美語與才藝雜費'
  },
  {
    id: 'stage_junior_high',
    name: '國中升學時期',
    startAge: 12,
    endAge: 14,
    monthlyGrossCost: 14000,
    monthlySubsidy: 0,
    extraMonthlyCost: 5000,
    icon: '🎓',
    description: '國中學雜費、各科補習班及成長期零用金與生活開支'
  },
  {
    id: 'stage_senior_high',
    name: '高中升學時期',
    startAge: 15,
    endAge: 17,
    monthlyGrossCost: 16000,
    monthlySubsidy: 0,
    extraMonthlyCost: 7000,
    icon: '🏫',
    description: '高中學費、大考補習及生活個人消費開支'
  },
  {
    id: 'stage_university',
    name: '大學階段',
    startAge: 18,
    endAge: 21,
    monthlyGrossCost: 15000,
    monthlySubsidy: 0,
    extraMonthlyCost: 12000,
    icon: '🏛️',
    description: '大學每學期學雜費與外宿租屋、生活費津貼'
  }
];

export const DEFAULT_MILESTONES: MilestoneEvent[] = [
  { id: 'm1', year: 2027, title: '家庭購屋裝潢 / 換屋預備金', amount: 800000, category: 'home' },
  { id: 'm2', year: 2030, title: '家庭購車換新款', amount: 900000, category: 'car' },
  { id: 'm3', year: 2035, title: '家庭海外深度長途旅遊', amount: 250000, category: 'travel' },
  { id: 'm4', year: 2040, title: '第二次換車及住宅翻新', amount: 1000000, category: 'car' }
];

interface Props {
  user: User;
  salaries: SalaryRecord[];
  wifeSalaries: any[];
  budgets: Budget[];
  insurances?: Insurance[];
  profiles?: InsuranceProfile[];
  currentStats: any;
}

export const LongTermFinancialPlanner: React.FC<Props> = ({
  user,
  salaries,
  wifeSalaries,
  budgets,
  insurances: propInsurances,
  profiles: propProfiles,
  currentStats
}) => {
  const currentYear = new Date().getFullYear();

  // Load from DB if props not provided
  const [dbInsurances, setDbInsurances] = useState<Insurance[]>([]);
  const [dbProfiles, setDbProfiles] = useState<InsuranceProfile[]>(DEFAULT_INSURANCE_PROFILES);

  useEffect(() => {
    if (propInsurances && propInsurances.length > 0) return;
    const unsub = onSnapshot(collection(db, 'insurances'), (snap) => {
      const data = snap.docs.map(d => ({ ...d.data(), id: d.id } as Insurance));
      setDbInsurances(data);
    }, (err) => {
      console.warn('LongTermPlanner insurances listener:', err);
      setDbInsurances([]);
    });

    const unsubProfiles = onSnapshot(collection(db, 'insuranceProfiles'), (snap) => {
      const data = snap.docs.map(d => ({ ...d.data(), id: d.id } as InsuranceProfile));
      if (data.length > 0) {
        setDbProfiles(data);
      } else {
        setDbProfiles(DEFAULT_INSURANCE_PROFILES);
      }
    }, () => {
      setDbProfiles(DEFAULT_INSURANCE_PROFILES);
    });

    return () => { unsub(); unsubProfiles(); };
  }, [propInsurances]);

  const activeInsurances = (propInsurances && propInsurances.length > 0) ? propInsurances : dbInsurances;
  const activeProfiles = (propProfiles && propProfiles.length > 0) ? propProfiles : dbProfiles;

  // Planning Scope
  const [horizonYears, setHorizonYears] = useState<number>(20); // 10, 15, 20, 25, 30
  const [chartType, setChartType] = useState<'cashflow' | 'breakdown' | 'wealth'>('cashflow');
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  // Income & Career Growth Parameters
  const [myBaseAnnualSalary, setMyBaseAnnualSalary] = useState<number>(() => {
    return Math.round(currentStats?.totalSalaryIncome || 1200000);
  });
  const [mySalaryGrowthRate, setMySalaryGrowthRate] = useState<number>(2.5); // % / year

  const [wifeBaseAnnualSalary, setWifeBaseAnnualSalary] = useState<number>(() => {
    return Math.round(currentStats?.totalWifeSalaryIncome || 595000);
  });
  const [wifeSalaryGrowthRate, setWifeSalaryGrowthRate] = useState<number>(2.0); // % / year

  const [otherBaseAnnualIncome, setOtherBaseAnnualIncome] = useState<number>(() => {
    return Math.round(currentStats?.totalOtherIncome || 0);
  });

  // Insurance Parameters
  const [linkInsuranceDb, setLinkInsuranceDb] = useState<boolean>(true);
  const [customBaseInsurancePremium, setCustomBaseInsurancePremium] = useState<number>(65000);

  // Child Growth & Stage Expenses
  const [childStartAge, setChildStartAge] = useState<number>(0);
  const [childStages, setChildStages] = useState<ChildStageConfig[]>(DEFAULT_CHILD_STAGES);

  // General Living Expenses & Inflation
  const [baseAnnualLivingExpense, setBaseAnnualLivingExpense] = useState<number>(() => {
    // Current total expenses minus childcare and insurance
    const totalExp = currentStats?.totalExpenses || 1100000;
    const childcare = currentStats?.totalChildcareNetExpense || 200000;
    return Math.max(300000, Math.round(totalExp - childcare - 50000));
  });
  const [inflationRate, setInflationRate] = useState<number>(1.5); // % / year

  // Investment & Wealth Accumulation
  const [initialAssets, setInitialAssets] = useState<number>(2000000); // 初始流動資產 (現金+股票)
  const [annualInvestmentReturn, setAnnualInvestmentReturn] = useState<number>(4.0); // % / year

  // Milestones
  const [milestones, setMilestones] = useState<MilestoneEvent[]>(DEFAULT_MILESTONES);
  const [newMilestone, setNewMilestone] = useState<{ year: number; title: string; amount: number; category: MilestoneEvent['category'] }>({
    year: currentYear + 2,
    title: '',
    amount: 500000,
    category: 'car'
  });
  const [isAddingMilestone, setIsAddingMilestone] = useState(false);

  // Load saved long term plan config from Firestore
  useEffect(() => {
    if (!user?.uid) return;
    const loadPlan = async () => {
      try {
        const docRef = doc(db, 'longTermPlans', user.uid);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const data = snap.data();
          if (data.horizonYears) setHorizonYears(data.horizonYears);
          if (data.myBaseAnnualSalary) setMyBaseAnnualSalary(data.myBaseAnnualSalary);
          if (data.mySalaryGrowthRate !== undefined) setMySalaryGrowthRate(data.mySalaryGrowthRate);
          if (data.wifeBaseAnnualSalary) setWifeBaseAnnualSalary(data.wifeBaseAnnualSalary);
          if (data.wifeSalaryGrowthRate !== undefined) setWifeSalaryGrowthRate(data.wifeSalaryGrowthRate);
          if (data.otherBaseAnnualIncome !== undefined) setOtherBaseAnnualIncome(data.otherBaseAnnualIncome);
          if (data.baseAnnualLivingExpense) setBaseAnnualLivingExpense(data.baseAnnualLivingExpense);
          if (data.inflationRate !== undefined) setInflationRate(data.inflationRate);
          if (data.annualInvestmentReturn !== undefined) setAnnualInvestmentReturn(data.annualInvestmentReturn);
          if (data.initialAssets !== undefined) setInitialAssets(data.initialAssets);
          if (data.childStages) setChildStages(data.childStages);
          if (data.milestones) setMilestones(data.milestones);
          if (data.linkInsuranceDb !== undefined) setLinkInsuranceDb(data.linkInsuranceDb);
          if (data.childStartAge !== undefined) setChildStartAge(data.childStartAge);
        }
      } catch (e) {
        console.warn('Load longTermPlans error:', e);
      }
    };
    loadPlan();
  }, [user?.uid]);

  // Save plan config to Firestore
  const handleSavePlan = async () => {
    if (!user?.uid) return;
    try {
      const docRef = doc(db, 'longTermPlans', user.uid);
      await setDoc(docRef, {
        horizonYears,
        myBaseAnnualSalary,
        mySalaryGrowthRate,
        wifeBaseAnnualSalary,
        wifeSalaryGrowthRate,
        otherBaseAnnualIncome,
        baseAnnualLivingExpense,
        inflationRate,
        annualInvestmentReturn,
        initialAssets,
        childStages,
        milestones,
        linkInsuranceDb,
        childStartAge,
        updatedAt: new Date().toISOString()
      }, { merge: true });

      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 2500);
    } catch (e) {
      console.error('Save longTermPlans error:', e);
      alert('儲存失敗，請檢查網路連線');
    }
  };

  // Helper to calculate insurance premium for a specific year
  const calculateYearlyInsurance = (targetYear: number, yearIndex: number): { total: number; myTotal: number; wifeTotal: number; childTotal: number } => {
    if (!linkInsuranceDb || !activeInsurances || activeInsurances.length === 0) {
      // Fallback: slight 1.5% annual escalation for aging natural rate
      const simulated = Math.round(customBaseInsurancePremium * Math.pow(1.025, yearIndex));
      return { total: simulated, myTotal: Math.round(simulated * 0.5), wifeTotal: Math.round(simulated * 0.3), childTotal: Math.round(simulated * 0.2) };
    }

    let myTotal = 0;
    let wifeTotal = 0;
    let childTotal = 0;

    // Profiles base ages
    const myProfile = activeProfiles.find(p => p.relationship === 'self' || p.name === '本人');
    const wifeProfile = activeProfiles.find(p => p.relationship === 'spouse' || p.name === '老婆');
    const childProfile = activeProfiles.find(p => p.relationship === 'child' || p.name.includes('寶'));

    const myCurrentAge = (myProfile?.age || 38) + yearIndex;
    const wifeCurrentAge = (wifeProfile?.age || 35) + yearIndex;
    const childCurrentAge = (childProfile?.age || childStartAge || 0) + yearIndex;

    activeInsurances.forEach(ins => {
      let isForChild = ins.targetPerson === '李屁寶' || ins.targetPerson === '小孩' || ins.targetPerson === childProfile?.name;
      let isForWife = ins.targetPerson === '老婆' || ins.targetPerson === wifeProfile?.name;
      let personAge = myCurrentAge;
      let personGender = myProfile?.gender || '男';

      if (isForChild) {
        personAge = childCurrentAge;
        personGender = childProfile?.gender || '女';
      } else if (isForWife) {
        personAge = wifeCurrentAge;
        personGender = '女';
      }

      // Check if limited pay term (e.g. 20年期, 30年期) has ended
      if (ins.policyCategory === 'main' && ins.planTerm) {
        const match = ins.planTerm.match(/(\d+)/);
        if (match) {
          const maxYears = parseInt(match[1], 10);
          if (yearIndex >= maxYears) {
            // Already paid up!
            return;
          }
        }
      }

      // If policy has max renewal age (e.g. term policy guarantee renewal to 80yo)
      if (personAge > 80) {
        return;
      }

      let premium = ins.firstYearPremium || 0;

      // Natural rate table lookup (隨年齡每年浮動調整)
      if (ins.rateType === 'natural' && ins.rateTable && ins.rateTable.length > 0) {
        const row = ins.rateTable.find(r => r.age === personAge) || ins.rateTable[ins.rateTable.length - 1];
        const isMale = String(personGender).includes('男');
        const ratePer10k = isMale ? (row?.male || 30) : (row?.female || 30);
        const covMatch = (ins.planCoverage || '100').match(/(\d+)/);
        const covNum = covMatch ? parseInt(covMatch[1], 10) : 100;
        premium = covNum * ratePer10k;
      }

      if (isForChild) {
        childTotal += premium;
      } else if (isForWife) {
        wifeTotal += premium;
      } else {
        myTotal += premium;
      }
    });

    const total = myTotal + wifeTotal + childTotal;
    return {
      total: total > 0 ? total : Math.round(customBaseInsurancePremium * Math.pow(1.025, yearIndex)),
      myTotal,
      wifeTotal,
      childTotal
    };
  };

  // Helper to determine child stage and net annual cost for a child at a given age
  const getChildExpenseForAge = (age: number): { grossYearly: number; subsidyYearly: number; netYearly: number; stage: ChildStageConfig } => {
    const stage = childStages.find(s => age >= s.startAge && age <= s.endAge) || childStages[childStages.length - 1];
    const monthlyGross = (stage.monthlyGrossCost || 0) + (stage.extraMonthlyCost || 0);
    const monthlySubsidy = stage.monthlySubsidy || 0;
    const monthlyNet = Math.max(0, monthlyGross - monthlySubsidy);

    return {
      grossYearly: monthlyGross * 12,
      subsidyYearly: monthlySubsidy * 12,
      netYearly: monthlyNet * 12,
      stage
    };
  };

  // Generate Year-by-Year Simulation Data
  const projectionData = useMemo(() => {
    const rows: any[] = [];
    let currentCumulativeWealth = initialAssets;

    const myProfile = activeProfiles.find(p => p.relationship === 'self' || p.name === '本人');
    const myStartAge = myProfile?.age || 38;

    for (let i = 0; i < horizonYears; i++) {
      const year = currentYear + i;
      const myAge = myStartAge + i;
      const childAge = childStartAge + i;

      // 1. Income calculation (with career compound growth rate)
      const mySalary = Math.round(myBaseAnnualSalary * Math.pow(1 + mySalaryGrowthRate / 100, i));
      const wifeSalary = Math.round(wifeBaseAnnualSalary * Math.pow(1 + wifeSalaryGrowthRate / 100, i));
      const otherIncome = Math.round(otherBaseAnnualIncome);
      const totalIncome = mySalary + wifeSalary + otherIncome;

      // 2. Dynamic Insurance calculation
      const insInfo = calculateYearlyInsurance(year, i);
      const insuranceCost = insInfo.total;

      // 3. Child education & care expenses based on child stage
      const childInfo = getChildExpenseForAge(childAge);
      const childNetExpense = childInfo.netYearly;

      // 4. Living expenses (with inflation)
      const livingExpense = Math.round(baseAnnualLivingExpense * Math.pow(1 + inflationRate / 100, i));

      // 5. Milestone one-time events
      const yearMilestones = milestones.filter(m => m.year === year);
      const milestoneCost = yearMilestones.reduce((acc, m) => acc + m.amount, 0);

      // 6. Total Expenses & Surplus
      const totalExpense = livingExpense + insuranceCost + childNetExpense + milestoneCost;
      const annualSurplus = totalIncome - totalExpense;

      // 7. Cumulative Wealth Growth (with annual investment return)
      const investmentGain = Math.round(currentCumulativeWealth * (annualInvestmentReturn / 100));
      currentCumulativeWealth = currentCumulativeWealth + investmentGain + annualSurplus;

      rows.push({
        year,
        yearLabel: `${year}年 (${myAge}歲)`,
        myAge,
        childAge,
        childStage: childInfo.stage,
        mySalary,
        wifeSalary,
        otherIncome,
        totalIncome,
        insuranceCost,
        insuranceBreakdown: insInfo,
        childGrossExpense: childInfo.grossYearly,
        childSubsidy: childInfo.subsidyYearly,
        childNetExpense,
        livingExpense,
        milestoneCost,
        milestones: yearMilestones,
        totalExpense,
        annualSurplus,
        investmentGain,
        cumulativeWealth: Math.max(0, currentCumulativeWealth),
        surplusRate: Math.round((annualSurplus / totalIncome) * 100)
      });
    }

    return rows;
  }, [
    horizonYears,
    currentYear,
    myBaseAnnualSalary,
    mySalaryGrowthRate,
    wifeBaseAnnualSalary,
    wifeSalaryGrowthRate,
    otherBaseAnnualIncome,
    baseAnnualLivingExpense,
    inflationRate,
    initialAssets,
    annualInvestmentReturn,
    linkInsuranceDb,
    customBaseInsurancePremium,
    childStartAge,
    childStages,
    milestones,
    activeInsurances,
    activeProfiles
  ]);

  // Aggregate Key Statistics
  const aggregateStats = useMemo(() => {
    if (projectionData.length === 0) return null;
    const finalRow = projectionData[projectionData.length - 1];
    const totalIncomeAll = projectionData.reduce((acc, r) => acc + r.totalIncome, 0);
    const totalExpenseAll = projectionData.reduce((acc, r) => acc + r.totalExpense, 0);
    const totalSurplusAll = projectionData.reduce((acc, r) => acc + r.annualSurplus, 0);
    const lowestSurplusRow = [...projectionData].sort((a, b) => a.annualSurplus - b.annualSurplus)[0];
    const highestExpenseRow = [...projectionData].sort((a, b) => b.totalExpense - a.totalExpense)[0];

    return {
      finalWealth: finalRow.cumulativeWealth,
      totalIncomeAll,
      totalExpenseAll,
      totalSurplusAll,
      avgAnnualSurplus: Math.round(totalSurplusAll / projectionData.length),
      avgSurplusRate: Math.round((totalSurplusAll / totalIncomeAll) * 100),
      lowestSurplusYear: lowestSurplusRow.year,
      lowestSurplusAmount: lowestSurplusRow.annualSurplus,
      highestExpenseYear: highestExpenseRow.year,
      highestExpenseAmount: highestExpenseRow.totalExpense
    };
  }, [projectionData]);

  // Add Milestone
  const handleAddMilestone = () => {
    if (!newMilestone.title.trim()) return;
    const item: MilestoneEvent = {
      id: `m_${Date.now()}`,
      year: Number(newMilestone.year),
      title: newMilestone.title.trim(),
      amount: Number(newMilestone.amount),
      category: newMilestone.category
    };
    setMilestones(prev => [...prev, item].sort((a, b) => a.year - b.year));
    setNewMilestone({ year: currentYear + 3, title: '', amount: 500000, category: 'car' });
    setIsAddingMilestone(false);
  };

  const handleDeleteMilestone = (id: string) => {
    setMilestones(prev => prev.filter(m => m.id !== id));
  };

  // Update Child Stage
  const handleUpdateStage = (id: string, updates: Partial<ChildStageConfig>) => {
    setChildStages(prev => prev.map(s => s.id === id ? { ...s, ...updates } : s));
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Horizon Switcher */}
      <div className="bg-gradient-to-br from-indigo-900 via-indigo-800 to-slate-900 rounded-3xl p-6 md:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-72 h-72 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 right-1/4 -mb-16 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/10 backdrop-blur-md rounded-full text-xs font-bold text-indigo-200 border border-white/10">
              <Sparkles size={13} className="text-amber-400" />
              <span>家庭全週期長期收支模型</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-black tracking-tight">
              家庭未來 {horizonYears} 年收支與資產累積藍圖
            </h2>
            <p className="text-xs md:text-sm text-indigo-200 max-w-2xl font-medium leading-relaxed">
              整合「浮動保險費率」、「小孩階段性保母與幼兒園升學學費」、「夫妻雙薪職涯調薪成長」與「通膨及大額里程碑支出」，精準掌握家庭現金流安全。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Horizon Selector */}
            <div className="flex items-center bg-white/10 backdrop-blur-md p-1 rounded-2xl border border-white/10 text-xs font-black">
              {[10, 15, 20, 25].map(years => (
                <button
                  key={years}
                  onClick={() => setHorizonYears(years)}
                  className={`px-3 py-1.5 rounded-xl transition-all ${
                    horizonYears === years 
                      ? 'bg-white text-indigo-900 shadow-sm' 
                      : 'text-indigo-200 hover:text-white'
                  }`}
                >
                  {years} 年期
                </button>
              ))}
            </div>

            {/* Config & Save Actions */}
            <button
              onClick={() => setIsConfigOpen(!isConfigOpen)}
              className="px-4 py-2 bg-white/10 hover:bg-white/20 active:scale-95 text-white text-xs font-bold rounded-xl border border-white/20 transition-all flex items-center gap-2"
            >
              <Sliders size={14} />
              <span>{isConfigOpen ? '收合參數' : '調整參數'}</span>
            </button>

            <button
              onClick={handleSavePlan}
              className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shadow-md active:scale-95 ${
                isSaved 
                  ? 'bg-emerald-500 text-white' 
                  : 'bg-amber-500 hover:bg-amber-600 text-white'
              }`}
            >
              {isSaved ? <Check size={14} /> : <Save size={14} />}
              <span>{isSaved ? '已儲存至雲端' : '儲存規劃設定'}</span>
            </button>
          </div>
        </div>

        {/* 4 Summary Cards */}
        {aggregateStats && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-6 pt-6 border-t border-white/10">
            <div className="bg-white/5 backdrop-blur-sm p-4 rounded-2xl border border-white/10">
              <p className="text-[11px] font-bold text-indigo-300 uppercase tracking-wider">
                {horizonYears} 年後預估累積資產
              </p>
              <p className="text-2xl sm:text-3xl font-black text-emerald-400 mt-1 font-mono">
                ${Math.round(aggregateStats.finalWealth / 10000).toLocaleString()} <span className="text-xs text-white">萬元</span>
              </p>
              <p className="text-[10px] text-indigo-200 mt-1">含結餘年化 {annualInvestmentReturn}% 複利累積</p>
            </div>

            <div className="bg-white/5 backdrop-blur-sm p-4 rounded-2xl border border-white/10">
              <p className="text-[11px] font-bold text-indigo-300 uppercase tracking-wider">
                期間總家庭收入
              </p>
              <p className="text-2xl sm:text-3xl font-black text-white mt-1 font-mono">
                ${Math.round(aggregateStats.totalIncomeAll / 10000).toLocaleString()} <span className="text-xs text-indigo-200">萬元</span>
              </p>
              <p className="text-[10px] text-indigo-200 mt-1">夫妻薪資成長 + 其他收入總和</p>
            </div>

            <div className="bg-white/5 backdrop-blur-sm p-4 rounded-2xl border border-white/10">
              <p className="text-[11px] font-bold text-indigo-300 uppercase tracking-wider">
                期間總家庭支出
              </p>
              <p className="text-2xl sm:text-3xl font-black text-rose-300 mt-1 font-mono">
                ${Math.round(aggregateStats.totalExpenseAll / 10000).toLocaleString()} <span className="text-xs text-indigo-200">萬元</span>
              </p>
              <p className="text-[10px] text-indigo-200 mt-1">生活 + 浮動保險 + 育兒學費 + 里程碑</p>
            </div>

            <div className="bg-white/5 backdrop-blur-sm p-4 rounded-2xl border border-white/10">
              <p className="text-[11px] font-bold text-indigo-300 uppercase tracking-wider">
                平均年度結餘率
              </p>
              <p className="text-2xl sm:text-3xl font-black text-amber-300 mt-1 font-mono">
                {aggregateStats.avgSurplusRate}%
              </p>
              <p className="text-[10px] text-indigo-200 mt-1">
                年均可存 ${Math.round(aggregateStats.avgAnnualSurplus / 10000).toLocaleString()} 萬
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Expandable Parameter Customization Drawer */}
      {isConfigOpen && (
        <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-lg space-y-6 animate-in fade-in">
          <div className="flex justify-between items-center pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 text-slate-800 font-black">
              <Sliders size={18} className="text-indigo-600" />
              <h3 className="text-base">長期規劃參數即時調校</h3>
            </div>
            <button
              onClick={() => {
                setMySalaryGrowthRate(2.5);
                setWifeSalaryGrowthRate(2.0);
                setInflationRate(1.5);
                setAnnualInvestmentReturn(4.0);
                setChildStages(DEFAULT_CHILD_STAGES);
              }}
              className="text-xs text-slate-400 hover:text-indigo-600 flex items-center gap-1 font-bold"
            >
              <RotateCcw size={12} /> 重設預設參數
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs font-bold text-slate-700">
            {/* 1. Career Salary Growth */}
            <div className="bg-indigo-50/50 p-4 rounded-2xl border border-indigo-100 space-y-3">
              <div className="flex items-center gap-2 text-indigo-900 font-black text-sm">
                <Wallet size={16} className="text-indigo-600" />
                <span>薪資與職涯成長</span>
              </div>

              <div>
                <label className="block mb-1 text-slate-600">本人初始年實領薪資 (元)</label>
                <input
                  type="number"
                  value={myBaseAnnualSalary}
                  onChange={(e) => setMyBaseAnnualSalary(Number(e.target.value) || 0)}
                  className="w-full p-2 bg-white border border-indigo-200 rounded-xl font-mono text-sm"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1 text-slate-600">
                  <span>本人薪資年增率 (俸點跳級/調薪)</span>
                  <span className="text-indigo-600 font-black">{mySalaryGrowthRate}% / 年</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="8"
                  step="0.5"
                  value={mySalaryGrowthRate}
                  onChange={(e) => setMySalaryGrowthRate(parseFloat(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>

              <div>
                <label className="block mb-1 text-slate-600">配偶初始年實領薪資 (元)</label>
                <input
                  type="number"
                  value={wifeBaseAnnualSalary}
                  onChange={(e) => setWifeBaseAnnualSalary(Number(e.target.value) || 0)}
                  className="w-full p-2 bg-white border border-indigo-200 rounded-xl font-mono text-sm"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1 text-slate-600">
                  <span>配偶薪資年增率</span>
                  <span className="text-indigo-600 font-black">{wifeSalaryGrowthRate}% / 年</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="8"
                  step="0.5"
                  value={wifeSalaryGrowthRate}
                  onChange={(e) => setWifeSalaryGrowthRate(parseFloat(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>
            </div>

            {/* 2. Floating Insurance & Inflation */}
            <div className="bg-sky-50/50 p-4 rounded-2xl border border-sky-100 space-y-3">
              <div className="flex items-center gap-2 text-sky-900 font-black text-sm">
                <ShieldCheck size={16} className="text-sky-600" />
                <span>浮動保險與通膨假設</span>
              </div>

              <div className="p-3 bg-white border border-sky-200 rounded-xl space-y-2">
                <label className="flex items-center gap-2 cursor-pointer text-slate-800 font-bold">
                  <input
                    type="checkbox"
                    checked={linkInsuranceDb}
                    onChange={(e) => setLinkInsuranceDb(e.target.checked)}
                    className="w-4 h-4 rounded text-sky-600 accent-sky-600"
                  />
                  <span>即時連動保險模組資料庫</span>
                </label>
                <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
                  {linkInsuranceDb 
                    ? `已自動讀取 ${activeInsurances.length} 張保單，依年齡精算自然費率（如 XDC 隨年齡調升）及限期繳費滿期歸零。`
                    : '採用固定基準保費與年化成長率進行推估。'}
                </p>
              </div>

              {!linkInsuranceDb && (
                <div>
                  <label className="block mb-1 text-slate-600">自訂家庭首年保險總額 (元)</label>
                  <input
                    type="number"
                    value={customBaseInsurancePremium}
                    onChange={(e) => setCustomBaseInsurancePremium(Number(e.target.value) || 0)}
                    className="w-full p-2 bg-white border border-sky-200 rounded-xl font-mono text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block mb-1 text-slate-600">家庭日常基礎生活開銷 (年)</label>
                <input
                  type="number"
                  value={baseAnnualLivingExpense}
                  onChange={(e) => setBaseAnnualLivingExpense(Number(e.target.value) || 0)}
                  className="w-full p-2 bg-white border border-sky-200 rounded-xl font-mono text-sm"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1 text-slate-600">
                  <span>生活通膨年率 (CPI)</span>
                  <span className="text-sky-700 font-black">{inflationRate}% / 年</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="5"
                  step="0.5"
                  value={inflationRate}
                  onChange={(e) => setInflationRate(parseFloat(e.target.value))}
                  className="w-full accent-sky-600"
                />
              </div>
            </div>

            {/* 3. Wealth Accumulation & Milestones */}
            <div className="bg-emerald-50/50 p-4 rounded-2xl border border-emerald-100 space-y-3">
              <div className="flex items-center gap-2 text-emerald-900 font-black text-sm">
                <TrendingUp size={16} className="text-emerald-600" />
                <span>資產複利累積與投資</span>
              </div>

              <div>
                <label className="block mb-1 text-slate-600">初始流動資產 (存款+股票現值)</label>
                <input
                  type="number"
                  value={initialAssets}
                  onChange={(e) => setInitialAssets(Number(e.target.value) || 0)}
                  className="w-full p-2 bg-white border border-emerald-200 rounded-xl font-mono text-sm"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1 text-slate-600">
                  <span>年度結餘投資報酬率</span>
                  <span className="text-emerald-700 font-black">{annualInvestmentReturn}% / 年</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="8"
                  step="0.5"
                  value={annualInvestmentReturn}
                  onChange={(e) => setAnnualInvestmentReturn(parseFloat(e.target.value))}
                  className="w-full accent-emerald-600"
                />
                <span className="text-[10px] text-slate-400">設 0% 為純存現金，4%~6% 為穩健指數投資</span>
              </div>

              <div>
                <label className="block mb-1 text-slate-600">小孩起始年齡 (當前)</label>
                <input
                  type="number"
                  min="0"
                  max="18"
                  value={childStartAge}
                  onChange={(e) => setChildStartAge(Number(e.target.value) || 0)}
                  className="w-full p-2 bg-white border border-emerald-200 rounded-xl font-mono text-sm"
                />
              </div>
            </div>
          </div>

          {/* Child Stage Cost Configuration */}
          <div className="space-y-3 pt-3 border-t border-slate-100">
            <div className="flex items-center gap-2 font-black text-slate-800 text-sm">
              <Baby size={16} className="text-amber-500" />
              <span>小朋友各階段支出與補助設定 (保母 ➔ 幼兒園 ➔ 升學階段)</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {childStages.map(stage => {
                const netMonthly = Math.max(0, stage.monthlyGrossCost + stage.extraMonthlyCost - stage.monthlySubsidy);
                return (
                  <div key={stage.id} className="p-3.5 bg-amber-50/40 border border-amber-200/80 rounded-2xl space-y-2 text-xs">
                    <div className="flex justify-between items-center font-black text-amber-950">
                      <span className="flex items-center gap-1.5">
                        <span>{stage.icon}</span>
                        <span>{stage.name}</span>
                      </span>
                      <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded-lg text-[10px]">
                        {stage.startAge}~{stage.endAge} 歲
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500">{stage.description}</p>

                    <div className="grid grid-cols-2 gap-2 pt-1 font-bold">
                      <div>
                        <label className="block text-[10px] text-slate-500">每月學費/保母</label>
                        <input
                          type="number"
                          value={stage.monthlyGrossCost}
                          onChange={(e) => handleUpdateStage(stage.id, { monthlyGrossCost: Number(e.target.value) || 0 })}
                          className="w-full p-1.5 bg-white border border-amber-200 rounded-lg font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-emerald-600">每月政府補助</label>
                        <input
                          type="number"
                          value={stage.monthlySubsidy}
                          onChange={(e) => handleUpdateStage(stage.id, { monthlySubsidy: Number(e.target.value) || 0 })}
                          className="w-full p-1.5 bg-white border border-emerald-200 rounded-lg font-mono text-xs text-emerald-700"
                        />
                      </div>
                    </div>

                    <div className="flex justify-between items-center pt-1 border-t border-amber-200/50 text-[11px]">
                      <span className="text-slate-500">每月淨負擔：</span>
                      <span className="font-black text-amber-900 font-mono">
                        ${netMonthly.toLocaleString()} / 月 (${(netMonthly * 12 / 10000).toFixed(1)}萬/年)
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Milestone One-Time Outlays */}
          <div className="space-y-3 pt-3 border-t border-slate-100">
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2 font-black text-slate-800 text-sm">
                <Car size={16} className="text-purple-600" />
                <span>階段性大額里程碑支出 (購車、購屋裝潢、出國等)</span>
              </div>
              <button
                onClick={() => setIsAddingMilestone(true)}
                className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1"
              >
                <Plus size={13} />
                <span>新增事件</span>
              </button>
            </div>

            {/* List Milestones */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {milestones.map(m => (
                <div key={m.id} className="p-3 bg-purple-50/40 border border-purple-200/80 rounded-2xl flex justify-between items-start text-xs">
                  <div>
                    <div className="flex items-center gap-1 font-black text-purple-900">
                      <span>{m.year} 年</span>
                      <span className="text-[10px] px-1.5 py-0.2 bg-purple-100 rounded-md font-bold">
                        {m.category === 'car' ? '車輛' : m.category === 'home' ? '房屋' : '旅遊'}
                      </span>
                    </div>
                    <p className="text-slate-700 font-bold mt-0.5">{m.title}</p>
                    <p className="text-sm font-black text-purple-700 font-mono mt-1">
                      ${(m.amount / 10000).toLocaleString()} 萬元
                    </p>
                  </div>
                  <button
                    onClick={() => handleDeleteMilestone(m.id)}
                    className="text-slate-300 hover:text-rose-500 p-1"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>

            {isAddingMilestone && (
              <div className="p-4 bg-purple-50 border border-purple-200 rounded-2xl space-y-3 text-xs font-bold animate-in fade-in">
                <p className="text-purple-900 font-black">新增里程碑大額開銷</p>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block mb-1 text-slate-600">支出年份</label>
                    <input
                      type="number"
                      value={newMilestone.year}
                      onChange={(e) => setNewMilestone({ ...newMilestone, year: Number(e.target.value) })}
                      className="w-full p-2 bg-white border border-purple-200 rounded-xl"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block mb-1 text-slate-600">事件名稱</label>
                    <input
                      type="text"
                      placeholder="如: 購置休旅車、換屋自備款..."
                      value={newMilestone.title}
                      onChange={(e) => setNewMilestone({ ...newMilestone, title: e.target.value })}
                      className="w-full p-2 bg-white border border-purple-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 text-slate-600">金額 (元)</label>
                    <input
                      type="number"
                      value={newMilestone.amount}
                      onChange={(e) => setNewMilestone({ ...newMilestone, amount: Number(e.target.value) })}
                      className="w-full p-2 bg-white border border-purple-200 rounded-xl font-mono"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    onClick={() => setIsAddingMilestone(false)}
                    className="px-3 py-1.5 text-slate-500 font-bold"
                  >
                    取消
                  </button>
                  <button
                    onClick={handleAddMilestone}
                    className="px-4 py-1.5 bg-purple-600 text-white rounded-xl font-black"
                  >
                    加入里程碑
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Visual Chart Navigation Tabs */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <BarChart3 size={20} className="text-indigo-600" />
            <h3 className="text-lg font-black text-slate-800">歷年財務動態走勢模擬</h3>
          </div>

          <div className="flex bg-slate-100 p-1 rounded-2xl text-xs font-black">
            <button
              onClick={() => setChartType('cashflow')}
              className={`px-3.5 py-1.5 rounded-xl transition-all ${
                chartType === 'cashflow' 
                  ? 'bg-white text-indigo-700 shadow-sm' 
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              總收入 vs 總支出與結餘
            </button>
            <button
              onClick={() => setChartType('breakdown')}
              className={`px-3.5 py-1.5 rounded-xl transition-all ${
                chartType === 'breakdown' 
                  ? 'bg-white text-indigo-700 shadow-sm' 
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              支出結構 (保險/保母/生活)
            </button>
            <button
              onClick={() => setChartType('wealth')}
              className={`px-3.5 py-1.5 rounded-xl transition-all ${
                chartType === 'wealth' 
                  ? 'bg-white text-indigo-700 shadow-sm' 
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              家庭淨資產累積軌跡
            </button>
          </div>
        </div>

        {/* Chart Rendering */}
        <div className="h-80 w-full">
          {chartType === 'cashflow' && (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={projectionData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="year" tickLine={false} axisLine={{ stroke: '#cbd5e1' }} tick={{ fontSize: 11, fontWeight: 600 }} />
                <YAxis 
                  tickLine={false} 
                  axisLine={{ stroke: '#cbd5e1' }} 
                  tick={{ fontSize: 11, fontWeight: 600 }} 
                  tickFormatter={(val) => `${Math.round(val / 10000)}萬`} 
                />
                <Tooltip 
                  formatter={(value: any) => [`$${Number(value).toLocaleString()} 元`, '']}
                  labelFormatter={(label) => `${label} 年度收支模擬`}
                  contentStyle={{ backgroundColor: 'white', borderRadius: '1rem', border: '1px solid #e2e8f0', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
                />
                <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: '12px', fontWeight: 'bold' }} />
                <Bar dataKey="totalIncome" name="家庭總收入" fill="#6366f1" radius={[6, 6, 0, 0]} maxBarSize={30} />
                <Bar dataKey="totalExpense" name="家庭總支出" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={30} />
                <Line type="monotone" dataKey="annualSurplus" name="年度淨結餘" stroke="#10b981" strokeWidth={3} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          )}

          {chartType === 'breakdown' && (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={projectionData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="year" tickLine={false} axisLine={{ stroke: '#cbd5e1' }} tick={{ fontSize: 11, fontWeight: 600 }} />
                <YAxis 
                  tickLine={false} 
                  axisLine={{ stroke: '#cbd5e1' }} 
                  tick={{ fontSize: 11, fontWeight: 600 }} 
                  tickFormatter={(val) => `${Math.round(val / 10000)}萬`} 
                />
                <Tooltip 
                  formatter={(value: any) => [`$${Number(value).toLocaleString()} 元`, '']}
                  contentStyle={{ backgroundColor: 'white', borderRadius: '1rem', border: '1px solid #e2e8f0', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
                />
                <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: '12px', fontWeight: 'bold' }} />
                <Area type="monotone" dataKey="livingExpense" stackId="1" name="基礎生活開支 (含通膨)" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.6} />
                <Area type="monotone" dataKey="childNetExpense" stackId="1" name="小孩階段教育學費 (保母/幼兒園/補習)" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.6} />
                <Area type="monotone" dataKey="insuranceCost" stackId="1" name="浮動保險費用 (隨年齡與費率)" stroke="#06b6d4" fill="#06b6d4" fillOpacity={0.6} />
                <Area type="monotone" dataKey="milestoneCost" stackId="1" name="大額里程碑支出 (購車/購屋)" stroke="#a855f7" fill="#a855f7" fillOpacity={0.6} />
              </AreaChart>
            </ResponsiveContainer>
          )}

          {chartType === 'wealth' && (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={projectionData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="wealthGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="year" tickLine={false} axisLine={{ stroke: '#cbd5e1' }} tick={{ fontSize: 11, fontWeight: 600 }} />
                <YAxis 
                  tickLine={false} 
                  axisLine={{ stroke: '#cbd5e1' }} 
                  tick={{ fontSize: 11, fontWeight: 600 }} 
                  tickFormatter={(val) => `${Math.round(val / 10000)}萬`} 
                />
                <Tooltip 
                  formatter={(value: any) => [`$${Number(value).toLocaleString()} 元`, '']}
                  labelFormatter={(label) => `${label} 年累積家庭資產`}
                  contentStyle={{ backgroundColor: 'white', borderRadius: '1rem', border: '1px solid #e2e8f0', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
                />
                <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: '12px', fontWeight: 'bold' }} />
                <Area type="monotone" dataKey="cumulativeWealth" name="累積家庭淨資產 (含投資複利)" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#wealthGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Detailed Multi-Year Financial Matrix Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 bg-slate-50/70 border-b border-slate-200/80 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h3 className="text-base font-black text-slate-800">
              {horizonYears} 年期完整收支與資產累積數據表
            </h3>
            <p className="text-xs text-slate-500 font-medium">
              包含本人與配偶薪資成長、浮動保險費用、小孩各階段保母/幼兒園學雜費及年度淨結餘
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> 盈餘年度
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block ml-2" /> 赤字年度
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100/70 text-slate-600 font-bold border-b border-slate-200">
                <th className="py-3 px-4">年度 / 本人年齡</th>
                <th className="py-3 px-3">小孩階段與年齡</th>
                <th className="py-3 px-3 text-right">本人年薪</th>
                <th className="py-3 px-3 text-right">配偶年薪</th>
                <th className="py-3 px-3 text-right">家庭總收入</th>
                <th className="py-3 px-3 text-right text-sky-700 bg-sky-50/30">浮動保險費</th>
                <th className="py-3 px-3 text-right text-amber-700 bg-amber-50/30">小孩淨支出</th>
                <th className="py-3 px-3 text-right">基礎生活費</th>
                <th className="py-3 px-3 text-right">里程碑大額</th>
                <th className="py-3 px-3 text-right font-black">家庭總支出</th>
                <th className="py-3 px-3 text-right font-black">年度淨結餘</th>
                <th className="py-3 px-4 text-right font-black text-emerald-700 bg-emerald-50/30">累積資產</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {projectionData.map((row, index) => {
                const isSurplusPositive = row.annualSurplus >= 0;
                const hasMilestone = row.milestones && row.milestones.length > 0;

                return (
                  <tr 
                    key={row.year} 
                    className={`hover:bg-slate-50/80 transition-colors ${
                      index % 2 === 1 ? 'bg-slate-50/30' : ''
                    }`}
                  >
                    {/* Year & Age */}
                    <td className="py-3 px-4 font-bold text-slate-800 whitespace-nowrap">
                      <span>{row.year} 年</span>
                      <span className="text-[11px] text-slate-400 ml-1.5 font-normal">({row.myAge}歲)</span>
                    </td>

                    {/* Child Age & Stage Badge */}
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200/60">
                        <span>{row.childStage.icon}</span>
                        <span>{row.childAge}歲 {row.childStage.name.split(' ')[0]}</span>
                      </span>
                    </td>

                    {/* My Salary */}
                    <td className="py-3 px-3 text-right font-mono font-bold text-slate-700">
                      ${Math.round(row.mySalary).toLocaleString()}
                    </td>

                    {/* Wife Salary */}
                    <td className="py-3 px-3 text-right font-mono font-bold text-slate-700">
                      ${Math.round(row.wifeSalary).toLocaleString()}
                    </td>

                    {/* Total Income */}
                    <td className="py-3 px-3 text-right font-mono font-black text-indigo-700">
                      ${Math.round(row.totalIncome).toLocaleString()}
                    </td>

                    {/* Dynamic Insurance Cost */}
                    <td className="py-3 px-3 text-right font-mono font-bold text-sky-800 bg-sky-50/30">
                      ${Math.round(row.insuranceCost).toLocaleString()}
                    </td>

                    {/* Child Net Expense */}
                    <td className="py-3 px-3 text-right font-mono font-bold text-amber-800 bg-amber-50/30">
                      ${Math.round(row.childNetExpense).toLocaleString()}
                    </td>

                    {/* Living Expense */}
                    <td className="py-3 px-3 text-right font-mono text-slate-600">
                      ${Math.round(row.livingExpense).toLocaleString()}
                    </td>

                    {/* Milestone */}
                    <td className="py-3 px-3 text-right font-mono">
                      {hasMilestone ? (
                        <span className="inline-block px-1.5 py-0.5 bg-purple-100 text-purple-800 rounded font-black text-[11px]" title={row.milestones.map((m: any) => m.title).join(', ')}>
                          ${Math.round(row.milestoneCost).toLocaleString()}
                        </span>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>

                    {/* Total Expense */}
                    <td className="py-3 px-3 text-right font-mono font-black text-slate-900">
                      ${Math.round(row.totalExpense).toLocaleString()}
                    </td>

                    {/* Annual Surplus */}
                    <td className="py-3 px-3 text-right font-mono font-black">
                      <span className={`px-2 py-0.5 rounded-lg ${
                        isSurplusPositive 
                          ? 'bg-emerald-50 text-emerald-700' 
                          : 'bg-rose-50 text-rose-700'
                      }`}>
                        {isSurplusPositive ? '+' : ''}${Math.round(row.annualSurplus).toLocaleString()}
                      </span>
                    </td>

                    {/* Cumulative Wealth */}
                    <td className="py-3 px-4 text-right font-mono font-black text-emerald-800 bg-emerald-50/30">
                      ${Math.round(row.cumulativeWealth / 10000).toLocaleString()} 萬
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
