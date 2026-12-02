import React, { useState } from 'react';
import {
  Settings,
  Share2,
  Download,
  Copy,
  Plus,
  Pencil,
  Check,
  X,
  Trash2,
  ChevronDown,
  Info,
  Save
} from 'lucide-react';
import { InsuranceProfile, User } from '../types';
import { OCCUPATION_CLASSES } from '../data/insuranceConstants';

interface Props {
  user?: User;
  profiles: InsuranceProfile[];
  activeProfile: InsuranceProfile;
  onSelectProfile: (profile: InsuranceProfile) => void;
  onUpdateProfile: (updates: Partial<InsuranceProfile>) => Promise<void>;
  onAddProfile: (profile: Partial<InsuranceProfile>) => Promise<void>;
  onDeleteProfile: (id: string) => Promise<void>;
  onSavePlan: () => void;
  onExportPlan: () => void;
}

export const InsuranceProfileHeader: React.FC<Props> = ({
  profiles,
  activeProfile,
  onSelectProfile,
  onUpdateProfile,
  onAddProfile,
  onDeleteProfile,
  onSavePlan,
  onExportPlan
}) => {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [tempTitle, setTempTitle] = useState(activeProfile.planTitle || '寶寶');
  const [isNoteOpen, setIsNoteOpen] = useState(false);
  const [tempNote, setTempNote] = useState(activeProfile.note || '');
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isDuplicateModalOpen, setIsDuplicateModalOpen] = useState(false);
  const [duplicateName, setDuplicateName] = useState('');
  const [copySuccess, setCopySuccess] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [confirmDeleteProfileId, setConfirmDeleteProfileId] = useState<string | null>(null);

  // New profile form state
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileRel, setNewProfileRel] = useState<'self' | 'spouse' | 'child' | 'other'>('child');
  const [newProfileGender, setNewProfileGender] = useState<'男' | '女'>('女');
  const [newProfileAge, setNewProfileAge] = useState(0);
  const [newProfileClass, setNewProfileClass] = useState(OCCUPATION_CLASSES[0]);
  const [newProfileTitle, setNewProfileTitle] = useState('寶寶');

  const handleSaveTitle = async () => {
    setIsEditingTitle(false);
    if (tempTitle !== activeProfile.planTitle) {
      await onUpdateProfile({ planTitle: tempTitle });
    }
  };

  const handleSaveNote = async () => {
    await onUpdateProfile({ note: tempNote });
  };

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfileName.trim()) return;
    await onAddProfile({
      name: newProfileName.trim(),
      relationship: newProfileRel,
      gender: newProfileGender,
      age: Number(newProfileAge) || 0,
      occupationClass: newProfileClass,
      planTitle: newProfileTitle.trim() || newProfileName.trim(),
      note: ''
    });
    setNewProfileName('');
    setIsAddModalOpen(false);
  };

  const handleDuplicateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = duplicateName.trim();
    if (!trimmed) return;
    await onAddProfile({
      name: trimmed,
      relationship: activeProfile.relationship,
      gender: activeProfile.gender,
      age: activeProfile.age,
      occupationClass: activeProfile.occupationClass,
      planTitle: trimmed,
      note: activeProfile.note
    });
    setIsDuplicateModalOpen(false);
    setDuplicateName('');
  };

  const handleShare = () => {
    const text = `【${activeProfile.name} - ${activeProfile.planTitle || '保險試算'}】\n性別：${activeProfile.gender} | 年齡：${activeProfile.age}歲 | 職等：${activeProfile.occupationClass}\n備註：${activeProfile.note || '無'}`;
    navigator.clipboard?.writeText(text);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  const handleTriggerSave = () => {
    onSavePlan();
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
  };

  return (
    <div className="space-y-4">
      {/* Top Header Bar */}
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-emerald-500 rounded-2xl flex items-center justify-center text-white text-xl shadow-xs shrink-0">
            🛡️
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight">保單試算規劃</h2>
            <div className="flex items-center gap-2 mt-0.5">
              {isEditingTitle ? (
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={tempTitle}
                    onChange={(e) => setTempTitle(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSaveTitle()}
                    onBlur={handleSaveTitle}
                    autoFocus
                    className="text-sm font-bold text-slate-700 dark:text-slate-100 border-b border-amber-500 bg-amber-50/50 dark:bg-amber-950/30 px-1.5 py-0.5 outline-none rounded"
                  />
                  <button onClick={handleSaveTitle} className="text-emerald-600 hover:text-emerald-700 p-0.5">
                    <Check size={14} />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => {
                    setTempTitle(activeProfile.planTitle || activeProfile.name);
                    setIsEditingTitle(true);
                  }}
                  className="flex items-center gap-1.5 text-sm font-bold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors group"
                >
                  <span>{activeProfile.planTitle || activeProfile.name}</span>
                  <Pencil size={13} className="text-slate-400 group-hover:text-amber-500 transition-colors" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Top Right Action Buttons */}
        <div className="flex items-center gap-2 no-print">
          <button
            type="button"
            onClick={handleTriggerSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 border-2 border-amber-500 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 rounded-xl font-black text-xs sm:text-sm transition-all shadow-2xs active:scale-95 bg-white dark:bg-slate-900 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            {saveSuccess ? <Check size={15} className="text-emerald-600" /> : <Save size={15} />}
            <span>{saveSuccess ? '已儲存' : '儲存規劃'}</span>
          </button>
          <button
            type="button"
            onClick={() => setIsSettingsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl font-bold text-xs sm:text-sm transition-all shadow-2xs bg-white dark:bg-slate-900 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Settings size={15} />
            <span>管理對象</span>
          </button>
        </div>
      </div>

      {/* Full-Width Profile Settings Controls Card */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
          {/* 幫誰試算 Dropdown */}
          <div className="sm:col-span-4">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1 mb-1.5">
              幫誰試算
              <button
                type="button"
                onClick={() => setIsSettingsModalOpen(true)}
                className="text-sky-500 hover:text-sky-600 p-0.5 rounded transition-colors"
                title="管理對象清單"
              >
                <Settings size={14} />
              </button>
            </label>
            <div className="relative">
              <select
                value={activeProfile.id}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__add_new__') {
                    setIsAddModalOpen(true);
                    return;
                  }
                  const selected = profiles.find((p) => p.id === val);
                  if (selected) onSelectProfile(selected);
                }}
                className="w-full bg-slate-50 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 dark:text-slate-100 outline-none transition-all appearance-none cursor-pointer pr-8 min-h-[40px]"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.relationship === 'child' ? '(小孩)' : p.relationship === 'spouse' ? '(配偶)' : '(本人)'}
                  </option>
                ))}
                <option value="__add_new__">+ 新增對象 / 家人...</option>
              </select>
              <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
          </div>

          {/* 性別 Toggle */}
          <div className="sm:col-span-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">性別</label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onUpdateProfile({ gender: '男' })}
                className={`flex-1 py-2 px-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1 min-h-[40px] ${
                  activeProfile.gender === '男'
                    ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-black'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-700'
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-full border flex items-center justify-center ${activeProfile.gender === '男' ? 'border-amber-600 bg-amber-500' : 'border-slate-400'}`} />
                男
              </button>
              <button
                type="button"
                onClick={() => onUpdateProfile({ gender: '女' })}
                className={`flex-1 py-2 px-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1 min-h-[40px] ${
                  activeProfile.gender === '女'
                    ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-black'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-700'
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-full border flex items-center justify-center ${activeProfile.gender === '女' ? 'border-amber-600 bg-amber-500' : 'border-slate-400'}`} />
                女
              </button>
            </div>
          </div>

          {/* 年齡 Input */}
          <div className="sm:col-span-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1 mb-1.5">
              年齡 (歲)
            </label>
            <input
              type="number"
              min={0}
              max={99}
              value={activeProfile.age ?? 0}
              onChange={(e) => onUpdateProfile({ age: Math.max(0, parseInt(e.target.value, 10) || 0) })}
              className="w-full bg-slate-50 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 focus:bg-white border border-slate-200 dark:border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 dark:text-slate-100 text-center outline-none transition-all tabular-nums min-h-[40px]"
            />
          </div>

          {/* 職等 Dropdown */}
          <div className="sm:col-span-4">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1 mb-1.5">
              職等
              <span title="危險程度由1至6級遞增" className="cursor-help text-slate-400 hover:text-slate-600">
                <Info size={13} />
              </span>
            </label>
            <div className="relative">
              <select
                value={activeProfile.occupationClass || OCCUPATION_CLASSES[0]}
                onChange={(e) => onUpdateProfile({ occupationClass: e.target.value })}
                className="w-full bg-slate-50 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 outline-none transition-all appearance-none cursor-pointer pr-7 truncate min-h-[40px]"
              >
                {OCCUPATION_CLASSES.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
          </div>
        </div>
      </div>

      {/* Plan Note Collapsible Block */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs p-4">
        <div
          onClick={() => {
            setTempNote(activeProfile.note || '');
            setIsNoteOpen(!isNoteOpen);
          }}
          className="flex justify-between items-center cursor-pointer select-none group"
        >
          <span className="text-sm font-bold text-slate-700 dark:text-slate-200 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
            {activeProfile.note ? `規劃說明：${activeProfile.note.slice(0, 48)}${activeProfile.note.length > 48 ? '...' : ''}` : '為這份規劃增加說明'}
          </span>
          <span className="text-slate-400 group-hover:text-amber-600 transition-colors font-bold text-lg">
            {isNoteOpen ? '−' : '+'}
          </span>
        </div>
        {isNoteOpen && (
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <textarea
              rows={2}
              value={tempNote}
              onChange={(e) => setTempNote(e.target.value)}
              onBlur={handleSaveNote}
              placeholder="例如：新生兒滿月投保、預算控制在年繳 2 萬元內、優先著重重大傷病一次金與自負額雙實支醫療..."
              className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-100 outline-none focus:border-amber-500 transition-all"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveNote}
                className="px-4 py-1.5 bg-slate-800 dark:bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-slate-700 transition-colors"
              >
                儲存說明
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Quick Action Toolbar Buttons */}
      <div className="flex flex-wrap items-center gap-2 no-print">
        <button
          type="button"
          onClick={handleShare}
          className="flex items-center gap-1.5 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 shadow-2xs transition-all active:scale-95 whitespace-nowrap shrink-0 min-h-[38px]"
        >
          {copySuccess ? <Check size={14} className="text-emerald-600" /> : <Share2 size={14} />}
          <span>{copySuccess ? '已複製規劃摘要！' : '複製摘要'}</span>
        </button>
        <button
          type="button"
          onClick={onExportPlan}
          className="flex items-center gap-1.5 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 shadow-2xs transition-all active:scale-95 whitespace-nowrap shrink-0 min-h-[38px]"
        >
          <Download size={14} />
          <span>列印 / 匯出</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setDuplicateName(`${activeProfile.name} (新方案)`);
            setIsDuplicateModalOpen(true);
          }}
          className="flex items-center gap-1.5 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 shadow-2xs transition-all active:scale-95 whitespace-nowrap shrink-0 min-h-[38px]"
        >
          <Copy size={14} />
          <span>另存方案</span>
        </button>
      </div>

      {/* Modal: Duplicate Plan (replaces native prompt) */}
      {isDuplicateModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-black text-slate-800 dark:text-slate-100">另存為新規劃方案</h3>
              <button onClick={() => setIsDuplicateModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleDuplicateSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">新方案名稱</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={duplicateName}
                  onChange={(e) => setDuplicateName(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-amber-500 text-sm font-bold text-slate-800 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsDuplicateModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-white text-xs font-black rounded-xl shadow-xs"
                >
                  確認另存
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add New Person / Profile */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-100 dark:border-slate-800 space-y-5">
            <div className="flex justify-between items-center pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-lg font-black text-slate-800 dark:text-slate-100">新增投保對象 / 家人</h3>
              <button onClick={() => setIsAddModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreateProfile} className="space-y-4 text-xs font-bold text-slate-700 dark:text-slate-200">
              <div>
                <label className="block mb-1">姓名 / 暱稱 (例如: 李屁寶、老婆、二寶)</label>
                <input
                  type="text"
                  required
                  value={newProfileName}
                  onChange={(e) => setNewProfileName(e.target.value)}
                  placeholder="如: 李屁寶"
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-amber-500 text-sm font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1">關係</label>
                  <select
                    value={newProfileRel}
                    onChange={(e) => setNewProfileRel(e.target.value as any)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none font-bold"
                  >
                    <option value="child">子女 (小孩)</option>
                    <option value="spouse">配偶 (老婆/老公)</option>
                    <option value="self">本人</option>
                    <option value="other">父母/其他家人</option>
                  </select>
                </div>
                <div>
                  <label className="block mb-1">性別</label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setNewProfileGender('男')}
                      className={`flex-1 py-2 rounded-xl border font-bold ${newProfileGender === '男' ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300' : 'border-slate-200 dark:border-slate-700'}`}
                    >
                      男
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewProfileGender('女')}
                      className={`flex-1 py-2 rounded-xl border font-bold ${newProfileGender === '女' ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300' : 'border-slate-200 dark:border-slate-700'}`}
                    >
                      女
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1">年齡 (歲)</label>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={newProfileAge}
                    onChange={(e) => setNewProfileAge(parseInt(e.target.value, 10) || 0)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none font-bold"
                  />
                </div>
                <div>
                  <label className="block mb-1">規劃專案簡稱</label>
                  <input
                    type="text"
                    value={newProfileTitle}
                    onChange={(e) => setNewProfileTitle(e.target.value)}
                    placeholder="如: 寶寶"
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block mb-1">職業等級</label>
                <select
                  value={newProfileClass}
                  onChange={(e) => setNewProfileClass(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none font-bold"
                >
                  {OCCUPATION_CLASSES.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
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
                  className="px-6 py-2 bg-amber-500 hover:bg-amber-600 text-white font-black rounded-xl shadow-md transition-all"
                >
                  確認新增
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Manage Family Profiles */}
      {isSettingsModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl border border-slate-100 dark:border-slate-800 space-y-5">
            <div className="flex justify-between items-center pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-lg font-black text-slate-800 dark:text-slate-100">管理家庭成員與試算對象</h3>
              <button onClick={() => setIsSettingsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X size={20} />
              </button>
            </div>

            <div className="space-y-3 max-h-80 overflow-y-auto pr-1 custom-scrollbar">
              {profiles.map((p) => (
                <div
                  key={p.id}
                  className={`p-4 rounded-2xl border flex items-center justify-between transition-all ${
                    p.id === activeProfile.id
                      ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-950/30 ring-1 ring-amber-200 dark:ring-amber-800'
                      : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 bg-white dark:bg-slate-800/50'
                  }`}
                >
                  <div
                    onClick={() => {
                      onSelectProfile(p);
                      setIsSettingsModalOpen(false);
                    }}
                    className="cursor-pointer flex-1"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-slate-800 dark:text-slate-100 text-base">{p.name}</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                        · {p.relationship === 'child' ? '子女' : p.relationship === 'spouse' ? '配偶' : '本人'}
                      </span>
                      {p.id === activeProfile.id && (
                        <span className="text-[10px] bg-amber-500 text-white px-2 py-0.5 rounded-md font-black">
                          目前選取
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
                      {p.gender} · {p.age} 歲 · {p.planTitle || '未命名規劃'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        onSelectProfile(p);
                        setIsSettingsModalOpen(false);
                      }}
                      className="px-3 py-1.5 text-xs font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50"
                    >
                      切換
                    </button>
                    {profiles.length > 1 && (
                      confirmDeleteProfileId === p.id ? (
                        <button
                          onClick={async () => {
                            await onDeleteProfile(p.id);
                            setConfirmDeleteProfileId(null);
                          }}
                          className="px-2.5 py-1.5 text-xs font-black bg-rose-600 text-white rounded-lg hover:bg-rose-700 transition-colors"
                        >
                          確定刪除
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            setConfirmDeleteProfileId(p.id);
                            setTimeout(() => setConfirmDeleteProfileId(null), 3500);
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors"
                          title="刪除對象"
                        >
                          <Trash2 size={16} />
                        </button>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-between items-center pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setIsSettingsModalOpen(false);
                  setIsAddModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-4 py-2 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 hover:bg-amber-100 rounded-xl text-xs font-bold transition-colors"
              >
                <Plus size={16} /> 新增對象
              </button>
              <button
                type="button"
                onClick={() => setIsSettingsModalOpen(false)}
                className="px-5 py-2 bg-slate-800 dark:bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-slate-700"
              >
                完成
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
