import React, { useState, useMemo } from 'react';
import { 
  ResponsiveContainer, 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend 
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import { Insurance, InsuranceProfile } from '../types';
import { generatePolicyTrend } from '../data/insuranceConstants';
import { calculateProductPremium, parseRateTable } from './InsurancePolicyContent';

interface Props {
  insurances: Insurance[];
  activeProfile: InsuranceProfile;
}

const POLICY_COLORS: Record<string, string> = {
  '年繳總保費': '#f59e0b', // Amber/orange
  'DCF': '#f43f5e',      // Rose/pink
  'XDE': '#8b5cf6',      // Purple
  'XHD': '#ec4899',      // Pink/magenta
  'XHO': '#f472b6',      // Light pink
  'NIR': '#a855f7',      // Violet
  'XTK': '#b45309',      // Dark amber
  'XAB': '#d97706',      // Ochre
  'XMBN': '#10b981',     // Emerald
  'XCF': '#84cc16',      // Lime green
  'XHR': '#0284c7',      // Sky
};

const FALLBACK_PALETTE = [
  '#f43f5e', '#8b5cf6', '#ec4899', '#f472b6', '#a855f7', 
  '#b45309', '#d97706', '#10b981', '#84cc16', '#0284c7', '#6366f1'
];

export const InsuranceTrendAndMatrix: React.FC<Props> = ({
  insurances,
  activeProfile
}) => {
  const [isCumulative, setIsCumulative] = useState(false);
  const [viewBy, setViewBy] = useState<'product' | 'type'>('product');
  const [ageWindow, setAgeWindow] = useState<'first30' | 'next30'>('first30');
  const [selectedMatrixTab, setSelectedMatrixTab] = useState<string>('total');

  // Filter policies for active profile
  const profilePolicies = useMemo(() => {
    return insurances.filter(ins => {
      if (ins.targetPerson) {
        return ins.targetPerson === activeProfile.name || ins.targetPersonId === activeProfile.id;
      }
      return activeProfile.name === '本人' || activeProfile.relationship === 'self';
    });
  }, [insurances, activeProfile]);

  // Extract unique policy keys + short display labels
  const policyList = useMemo(() => {
    const usedLabels = new Map<string, number>();
    return profilePolicies.map((ins, idx) => {
      let baseCode = (ins.code || '').trim();
      if (!baseCode) {
        const match = ins.name.match(/\(([A-Za-z0-9]+)\)/);
        baseCode = match ? match[1] : (ins.name.length > 6 ? ins.name.slice(0, 5) : ins.name);
      }
      const seenCount = usedLabels.get(baseCode) || 0;
      usedLabels.set(baseCode, seenCount + 1);
      const displayCode = seenCount > 0 ? `${baseCode} #${seenCount + 1}` : baseCode;
      const color = POLICY_COLORS[baseCode] || FALLBACK_PALETTE[idx % FALLBACK_PALETTE.length];
      return {
        id: ins.id,
        name: ins.name,
        code: displayCode,
        baseCode,
        color,
        policy: ins
      };
    });
  }, [profilePolicies]);

  // Determine real policy premium progression per age
  const agePremiumData = useMemo(() => {
    const startAge = Math.max(0, activeProfile.age ?? 0);
    const maxAge = Math.min(85, startAge + 70);
    const gender = activeProfile.gender || '男';

    const rows: { age: number; [key: string]: number }[] = [];
    const policyTrends: Record<string, { age: number; premium: number }[]> = {};

    policyList.forEach(item => {
      const rateTable = parseRateTable(item.policy);
      const isNatural = item.policy.rateType === 'natural' || rateTable.length > 0;
      const termNum = parseInt((item.policy.planTerm || '').replace(/\D/g, ''), 10) || (item.policy.policyCategory === 'main' ? 20 : 1);

      if (isNatural && rateTable.length > 0) {
        const trend: { age: number; premium: number }[] = [];
        for (let age = startAge; age < maxAge; age++) {
          const prem = calculateProductPremium(
            item.policy,
            age,
            gender,
            item.policy.planCoverage || `${item.policy.defaultCoverage || 100} 萬`
          );
          trend.push({ age, premium: prem });
        }
        policyTrends[item.code] = trend;
        return;
      }

      // Level/fixed-rate or custom policy: respect current firstYearPremium
      let trend: { age: number; premium: number }[] = [];
      if (item.policy.premiumTrendJSON && !item.policy.firstYearPremium) {
        try {
          trend = JSON.parse(item.policy.premiumTrendJSON);
        } catch {
          // ignore
        }
      }
      if (trend.length === 0) {
        trend = generatePolicyTrend(item.baseCode, item.policy.firstYearPremium || 0, startAge, termNum);
      }
      policyTrends[item.code] = trend;
    });

    for (let age = startAge; age < maxAge; age++) {
      const row: any = { age };
      let total = 0;

      policyList.forEach(item => {
        const trend = policyTrends[item.code] || [];
        const found = trend.find(t => t.age === age);
        const prem = found ? found.premium : 0;
        row[item.code] = prem;
        total += prem;
      });

      row['年繳總保費'] = total;
      rows.push(row);
    }

    return rows;
  }, [policyList, activeProfile]);

  // Chart data based on cumulative vs annual and age window
  const chartData = useMemo(() => {
    const startIdx = ageWindow === 'first30' ? 0 : 30;
    const windowSlice = agePremiumData.slice(startIdx, startIdx + 30);

    if (!isCumulative) {
      return windowSlice;
    }

    let runningTotal = 0;
    const runningPolicyTotals: Record<string, number> = {};
    policyList.forEach(p => { runningPolicyTotals[p.code] = 0; });

    return agePremiumData.map((row) => {
      runningTotal += row['年繳總保費'] || 0;
      const cumRow: any = { age: row.age, '年繳總保費': runningTotal };
      policyList.forEach(p => {
        runningPolicyTotals[p.code] += (row[p.code] || 0);
        cumRow[p.code] = runningPolicyTotals[p.code];
      });
      return cumRow;
    }).slice(startIdx, startIdx + 30);
  }, [agePremiumData, isCumulative, ageWindow, policyList]);

  // Age matrix table (ages 0 to 69 in rows of 10 years)
  const matrixAgesGroups = useMemo(() => {
    const isBaby = activeProfile.name === '李屁寶' || activeProfile.relationship === 'child';
    const baseAge = isBaby ? 0 : Math.floor((activeProfile.age || 0) / 10) * 10;
    const groups: { startAge: number; ages: number[] }[] = [];

    for (let g = 0; g < 7; g++) {
      const gStart = baseAge + g * 10;
      if (gStart > 80) break;
      const agesInGroup: number[] = [];
      for (let a = 0; a < 10; a++) {
        agesInGroup.push(gStart + a);
      }
      groups.push({ startAge: gStart, ages: agesInGroup });
    }
    return groups;
  }, [activeProfile]);

  // Get value for a given age and active tab in matrix
  const getMatrixValue = (age: number) => {
    const row = agePremiumData.find(r => r.age === age);
    if (!row) return 0;
    if (selectedMatrixTab === 'total') {
      return row['年繳總保費'] || 0;
    }
    return row[selectedMatrixTab] || 0;
  };

  return (
    <div className="space-y-8">
      {/* 1. Trend Chart Section matching screenshot 3 */}
      <div className="space-y-4">
        {/* Chart Top Controls Toolbar */}
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsCumulative(!isCumulative)}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border transition-all shadow-2xs ${
                isCumulative 
                  ? 'bg-amber-500 text-white border-amber-600 font-black' 
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <TrendingUp size={14} />
              {isCumulative ? '查看每年保費' : '累積保費'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={viewBy}
              onChange={e => setViewBy(e.target.value as any)}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 outline-none cursor-pointer shadow-2xs"
            >
              <option value="product">依商品呈現保費</option>
              <option value="type">依險種呈現保費</option>
            </select>
          </div>
        </div>

        {/* Chart Container Card */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs p-5 sm:p-8">
          <div className="flex justify-end mb-4">
            <button
              onClick={() => setAgeWindow(ageWindow === 'first30' ? 'next30' : 'first30')}
              className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:text-sky-700 flex items-center gap-1 transition-colors"
            >
              {ageWindow === 'first30' ? '查看 30 年後保費走勢 >' : '< 返回前 30 年保費走勢'}
            </button>
          </div>

          {/* Recharts Multi-line chart */}
          <div className="h-[360px] sm:h-[420px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 25 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis 
                  dataKey="age" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                  tickFormatter={(val) => `${val}`}
                />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                  tickFormatter={(val) => val.toLocaleString()}
                  domain={[0, 'auto']}
                />
                
                {/* Custom Tooltip Matching Screenshot 3 */}
                <Tooltip 
                  content={({ active, payload, label }) => {
                    if (active && payload && payload.length) {
                      const totalRow = payload.find(p => p.dataKey === '年繳總保費');
                      const totalVal = totalRow ? (totalRow.value as number) : 0;
                      const otherItems = payload.filter(p => p.dataKey !== '年繳總保費');

                      return (
                        <div className="bg-stone-800 text-white rounded-2xl p-4 shadow-2xl border border-stone-700 text-xs min-w-[210px] space-y-2 pointer-events-none">
                          <p className="font-bold text-stone-200 border-b border-stone-700 pb-1.5 text-sm">
                            {label} 歲每年應繳保費
                          </p>
                          <div className="flex items-center justify-between font-black text-amber-400 py-0.5">
                            <span className="flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 rounded bg-amber-400"></span>
                              年繳總保費 :
                            </span>
                            <span>{totalVal.toLocaleString()} 元</span>
                          </div>
                          <div className="space-y-1 pt-1 max-h-48 overflow-y-auto">
                            {otherItems.map((item: any) => (
                              <div key={item.dataKey} className="flex items-center justify-between text-stone-300 font-medium">
                                <span className="flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }}></span>
                                  {item.dataKey} :
                                </span>
                                <span>{(item.value as number)?.toLocaleString()} 元</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />

                {/* Total Annual Premium Line */}
                <Line 
                  type="monotone" 
                  dataKey="年繳總保費" 
                  stroke="#f59e0b" 
                  strokeWidth={2.5} 
                  dot={{ r: 3.5, fill: '#f59e0b', strokeWidth: 1, stroke: '#fff' }} 
                  activeDot={{ r: 6, fill: '#f59e0b' }} 
                />

                {/* Individual Policy Lines */}
                {policyList.map(item => (
                  <Line 
                    key={item.code} 
                    type="monotone" 
                    dataKey={item.code} 
                    stroke={item.color} 
                    strokeWidth={1.5} 
                    dot={{ r: 2.5, fill: item.color }} 
                    activeDot={{ r: 5 }} 
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Bottom Legend */}
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
              <span>年繳總保費</span>
            </div>
            {policyList.map(item => (
              <div key={item.code} className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }}></span>
                <span>{item.code}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 2. Age-by-Age Matrix Table Section */}
      <div className="space-y-4">
        {/* Tab Buttons for Total or Individual Policy Filter */}
        <div className="flex flex-wrap gap-2 overflow-x-auto pb-1 custom-scrollbar">
          <button
            onClick={() => setSelectedMatrixTab('total')}
            className={`px-5 py-2 rounded-xl text-xs font-black transition-all shadow-2xs shrink-0 ${
              selectedMatrixTab === 'total'
                ? 'bg-amber-500 text-white'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            年繳總保費
          </button>
          {policyList.map(item => (
            <button
              key={item.code}
              onClick={() => setSelectedMatrixTab(item.code)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-2xs shrink-0 ${
                selectedMatrixTab === item.code
                  ? 'bg-amber-500 text-white font-black'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {item.code}
            </button>
          ))}
        </div>

        {/* Matrix Grid Table Card */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[700px] divide-y divide-slate-100 dark:divide-slate-800">
              {matrixAgesGroups.map(group => (
                <div key={group.startAge} className="p-4 sm:p-5 hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                  {/* Ages Header Row */}
                  <div className="grid grid-cols-10 gap-2 mb-2 text-center">
                    {group.ages.map(age => (
                      <div 
                        key={age} 
                        className={`text-xs font-bold tabular-nums ${
                          age === (activeProfile.age ?? 0) 
                            ? 'text-amber-600 dark:text-amber-400 font-black' 
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {age} 歲
                      </div>
                    ))}
                  </div>

                  {/* Amounts Row for this 10-year range */}
                  <div className="grid grid-cols-10 gap-2 text-center font-mono tabular-nums">
                    {group.ages.map(age => {
                      const val = getMatrixValue(age);
                      return (
                        <div key={age} className="text-xs font-medium text-slate-700 dark:text-slate-200">
                          {val.toLocaleString()} 元
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
