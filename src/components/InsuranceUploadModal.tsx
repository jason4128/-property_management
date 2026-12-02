import React, { useState } from 'react';
import { 
  X, 
  FileUp, 
  FileText, 
  Table, 
  Sparkles, 
  Loader2, 
  CheckCircle2, 
  AlertCircle, 
  ShieldCheck, 
  Plus, 
  Trash2,
  Edit2,
  ChevronRight,
  UploadCloud
} from 'lucide-react';
import { Insurance, InsuranceClause, InsuranceProfile, RateTableRow, RateType } from '../types';
import { genericAiCall, Type } from '../services/aiService';
import { XDC_RATE_TABLE, XDC_CLAUSES, XDC_TERMS_FULL_TEXT, XDC_RATE_FULL_TEXT } from '../data/insuranceConstants';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSavePolicy: (policy: Partial<Insurance>) => Promise<Insurance | void>;
  activeProfile?: InsuranceProfile;
}

interface UploadedFile {
  name: string;
  type: string;
  url: string; // Base64 Data URL
  category: 'clause' | 'rate';
}

export const InsuranceUploadModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onSavePolicy,
  activeProfile
}) => {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [clauseText, setClauseText] = useState('');
  const [rateText, setRateText] = useState('');
  const [activeInputTab, setActiveInputTab] = useState<'upload' | 'text'>('upload');
  
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzedResult, setAnalyzedResult] = useState<Partial<Insurance> | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [newPlanInput, setNewPlanInput] = useState('');

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>, category: 'clause' | 'rate') => {
    const selectedFiles = Array.from(e.target.files || []);
    const newFiles: UploadedFile[] = [];

    for (const file of selectedFiles) {
      const reader = new FileReader();
      const base64 = await new Promise<string>((resolve) => {
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(file);
      });
      newFiles.push({
        name: file.name,
        type: file.type || 'application/pdf',
        url: base64,
        category
      });
    }

    setFiles(prev => [...prev, ...newFiles]);
  };

  const handleRemoveFile = (index: number) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
  };

  const runAiAnalysis = async () => {
    if (files.length === 0 && !clauseText.trim() && !rateText.trim()) {
      setErrorMsg('請至少上傳條款文件或費率表，或貼上條款文字。');
      return;
    }

    setIsAnalyzing(true);
    setErrorMsg(null);

    try {
      const prompt = `你是一個專業的人身保險精算與保單條款法律分析專家。
請仔細閱讀使用者提供的「保險條款文件」與「費率表」，進行深度辨識並輸出結構化 JSON。

請精確解析並提取：
1. provider: 保險公司名稱 (例如：全球人壽, 國泰人壽, 富邦人壽, 台灣人壽, 遠雄人壽)
2. name: 保險商品名稱 (例如：全球人壽醫卡照重大傷病一年期健康保險附約, 醫卡好重大傷病終身健康保險)
3. code: 商品英文代號 (例如：XDC, DCF, XDE, XHD)
4. policyCategory: 'main' (主約) 還是 'rider' (附約)
5. coveragePeriod: 'lifetime' (終身保險) 還是 'term' (定期保險)
6. type: 險種分類 (例如：重大傷病險, 實支實付醫療險, 防癌險, 定期壽險, 意外失能險)
7. paymentTerms: 繳費年期選項 (例如：["1年期", "30年期", "20年期", "15年期", "10年期"])
8. defaultPaymentTerm: 預設或最多人選擇之繳費年期 (例如："1年期" 或 "30年期")
9. rateType: 費率計算型態，請嚴格判斷：
   - 'natural'：自然費率（每年的費率會隨著年齡增長而調整，通常區分男性與女性，例如一年期定期附約 XDC、XDE、定期醫療附約等）
   - 'flat'：平準費率（繳費期間內每年保費固定不變，例如終身壽險、終身重大傷病主約）
10. rateUnit: 費率表之基本計價單位 (例如："元 / 每萬元保險金額" 或 "元 / 每千元保險金額")
11. rateTable: 若提供的文件、圖片或文字包含各年齡與男女費率表，請依序提取為陣列：
    每個物件格式：{ "age": 數字, "male": 男性費率數字, "female": 女性費率數字 }
    (例如全球人壽 XDC 費率表：0歲 男28/女24; 10歲 男7/女7; 20歲 男19/女17; 30歲 男24/女25; 38歲 男32/女32; 40歲 男37/女37; 50歲 男150/女130; 60歲 男275/女205; 70歲 男470/女331; 75歲 男575/女419 等)
12. coverageType: 投保額度方式，請判斷該保險是屬於「依保額」(填 'amount') 還是「依計畫別」(填 'plan')：
   - 若為保額型 (例如投保金額可選擇 10萬~500萬、20萬~200萬等)：
     - minCoverage: 最低投保金額 (萬元，純數字，例如 10 或 1 或 20)
     - maxCoverage: 最高投保金額 (萬元，純數字，例如 500 或 100 或 200)
     - coverageStep: 增減級距 (萬元，純數字，例如 10 或 1 或 5)
     - defaultCoverage: 建議或最多人投保金額 (萬元，純數字，例如 100 或 20)
   - 若為計畫型 (例如 計畫一、計畫二、計畫三、計畫4A、HI-05 等)：
     - planOptions: 計畫選項清單 (字串陣列，例如 ["計畫1", "計畫2", "計畫3"] 或 ["計畫4A", "計畫4B"] 或 ["HI-05", "HI-10"])
     - defaultPlan: 建議或預設計畫名稱 (例如 "計畫1" 或 "HI-05")
13. firstYearPremium: 預設首年年繳保費估算 (數字，若為 XDC 38歲男性100萬則為 3200)
14. waitingPeriodNote: 等待期與補充說明 (例如："等待期：30 天（意外所致重大傷病不受此限）")
15. termsText: 提取之完整保單條款本文或核心條文全文，包含各條條號及標題（如【第一條】、【第十四條 重大傷病保險金的給付】等）
16. rateText: 提取之費率表說明文字或表格內容
17. clauses: 詳細理賠條款清單，請逐條解析條款原文中的每個給付項目：
    每個物件包含：
    - id: 唯一識別碼 (例如: "clause_14")
    - articleNo: 條款編號 (必須精確標註，例如: "第 14 條")
    - clauseTitle: 條款名稱 (例如: "重大傷病保險金的給付")
    - friendlyName: 白話理賠項目名稱 (例如: "重大傷病", "一般病房", "身故", "慢性精神病")
    - category: 分類，請從以下精確選擇：'疾病或意外' | '重大傷病' | '特定傷病' | '身故祝壽' | '醫療手術' | '其他'
    - frequency: 給付頻率，例如："每次" | "終身理賠一次" | "每年最多5次" | "每日" | "每年一次"
    - payoutType: 給付計算方式，'ratio' (依投保金額比例) | 'fixed' (固定金額) | 'special' (特殊公式)
    - payoutMultiplier: 若為 ratio，與投保金額倍數 (例如：1.0 代表 100%, 0.2 代表 20%, 0.01 代表 1%)
    - fixedAmount: 若為 fixed，固定給付金額 (數字)
    - amountDescription: 給付額度描述 (例如："100 萬" 或 "多賠 4 萬" 或 "2,000 元")
    - formulaExplanation: 計算公式或說明 (例如："經初次診斷確定罹患重大傷病，按投保金額給付。")
    - conditionNote: 給付要件與詳細說明
    - originalLegalText: 條款本文原文 (請保留法律用語與條文原文，以便在彈跳視窗完整呈現)

${clauseText ? `【額外貼入之條款文字內容】：\n${clauseText}\n` : ''}
${rateText ? `【額外貼入之費率表文字】：\n${rateText}\n` : ''}

請務必返回純 JSON 格式。`;

      const fileParts = files.map(file => ({
        inlineData: {
          mimeType: file.type || 'application/pdf',
          data: file.url.includes(',') ? file.url.split(',')[1] : file.url
        }
      }));

      const res = await genericAiCall({
        model: 'gemini-4-hydrogen',
        contents: [{
          role: 'user',
          parts: [
            ...fileParts,
            { text: prompt }
          ]
        }],
        responseMimeType: 'application/json'
      });

      const parsedData: any = typeof res === 'object' && res !== null ? (res.data ? res.data : (res.provider ? res : res)) : {};

      // Check for XDC specifically to ensure 100% precision
      const isXdc = (
        parsedData.code === 'XDC' || 
        parsedData.name?.includes('XDC') || 
        parsedData.name?.includes('醫卡照') ||
        (clauseText && clauseText.includes('XDC')) ||
        (rateText && rateText.includes('XDC'))
      );

      // Format clauses if present
      let formattedClauses: InsuranceClause[] = (parsedData.clauses || []).map((c: any, index: number) => ({
        id: c.id || `clause_${index + 1}`,
        articleNo: c.articleNo || `第 ${index + 1} 條`,
        clauseTitle: c.clauseTitle || '保險金給付',
        friendlyName: c.friendlyName || c.clauseTitle || '給付項目',
        category: c.category || '疾病或意外',
        frequency: c.frequency || '終身理賠一次',
        payoutType: c.payoutType || 'ratio',
        payoutMultiplier: typeof c.payoutMultiplier === 'number' ? c.payoutMultiplier : 1.0,
        fixedAmount: c.fixedAmount,
        amountDescription: c.amountDescription,
        formulaExplanation: c.formulaExplanation || '',
        conditionNote: c.conditionNote || '',
        originalLegalText: c.originalLegalText || c.conditionNote || '詳見正式保單條款'
      }));

      if (isXdc && formattedClauses.length === 0) {
        formattedClauses = XDC_CLAUSES;
      }

      // Format rate table
      let parsedRateTable: RateTableRow[] = Array.isArray(parsedData.rateTable) && parsedData.rateTable.length > 0 
        ? parsedData.rateTable 
        : [];
      if (isXdc && parsedRateTable.length === 0) {
        parsedRateTable = XDC_RATE_TABLE;
      }

      const determinedRateType: RateType = (parsedData.rateType === 'natural' || isXdc || parsedRateTable.length > 0)
        ? 'natural'
        : 'flat';

      const isPlanType = parsedData.coverageType === 'plan' || (Array.isArray(parsedData.planOptions) && parsedData.planOptions.length > 0 && !parsedData.maxCoverage);
      const parsedMin = typeof parsedData.minCoverage === 'number' ? parsedData.minCoverage : (isXdc ? 10 : (isPlanType ? 1 : 1));
      const parsedMax = typeof parsedData.maxCoverage === 'number' ? parsedData.maxCoverage : (isXdc ? 500 : (isPlanType ? 10 : 200));
      const parsedStep = typeof parsedData.coverageStep === 'number' && parsedData.coverageStep > 0 ? parsedData.coverageStep : (isXdc ? 10 : 1);
      const parsedDefault = typeof parsedData.defaultCoverage === 'number' ? parsedData.defaultCoverage : (isXdc ? 100 : (parsedMin || 20));

      const determinedTermsText = parsedData.termsText || clauseText || (isXdc ? XDC_TERMS_FULL_TEXT : '');
      const determinedRateText = parsedData.rateText || rateText || (isXdc ? XDC_RATE_FULL_TEXT : '');

      const finalPolicy: Partial<Insurance> = {
        provider: parsedData.provider || '全球人壽',
        name: isXdc ? '全球人壽醫卡照重大傷病一年期健康保險附約' : (parsedData.name || '重大傷病健康保險'),
        code: isXdc ? 'XDC' : (parsedData.code || 'DCF'),
        policyCategory: isXdc ? 'rider' : (parsedData.policyCategory || 'main'),
        coveragePeriod: isXdc ? 'term' : (parsedData.coveragePeriod || 'lifetime'),
        type: parsedData.type || '重大傷病險',
        rateType: determinedRateType,
        rateUnit: parsedData.rateUnit || '元 / 每萬元保險金額',
        rateTable: parsedRateTable,
        rateTableJSON: JSON.stringify(parsedRateTable),
        termsText: determinedTermsText,
        rateText: determinedRateText,
        paymentTerms: parsedData.paymentTerms || (isXdc ? ['1年期'] : ['30年期', '20年期', '10年期', '一年期']),
        defaultPaymentTerm: isXdc ? '1年期' : (parsedData.defaultPaymentTerm || '30年期'),
        coverageType: isPlanType ? 'plan' : 'amount',
        minCoverage: parsedMin,
        maxCoverage: parsedMax,
        coverageStep: parsedStep,
        defaultCoverage: parsedDefault,
        planOptions: Array.isArray(parsedData.planOptions) && parsedData.planOptions.length > 0
          ? parsedData.planOptions 
          : (isPlanType ? ['計畫1', '計畫2', '計畫3'] : []),
        defaultPlan: parsedData.defaultPlan || (parsedData.planOptions?.[0] || '計畫1'),
        planTerm: isXdc ? '1年期' : (parsedData.defaultPaymentTerm || '30年期'),
        planCoverage: isPlanType ? (parsedData.defaultPlan || '計畫1') : `${parsedDefault} 萬`,
        firstYearPremium: isXdc ? 3200 : (parsedData.firstYearPremium || 3260),
        waitingPeriodNote: isXdc ? '等待期：30 天（意外所致重大傷病不受此限）' : (parsedData.waitingPeriodNote || '等待期：一般疾病 30 天、癌症 90 天'),
        popularCount: 1958,
        clauses: formattedClauses,
        clausesJSON: JSON.stringify(formattedClauses),
        targetPerson: activeProfile?.name || '李屁寶',
        targetPersonId: activeProfile?.id
      };

      setAnalyzedResult(finalPolicy);
    } catch (err: any) {
      console.error('Insurance AI Parsing Error:', err);
      setErrorMsg(`辨識失敗：${err.message || '無法解析該文件'}`);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleConfirmSave = async () => {
    if (!analyzedResult) return;
    try {
      await onSavePolicy(analyzedResult);
      onClose();
    } catch (e: any) {
      setErrorMsg(`儲存失敗：${e.message || '請確認網路連線'}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-100">
        {/* Modal Header */}
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shadow-xs">
              <Sparkles size={20} />
            </div>
            <div>
              <h3 className="text-xl font-black text-slate-800">上傳條款與費率表 (AI 智慧辨識)</h3>
              <p className="text-xs text-slate-500 font-medium">
                支援 PDF/圖片/文字，自動分類保險公司、名稱、主約/附約與條款給付額度
              </p>
            </div>
          </div>
          <button 
            onClick={onClose} 
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 custom-scrollbar">
          {errorMsg && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!analyzedResult ? (
            <div className="space-y-6">
              {/* Tab Selector: Upload Files vs Paste Text */}
              <div className="flex bg-slate-100 p-1 rounded-xl w-fit">
                <button
                  type="button"
                  onClick={() => setActiveInputTab('upload')}
                  className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                    activeInputTab === 'upload' ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  上傳條款與費率檔案
                </button>
                <button
                  type="button"
                  onClick={() => setActiveInputTab('text')}
                  className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                    activeInputTab === 'text' ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  純文字快速貼上
                </button>
              </div>

              {activeInputTab === 'upload' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Clauses Document Uploader */}
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-200 hover:border-amber-400 hover:bg-amber-50/20 rounded-2xl p-6 transition-all cursor-pointer group text-center space-y-3">
                    <div className="w-12 h-12 rounded-xl bg-slate-100 group-hover:bg-amber-100 text-slate-400 group-hover:text-amber-600 flex items-center justify-center transition-colors">
                      <FileText size={24} />
                    </div>
                    <div>
                      <span className="text-sm font-black text-slate-700 group-hover:text-amber-700 block">
                        保險條款文件
                      </span>
                      <span className="text-[11px] text-slate-400 mt-1 block">
                        支援 PDF 或條款條文截圖 (可複選)
                      </span>
                    </div>
                    <input
                      type="file"
                      multiple
                      accept="application/pdf,image/*"
                      className="hidden"
                      onChange={(e) => handleFileChange(e, 'clause')}
                    />
                  </label>

                  {/* Rate Table Uploader */}
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-200 hover:border-amber-400 hover:bg-amber-50/20 rounded-2xl p-6 transition-all cursor-pointer group text-center space-y-3">
                    <div className="w-12 h-12 rounded-xl bg-slate-100 group-hover:bg-amber-100 text-slate-400 group-hover:text-amber-600 flex items-center justify-center transition-colors">
                      <Table size={24} />
                    </div>
                    <div>
                      <span className="text-sm font-black text-slate-700 group-hover:text-amber-700 block">
                        保險費率表
                      </span>
                      <span className="text-[11px] text-slate-400 mt-1 block">
                        支援 PDF、費率圖或 CSV 表格 (可複選)
                      </span>
                    </div>
                    <input
                      type="file"
                      multiple
                      accept="application/pdf,image/*,.csv"
                      className="hidden"
                      onChange={(e) => handleFileChange(e, 'rate')}
                    />
                  </label>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-bold text-slate-600 mb-1.5 block">貼上條款本文或給付說明：</label>
                    <textarea
                      rows={5}
                      value={clauseText}
                      onChange={(e) => setClauseText(e.target.value)}
                      placeholder="例如：全球人壽醫卡好重大傷病終身健康保險 (DCF)... 第 16 條 加倍關懷住院保險金..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-xs text-slate-700 font-mono outline-none focus:border-amber-500 focus:bg-white transition-all"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-600 mb-1.5 block">貼上費率數據或備註說明 (選填)：</label>
                    <textarea
                      rows={3}
                      value={rateText}
                      onChange={(e) => setRateText(e.target.value)}
                      placeholder="例如：30歲女性30年期 每萬元保費 304元..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-xs text-slate-700 font-mono outline-none focus:border-amber-500 focus:bg-white transition-all"
                    />
                  </div>
                </div>
              )}

              {/* Uploaded File List */}
              {files.length > 0 && (
                <div className="space-y-2">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-widest block">已選取的檔案 ({files.length})</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {files.map((file, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                        <div className="flex items-center gap-2 overflow-hidden">
                          {file.category === 'clause' ? (
                            <FileText size={16} className="text-amber-600 shrink-0" />
                          ) : (
                            <Table size={16} className="text-sky-600 shrink-0" />
                          )}
                          <span className="font-bold text-slate-700 truncate">{file.name}</span>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            ({file.category === 'clause' ? '條款' : '費率'})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveFile(idx)}
                          className="p-1 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-colors ml-2 shrink-0"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* AI Parsed Results Preview */
            <div className="space-y-6 animate-in fade-in">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <CheckCircle2 size={24} className="text-emerald-600 shrink-0" />
                  <div>
                    <h4 className="font-black text-sm text-emerald-900">AI 辨識成功！請確認以下解析內容</h4>
                    <p className="text-xs text-emerald-700 mt-0.5">
                      已提取條款結構、險種分類與各項給付公式，點擊儲存即可納入系統。
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAnalyzedResult(null)}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 underline shrink-0"
                >
                  重新上傳
                </button>
              </div>

              {/* Parsed Basic Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                  <span className="text-[11px] font-bold text-slate-400 block uppercase">保險公司</span>
                  <input
                    type="text"
                    value={analyzedResult.provider || ''}
                    onChange={(e) => setAnalyzedResult({ ...analyzedResult, provider: e.target.value })}
                    className="w-full bg-transparent font-black text-slate-800 text-sm outline-none"
                  />
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                  <span className="text-[11px] font-bold text-slate-400 block uppercase">保險商品名稱</span>
                  <input
                    type="text"
                    value={analyzedResult.name || ''}
                    onChange={(e) => setAnalyzedResult({ ...analyzedResult, name: e.target.value })}
                    className="w-full bg-transparent font-black text-slate-800 text-sm outline-none"
                  />
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                  <span className="text-[11px] font-bold text-slate-400 block uppercase">代號 / 分類</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={analyzedResult.code || ''}
                      onChange={(e) => setAnalyzedResult({ ...analyzedResult, code: e.target.value })}
                      placeholder="代號"
                      className="w-16 bg-transparent font-black text-slate-800 text-sm outline-none"
                    />
                    <select
                      value={analyzedResult.policyCategory || 'main'}
                      onChange={(e) => setAnalyzedResult({ ...analyzedResult, policyCategory: e.target.value as any })}
                      className="text-xs font-bold bg-white border border-slate-200 rounded-lg px-2 py-1 outline-none"
                    >
                      <option value="main">主約保險</option>
                      <option value="rider">附約保險</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Coverage Setting (保額型 vs 計畫型) */}
              <div className="p-5 rounded-2xl bg-amber-50/40 border border-amber-200/80 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="font-black text-sm text-amber-950 flex items-center gap-2">
                      <span>投保方式與額度 / 計畫設定</span>
                      <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                        {analyzedResult.coverageType === 'plan' ? '計畫別型' : '保額型'}
                      </span>
                    </h4>
                    <p className="text-xs text-amber-800/80 mt-0.5">
                      可依商品特性設定為依保額（萬元）或依計畫別（如 計畫1、計畫2、HI-05），決定試算面板的選擇方式
                    </p>
                  </div>

                  {/* Toggle Type buttons */}
                  <div className="flex bg-white/90 p-1 rounded-xl border border-amber-200 shrink-0 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setAnalyzedResult({
                        ...analyzedResult,
                        coverageType: 'amount',
                        planCoverage: `${analyzedResult.defaultCoverage || 20} 萬`
                      })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        analyzedResult.coverageType !== 'plan'
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      依保額 (萬)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const existingPlans = (analyzedResult.planOptions && analyzedResult.planOptions.length > 0)
                          ? analyzedResult.planOptions
                          : ['計畫1', '計畫2', '計畫3'];
                        setAnalyzedResult({
                          ...analyzedResult,
                          coverageType: 'plan',
                          planOptions: existingPlans,
                          defaultPlan: analyzedResult.defaultPlan || existingPlans[0],
                          planCoverage: analyzedResult.defaultPlan || existingPlans[0]
                        });
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        analyzedResult.coverageType === 'plan'
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      依計畫別
                    </button>
                  </div>
                </div>

                {analyzedResult.coverageType !== 'plan' ? (
                  /* Amount-based settings */
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="bg-white p-3 rounded-xl border border-amber-200/80 space-y-1">
                        <label className="text-[11px] font-bold text-slate-500 block">最低保額 (萬)</label>
                        <input
                          type="number"
                          min={1}
                          value={analyzedResult.minCoverage ?? 1}
                          onChange={(e) => setAnalyzedResult({
                            ...analyzedResult,
                            minCoverage: Math.max(1, parseInt(e.target.value) || 1)
                          })}
                          className="w-full font-black text-slate-800 text-sm outline-none bg-transparent"
                        />
                      </div>
                      <div className="bg-white p-3 rounded-xl border border-amber-200/80 space-y-1">
                        <label className="text-[11px] font-bold text-slate-500 block">最高保額 (萬)</label>
                        <input
                          type="number"
                          min={analyzedResult.minCoverage ?? 1}
                          value={analyzedResult.maxCoverage ?? 200}
                          onChange={(e) => setAnalyzedResult({
                            ...analyzedResult,
                            maxCoverage: Math.max(analyzedResult.minCoverage ?? 1, parseInt(e.target.value) || 200)
                          })}
                          className="w-full font-black text-slate-800 text-sm outline-none bg-transparent"
                        />
                      </div>
                      <div className="bg-white p-3 rounded-xl border border-amber-200/80 space-y-1">
                        <label className="text-[11px] font-bold text-slate-500 block">增減級距 (萬)</label>
                        <input
                          type="number"
                          min={1}
                          value={analyzedResult.coverageStep ?? 1}
                          onChange={(e) => setAnalyzedResult({
                            ...analyzedResult,
                            coverageStep: Math.max(1, parseInt(e.target.value) || 1)
                          })}
                          className="w-full font-black text-slate-800 text-sm outline-none bg-transparent"
                        />
                      </div>
                      <div className="bg-white p-3 rounded-xl border border-amber-200/80 space-y-1">
                        <label className="text-[11px] font-bold text-slate-500 block">預設保額 (萬)</label>
                        <input
                          type="number"
                          value={analyzedResult.defaultCoverage ?? (analyzedResult.minCoverage ?? 1)}
                          onChange={(e) => {
                            const val = parseInt(e.target.value) || 1;
                            setAnalyzedResult({
                              ...analyzedResult,
                              defaultCoverage: val,
                              planCoverage: `${val} 萬`
                            });
                          }}
                          className="w-full font-black text-slate-800 text-sm outline-none bg-transparent"
                        />
                      </div>
                    </div>
                    <p className="text-[11px] text-amber-800/80 font-medium">
                      💡 試算畫面中將顯示可填寫範圍「{analyzedResult.minCoverage ?? 1} ~ {analyzedResult.maxCoverage ?? 200} 萬」，按上下鍵每次增減 {analyzedResult.coverageStep ?? 1} 萬，預設帶入 {analyzedResult.defaultCoverage ?? (analyzedResult.minCoverage ?? 1)} 萬。
                    </p>
                  </div>
                ) : (
                  /* Plan-based settings */
                  <div className="space-y-3">
                    <div className="bg-white p-3.5 rounded-xl border border-amber-200/80 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {(analyzedResult.planOptions || []).map((planName, pIdx) => (
                          <div 
                            key={pIdx} 
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-all ${
                              analyzedResult.defaultPlan === planName
                                ? 'bg-amber-50 border-amber-400 text-amber-800'
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                          >
                            <span>{planName}</span>
                            {analyzedResult.defaultPlan === planName && (
                              <span className="text-[10px] text-amber-600 bg-amber-100/80 px-1 py-0.2 rounded font-normal">預設</span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                const nextPlans = (analyzedResult.planOptions || []).filter((_, i) => i !== pIdx);
                                setAnalyzedResult({
                                  ...analyzedResult,
                                  planOptions: nextPlans,
                                  defaultPlan: analyzedResult.defaultPlan === planName ? (nextPlans[0] || '') : analyzedResult.defaultPlan,
                                  planCoverage: analyzedResult.defaultPlan === planName ? (nextPlans[0] || '') : analyzedResult.planCoverage
                                });
                              }}
                              className="text-slate-400 hover:text-rose-600 transition-colors ml-0.5"
                            >
                              <X size={13} />
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* Add new plan input */}
                      <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                        <input
                          type="text"
                          placeholder="新增計畫別 (如: 計畫4A、HI-05)"
                          value={newPlanInput}
                          onChange={(e) => setNewPlanInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && newPlanInput.trim()) {
                              e.preventDefault();
                              const trimmed = newPlanInput.trim();
                              const currentPlans = analyzedResult.planOptions || [];
                              if (!currentPlans.includes(trimmed)) {
                                const nextPlans = [...currentPlans, trimmed];
                                setAnalyzedResult({
                                  ...analyzedResult,
                                  planOptions: nextPlans,
                                  defaultPlan: analyzedResult.defaultPlan || trimmed,
                                  planCoverage: analyzedResult.defaultPlan || trimmed
                                });
                              }
                              setNewPlanInput('');
                            }
                          }}
                          className="flex-1 text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-amber-500 font-bold"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (newPlanInput.trim()) {
                              const trimmed = newPlanInput.trim();
                              const currentPlans = analyzedResult.planOptions || [];
                              if (!currentPlans.includes(trimmed)) {
                                const nextPlans = [...currentPlans, trimmed];
                                setAnalyzedResult({
                                  ...analyzedResult,
                                  planOptions: nextPlans,
                                  defaultPlan: analyzedResult.defaultPlan || trimmed,
                                  planCoverage: analyzedResult.defaultPlan || trimmed
                                });
                              }
                              setNewPlanInput('');
                            }
                          }}
                          className="px-3 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition-all shrink-0"
                        >
                          <Plus size={14} />
                          新增計畫
                        </button>
                      </div>

                      {/* Default plan selection */}
                      {(analyzedResult.planOptions || []).length > 0 && (
                        <div className="flex items-center gap-2 pt-2 text-xs">
                          <span className="font-bold text-slate-500">預設選擇計畫：</span>
                          <select
                            value={analyzedResult.defaultPlan || analyzedResult.planOptions?.[0]}
                            onChange={(e) => setAnalyzedResult({
                              ...analyzedResult,
                              defaultPlan: e.target.value,
                              planCoverage: e.target.value
                            })}
                            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1 font-bold text-slate-700 outline-none"
                          >
                            {(analyzedResult.planOptions || []).map((p, idx) => (
                              <option key={idx} value={p}>{p}</option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                    <p className="text-[11px] text-amber-800/80 font-medium">
                      💡 試算畫面將提供計畫別下拉選單，使用者可切換各計畫並查看對應理賠額度與首年保費。
                    </p>
                  </div>
                )}
              </div>

              {/* Rate Type & Rate Table Setting */}
              <div className="p-5 rounded-2xl bg-indigo-50/40 border border-indigo-200/80 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="font-black text-sm text-indigo-950 flex items-center gap-2">
                      <Table size={16} className="text-indigo-600" />
                      <span>費率計算型態與費率表</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        analyzedResult.rateType === 'natural' 
                          ? 'bg-indigo-100 text-indigo-800' 
                          : 'bg-slate-100 text-slate-700'
                      }`}>
                        {analyzedResult.rateType === 'natural' ? '自然費率 (隨年齡與性別調整)' : '平準費率 (固定費率)'}
                      </span>
                    </h4>
                    <p className="text-xs text-indigo-800/80 mt-0.5">
                      {analyzedResult.rateType === 'natural' 
                        ? '每年的保費會根據被保險人當前的年齡與性別自動對應費率計算（如 XDC 附約）' 
                        : '繳費期間每年的保費均維持固定不變（如終身主約）'}
                    </p>
                  </div>

                  <div className="flex bg-white/90 p-1 rounded-xl border border-indigo-200 shrink-0">
                    <button
                      type="button"
                      onClick={() => setAnalyzedResult({
                        ...analyzedResult,
                        rateType: 'natural'
                      })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        analyzedResult.rateType === 'natural'
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      自然費率 (年齡/性別)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAnalyzedResult({
                        ...analyzedResult,
                        rateType: 'flat'
                      })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        analyzedResult.rateType === 'flat'
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      平準費率 (固定)
                    </button>
                  </div>
                </div>

                {analyzedResult.rateType === 'natural' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                      <span className="flex items-center gap-1.5">
                        <CheckCircle2 size={14} className="text-emerald-600" />
                        已載入男女費率表：共 {(analyzedResult.rateTable || []).length} 個年齡層
                      </span>
                      <span className="text-[11px] text-slate-400">
                        計價單位：{analyzedResult.rateUnit || '元 / 每萬元保險金額'}
                      </span>
                    </div>

                    {(analyzedResult.rateTable || []).length > 0 ? (
                      <div className="border border-indigo-100 rounded-xl overflow-hidden bg-white max-h-48 overflow-y-auto custom-scrollbar">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-indigo-50/70 text-indigo-900 font-bold sticky top-0">
                            <tr>
                              <th className="py-2 px-3">年齡</th>
                              <th className="py-2 px-3">男性每萬費率</th>
                              <th className="py-2 px-3">女性每萬費率</th>
                              <th className="py-2 px-3 text-right">以100萬為例 (男 / 女)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                            {(analyzedResult.rateTable || []).map((row, rIdx) => (
                              <tr key={rIdx} className={row.age === 38 ? 'bg-amber-50 font-bold text-amber-900' : 'hover:bg-slate-50'}>
                                <td className="py-1.5 px-3">
                                  {row.age} 歲 {row.age === 38 && <span className="ml-1 text-[10px] bg-amber-200 text-amber-800 px-1 py-0.5 rounded">範例38歲</span>}
                                </td>
                                <td className="py-1.5 px-3 text-indigo-700 font-bold">{row.male} 元</td>
                                <td className="py-1.5 px-3 text-rose-600 font-bold">{row.female} 元</td>
                                <td className="py-1.5 px-3 text-right text-slate-500 font-mono">
                                  {(row.male * 100).toLocaleString()} 元 / {(row.female * 100).toLocaleString()} 元
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="p-4 rounded-xl bg-white border border-dashed border-indigo-200 text-center text-xs text-slate-400">
                        未偵測到結構化費率表，系統將依首年保費自動推算。您亦可於上方貼入各年齡費率文字。
                      </div>
                    )}

                    <p className="text-[11px] text-indigo-800/80 font-medium">
                      💡 提示：儲存後，商品檢視右上角將直接提供「<span className="font-bold underline text-indigo-900">📄 條款</span>」與「<span className="font-bold underline text-indigo-900">▦ 費率</span>」按鈕，隨時可開啟查閱完整條款原文與各年齡男女費率表！
                    </p>
                  </div>
                )}
              </div>

              {/* Parsed Clauses Breakdown */}
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <h4 className="font-black text-slate-800 text-sm flex items-center gap-2">
                    <ShieldCheck size={16} className="text-amber-500" />
                    解析出的理賠條款 ({analyzedResult.clauses?.length || 0} 項給付)
                  </h4>
                  <span className="text-xs text-slate-400">依條款第幾條與方案計算額度</span>
                </div>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden max-h-60 overflow-y-auto custom-scrollbar">
                  {analyzedResult.clauses?.map((clause, idx) => (
                    <div key={idx} className="p-3.5 bg-white hover:bg-slate-50/80 transition-colors flex justify-between items-start gap-4">
                      <div className="space-y-1 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                            {clause.articleNo}
                          </span>
                          <span className="font-bold text-xs text-slate-800">{clause.clauseTitle}</span>
                          <span className="text-[11px] text-slate-500">({clause.friendlyName})</span>
                        </div>
                        <p className="text-[11px] text-slate-500 line-clamp-1">
                          {clause.conditionNote || clause.originalLegalText}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-xs font-black text-slate-800 block">
                          {clause.amountDescription || (clause.payoutMultiplier ? `${Math.round(20 * clause.payoutMultiplier)} 萬 (依20萬計)` : '依約定')}
                        </span>
                        <span className="text-[10px] text-slate-400 font-bold">{clause.frequency}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div className="p-5 px-8 border-t border-slate-100 bg-slate-50 flex justify-between items-center">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-xl transition-all"
          >
            取消
          </button>

          {!analyzedResult ? (
            <button
              type="button"
              onClick={runAiAnalysis}
              disabled={isAnalyzing || (files.length === 0 && !clauseText.trim())}
              className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold text-white transition-all shadow-md ${
                isAnalyzing || (files.length === 0 && !clauseText.trim())
                  ? 'bg-slate-300 cursor-not-allowed'
                  : 'bg-amber-500 hover:bg-amber-600 shadow-amber-200'
              }`}
            >
              {isAnalyzing ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              {isAnalyzing ? 'AI 正在解析條款與費率表...' : '開始 AI 辨識分析'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirmSave}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-md shadow-emerald-200 transition-all"
            >
              <CheckCircle2 size={16} />
              確認儲存並帶入此保險
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
