import React, { useState } from 'react';
import { 
  Settings, 
  Share2, 
  Download, 
  Copy, 
  FileText, 
  Plus, 
  HelpCircle, 
  Pencil, 
  Calendar, 
  User as UserIcon,
  Check,
  X,
  Trash2,
  ChevronDown,
  Info
} from 'lucide-react';
import { InsuranceProfile, User } from '../types';
import { OCCUPATION_CLASSES } from '../data/insuranceConstants';

interface Props {
  user: User;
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
  user,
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
  const [showHelpDropdown, setShowHelpDropdown] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);

  // New profile form state
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileRel, setNewProfileRel] = useState<'self' | 'spouse' | 'child' | 'other'>('child');
  const [newProfileGender, setNewProfileGender] = useState<'男' | '女'>('女');
  const [newProfileAge, setNewProfileAge] = useState(0);
  const [newProfileClass, setNewProfileClass] = useState(OCCUPATION_CLASSES[0]);
  const [newProfileTitle, setNewProfileTitle] = useState('寶寶');

  const maskedEmail = user?.email
    ? user.email.slice(0, 2) + '*******'
    : 'ja*******';

  const todayStr = '2026/10/27';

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

  const handleShare = () => {
    const text = `【${activeProfile.name} - ${activeProfile.planTitle || '保險試算'}】\n性別：${activeProfile.gender} | 年齡：${activeProfile.age}歲 | 職等：${activeProfile.occupationClass}\n備註：${activeProfile.note || '無'}`;
    navigator.clipboard?.writeText(text);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  return (
    <div className="space-y-4">
      {/* Top Header Bar */}
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-3">
          {/* Avatar Icon */}
          <div className="w-12 h-12 bg-emerald-400 rounded-full flex items-center justify-center text-white text-2xl shadow-sm border-2 border-emerald-300">
            🐱
          </div>
          <div>
            <h2 className="text-2xl font-black text-slate-800 tracking-tight">保險試算</h2>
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
                    className="text-sm font-bold text-slate-700 border-b border-amber-500 bg-amber-50/50 px-1 py-0.5 outline-none rounded"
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
                  className="flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-slate-800 transition-colors group"
                >
                  <span>{activeProfile.planTitle || activeProfile.name}</span>
                  <Pencil size={13} className="text-slate-400 group-hover:text-amber-500 transition-colors" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Top Right Action Buttons */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={onSavePlan}
            className="px-6 py-2 border-2 border-amber-500 text-amber-600 hover:bg-amber-50 rounded-xl font-black text-sm transition-all shadow-sm active:scale-95 bg-white"
          >
            儲存
          </button>
          <button
            onClick={() => setIsSettingsModalOpen(true)}
            className="px-5 py-2 border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl font-bold text-sm transition-all shadow-sm bg-white"
          >
            設定
          </button>
          <div className="relative">
            <button
              onClick={() => setShowHelpDropdown(!showHelpDropdown)}
              className="flex items-center gap-1 px-4 py-2 border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl font-bold text-sm transition-all shadow-sm bg-white"
            >
              幫助 <ChevronDown size={14} />
            </button>
            {showHelpDropdown && (
              <div className="absolute right-0 mt-1 w-48 bg-white border border-slate-100 rounded-xl shadow-xl py-2 z-30 text-xs font-medium text-slate-600">
                <div className="px-4 py-2 hover:bg-slate-50 cursor-pointer" onClick={() => setShowHelpDropdown(false)}>
                  💡 試算表使用指南
                </div>
                <div className="px-4 py-2 hover:bg-slate-50 cursor-pointer" onClick={() => setShowHelpDropdown(false)}>
                  📊 費率走勢說明
                </div>
                <div className="px-4 py-2 hover:bg-slate-50 cursor-pointer" onClick={() => setShowHelpDropdown(false)}>
                  🛡️ 投保建議與職等說明
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Profile & Account Selector Row */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* User Account Info Card */}
        <div className="md:col-span-3 bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm flex flex-col justify-center space-y-2">
          <div className="flex items-center gap-2 text-slate-700 text-sm font-bold">
            <UserIcon size={16} className="text-slate-400 shrink-0" />
            <span className="font-mono">{maskedEmail}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
            <Calendar size={15} className="text-slate-400 shrink-0" />
            <span>{todayStr}</span>
          </div>
        </div>

        {/* Profile Settings Controls Card */}
        <div className="md:col-span-9 bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            {/* 幫誰試算 Dropdown */}
            <div className="sm:col-span-4">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1 mb-1.5">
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
                  className="w-full bg-slate-50 hover:bg-white border border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-3 py-2 text-sm font-bold text-slate-800 outline-none transition-all appearance-none cursor-pointer pr-8"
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
              <label className="text-xs font-bold text-slate-700 block mb-1.5">性別</label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onUpdateProfile({ gender: '男' })}
                  className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1 ${
                    activeProfile.gender === '男'
                      ? 'border-amber-500 bg-amber-50/60 text-amber-700 font-black'
                      : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-white'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full border flex items-center justify-center ${activeProfile.gender === '男' ? 'border-amber-600 bg-amber-500' : 'border-slate-400'}`}></span>
                  男
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateProfile({ gender: '女' })}
                  className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1 ${
                    activeProfile.gender === '女'
                      ? 'border-amber-500 bg-amber-50/60 text-amber-700 font-black'
                      : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-white'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full border flex items-center justify-center ${activeProfile.gender === '女' ? 'border-amber-600 bg-amber-500' : 'border-slate-400'}`}></span>
                  女
                </button>
              </div>
            </div>

            {/* 年齡 Input */}
            <div className="sm:col-span-2">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1 mb-1.5">
                年齡 🎂
              </label>
              <input
                type="number"
                min={0}
                max={99}
                value={activeProfile.age ?? 0}
                onChange={(e) => onUpdateProfile({ age: Math.max(0, parseInt(e.target.value) || 0) })}
                className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 focus:border-amber-500 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 text-center outline-none transition-all"
              />
            </div>

            {/* 職等 Dropdown */}
            <div className="sm:col-span-4">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1 mb-1.5">
                職等
                <span title="危險程度由1至6級遞增" className="cursor-help text-slate-400 hover:text-slate-600">
                  <Info size={13} />
                </span>
              </label>
              <div className="relative">
                <select
                  value={activeProfile.occupationClass || OCCUPATION_CLASSES[0]}
                  onChange={(e) => onUpdateProfile({ occupationClass: e.target.value })}
                  className="w-full bg-slate-50 hover:bg-white border border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none transition-all appearance-none cursor-pointer pr-7 truncate"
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
      </div>

      {/* Plan Note Collapsible Block */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4">
        <div
          onClick={() => setIsNoteOpen(!isNoteOpen)}
          className="flex justify-between items-center cursor-pointer select-none group"
        >
          <span className="text-sm font-bold text-slate-700 group-hover:text-amber-600 transition-colors">
            {activeProfile.note ? `規劃說明：${activeProfile.note.slice(0, 40)}...` : '為這份規劃增加說明'}
          </span>
          <span className="text-slate-400 group-hover:text-amber-600 transition-colors font-bold text-lg">
            {isNoteOpen ? '−' : '+'}
          </span>
        </div>
        {isNoteOpen && (
          <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
            <textarea
              rows={2}
              value={tempNote}
              onChange={(e) => setTempNote(e.target.value)}
              onBlur={handleSaveNote}
              placeholder="例如：新生兒滿月投保、預算控制在年繳 2 萬元內、優先著重重大傷病一次金與自負額雙實支醫療..."
              className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:border-amber-500 focus:bg-white transition-all"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveNote}
                className="px-4 py-1.5 bg-slate-800 text-white rounded-lg text-xs font-bold hover:bg-slate-700 transition-colors"
              >
                儲存說明
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Quick Action Toolbar Buttons */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          onClick={handleShare}
          className="flex items-center gap-1.5 px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 rounded-xl text-xs font-bold text-slate-700 shadow-sm transition-all active:scale-95"
        >
          <Share2 size={15} />
          {copySuccess ? '已複製規劃摘要！' : '分享'}
        </button>
        <button
          onClick={onExportPlan}
          className="flex items-center gap-1.5 px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 rounded-xl text-xs font-bold text-slate-700 shadow-sm transition-all active:scale-95"
        >
          <Download size={15} /> 下載
        </button>
        <button
          onClick={() => {
            const newName = prompt('請輸入另存新規劃的名稱：', `${activeProfile.name} (新方案)`);
            if (newName) {
              onAddProfile({
                name: newName,
                relationship: activeProfile.relationship,
                gender: activeProfile.gender,
                age: activeProfile.age,
                occupationClass: activeProfile.occupationClass,
                planTitle: newName,
                note: activeProfile.note
              });
            }
          }}
          className="flex items-center gap-1.5 px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 rounded-xl text-xs font-bold text-slate-700 shadow-sm transition-all active:scale-95"
        >
          <Copy size={15} /> 另存
        </button>
        <button
          onClick={() => alert(`已將「${activeProfile.name}」的試算組合確認並標記為正式有效保單！`)}
          className="flex items-center gap-1.5 px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 rounded-xl text-xs font-bold text-slate-700 shadow-sm transition-all active:scale-95"
        >
          <FileText size={15} /> 轉成保單
        </button>
      </div>

      {/* Modal: Add New Person / Profile */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-100 space-y-5">
            <div className="flex justify-between items-center pb-2 border-b border-slate-100">
              <h3 className="text-lg font-black text-slate-800">新增投保對象 / 家人</h3>
              <button onClick={() => setIsAddModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreateProfile} className="space-y-4 text-xs font-bold text-slate-700">
              <div>
                <label className="block mb-1">姓名 / 暱稱 (例如: 李屁寶、老婆、二寶)</label>
                <input
                  type="text"
                  required
                  value={newProfileName}
                  onChange={(e) => setNewProfileName(e.target.value)}
                  placeholder="如: 李屁寶"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-amber-500 text-sm font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1">關係</label>
                  <select
                    value={newProfileRel}
                    onChange={(e) => setNewProfileRel(e.target.value as any)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold"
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
                      className={`flex-1 py-2 rounded-xl border font-bold ${newProfileGender === '男' ? 'border-amber-500 bg-amber-50 text-amber-700' : 'border-slate-200'}`}
                    >
                      男
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewProfileGender('女')}
                      className={`flex-1 py-2 rounded-xl border font-bold ${newProfileGender === '女' ? 'border-amber-500 bg-amber-50 text-amber-700' : 'border-slate-200'}`}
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
                    onChange={(e) => setNewProfileAge(parseInt(e.target.value) || 0)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold"
                  />
                </div>
                <div>
                  <label className="block mb-1">規劃專案簡稱</label>
                  <input
                    type="text"
                    value={newProfileTitle}
                    onChange={(e) => setNewProfileTitle(e.target.value)}
                    placeholder="如: 寶寶"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block mb-1">職業等級</label>
                <select
                  value={newProfileClass}
                  onChange={(e) => setNewProfileClass(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold"
                >
                  {OCCUPATION_CLASSES.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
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
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl border border-slate-100 space-y-5">
            <div className="flex justify-between items-center pb-2 border-b border-slate-100">
              <h3 className="text-lg font-black text-slate-800">管理家庭成員與試算對象</h3>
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
                      ? 'border-amber-500 bg-amber-50/40 ring-1 ring-amber-200'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div
                    onClick={() => {
                      onSelectProfile(p);
                      setIsSettingsModalOpen(false);
                    }}
                    className="cursor-pointer flex-1"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-black text-slate-800 text-base">{p.name}</span>
                      <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-bold">
                        {p.relationship === 'child' ? '子女' : p.relationship === 'spouse' ? '配偶' : '本人'}
                      </span>
                      {p.id === activeProfile.id && (
                        <span className="text-[10px] bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-black">
                          目前選取
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1 font-medium">
                      {p.gender} ｜ {p.age} 歲 ｜ {p.planTitle || '未命名規劃'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        onSelectProfile(p);
                        setIsSettingsModalOpen(false);
                      }}
                      className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50"
                    >
                      切換
                    </button>
                    {profiles.length > 1 && (
                      <button
                        onClick={() => {
                          if (confirm(`確定要刪除對象「${p.name}」嗎？`)) {
                            onDeleteProfile(p.id);
                          }
                        }}
                        className="p-1.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                        title="刪除對象"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-between items-center pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setIsSettingsModalOpen(false);
                  setIsAddModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-4 py-2 bg-amber-50 text-amber-700 hover:bg-amber-100 rounded-xl text-xs font-bold transition-colors"
              >
                <Plus size={16} /> + 新增對象
              </button>
              <button
                type="button"
                onClick={() => setIsSettingsModalOpen(false)}
                className="px-5 py-2 bg-slate-800 text-white rounded-xl text-xs font-bold hover:bg-slate-700"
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
