import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  FolderPlus,
  Play,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import Toast from './Toast';
import {
  addCharacterToCustomUnit,
  createCustomUnit,
  deleteCustomUnit,
  fetchCustomUnits,
  removeCharacterFromCustomUnit,
  searchCurriculum,
  updateCustomUnit,
} from '../api/client';

export default function AdminPage({ onNavigate }) {
  const [units, setUnits] = useState([]);
  const [selectedUnitId, setSelectedUnitId] = useState(null);
  const [isLoadingUnits, setIsLoadingUnits] = useState(true);
  const [toast, setToast] = useState(null); // { id, type: 'success' | 'error', message }

  // Create new unit form
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Edit selected unit metadata
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [isSavingMeta, setIsSavingMeta] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // Search existing characters
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState('all'); // 'all' | 'xiezi'
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isMutatingChars, setIsMutatingChars] = useState(false);

  const selectedUnit = useMemo(
    () => units.find((u) => u.id === selectedUnitId) || null,
    [units, selectedUnitId]
  );

  const selectedCharSet = useMemo(
    () => new Set((selectedUnit?.characters || []).map((c) => c.char)),
    [selectedUnit]
  );

  const showToast = useCallback((message, type = 'success') => {
    setToast({ id: Date.now() + Math.random(), type, message });
  }, []);

  const showStatus = useCallback((msg) => showToast(msg, 'success'), [showToast]);
  const showError = useCallback((msg) => showToast(msg, 'error'), [showToast]);

  useEffect(() => {
    if (!toast) return undefined;
    const duration = toast.type === 'error' ? 4000 : 2500;
    const timer = setTimeout(() => setToast(null), duration);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadUnits = useCallback(async () => {
    setIsLoadingUnits(true);
    try {
      const list = await fetchCustomUnits();
      setUnits(list);
      setSelectedUnitId((prev) => {
        if (prev && list.some((u) => u.id === prev)) return prev;
        return list[0]?.id || null;
      });
    } catch (err) {
      showError(err?.message || '无法加载自定义单元列表');
    } finally {
      setIsLoadingUnits(false);
    }
  }, [showError]);

  useEffect(() => {
    loadUnits();
  }, [loadUnits]);

  useEffect(() => {
    if (selectedUnit) {
      setEditTitle(selectedUnit.title || '');
      setEditDescription(selectedUnit.description || '');
    } else {
      setEditTitle('');
      setEditDescription('');
    }
  }, [selectedUnit]);

  // Debounced search against existing curriculum characters
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setIsSearching(false);
      return undefined;
    }

    let cancelled = false;
    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const data = await searchCurriculum(trimmed, { scope: searchScope, limit: 40 });
        if (!cancelled) {
          setSearchResults(data.results || []);
        }
      } catch {
        if (!cancelled) {
          setSearchResults([]);
        }
      } finally {
        if (!cancelled) {
          setIsSearching(false);
        }
      }
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, searchScope]);

  const upsertUnitInState = useCallback((updated) => {
    setUnits((prev) => {
      const exists = prev.some((u) => u.id === updated.id);
      if (exists) {
        return prev.map((u) => (u.id === updated.id ? updated : u));
      }
      return [...prev, updated];
    });
  }, []);

  const handleCreateUnit = async (e) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) {
      showError('请输入自定义单元名称');
      return;
    }
    setIsCreating(true);
    try {
      const created = await createCustomUnit({
        title,
        description: newDescription.trim(),
      });
      upsertUnitInState(created);
      setSelectedUnitId(created.id);
      setNewTitle('');
      setNewDescription('');
      showStatus(`已创建单元「${created.title}」`);
    } catch (err) {
      showError(err?.message || '创建单元失败');
    } finally {
      setIsCreating(false);
    }
  };

  const handleSaveUnitMeta = async (e) => {
    e.preventDefault();
    if (!selectedUnit) return;
    const title = editTitle.trim();
    if (!title) {
      showError('单元名称不能为空');
      return;
    }
    setIsSavingMeta(true);
    try {
      const updated = await updateCustomUnit(selectedUnit.id, {
        title,
        description: editDescription.trim(),
      });
      upsertUnitInState(updated);
      showStatus('单元信息已保存');
    } catch (err) {
      showError(err?.message || '保存单元信息失败');
    } finally {
      setIsSavingMeta(false);
    }
  };

  const handleDeleteUnit = async (unitId) => {
    try {
      await deleteCustomUnit(unitId);
      setConfirmDeleteId(null);
      setUnits((prev) => {
        const next = prev.filter((u) => u.id !== unitId);
        if (selectedUnitId === unitId) {
          setSelectedUnitId(next[0]?.id || null);
        }
        return next;
      });
      showStatus('已删除自定义单元');
    } catch (err) {
      showError(err?.message || '删除单元失败');
    }
  };

  const handleAddChar = async (char) => {
    if (!selectedUnit || selectedCharSet.has(char)) return;
    setIsMutatingChars(true);
    try {
      const updated = await addCharacterToCustomUnit(selectedUnit.id, char);
      upsertUnitInState(updated);
      showStatus(`已添加「${char}」`);
    } catch (err) {
      showError(err?.message || `添加「${char}」失败`);
    } finally {
      setIsMutatingChars(false);
    }
  };

  const handleAddAllMatches = async () => {
    if (!selectedUnit) return;
    const toAdd = searchResults
      .map((item) => item.char)
      .filter((ch) => !selectedCharSet.has(ch));
    if (toAdd.length === 0) return;

    setIsMutatingChars(true);
    try {
      const nextChars = [...selectedUnit.characters.map((c) => c.char), ...toAdd];
      const updated = await updateCustomUnit(selectedUnit.id, { characters: nextChars });
      upsertUnitInState(updated);
      showStatus(`已批量添加 ${toAdd.length} 个汉字`);
    } catch (err) {
      showError(err?.message || '批量添加汉字失败');
    } finally {
      setIsMutatingChars(false);
    }
  };

  const handleRemoveChar = async (char) => {
    if (!selectedUnit) return;
    setIsMutatingChars(true);
    try {
      const updated = await removeCharacterFromCustomUnit(selectedUnit.id, char);
      upsertUnitInState(updated);
      showStatus(`已移除「${char}」`);
    } catch (err) {
      showError(err?.message || `移除「${char}」失败`);
    } finally {
      setIsMutatingChars(false);
    }
  };

  const handleMoveChar = async (index, delta) => {
    if (!selectedUnit) return;
    const list = selectedUnit.characters.map((c) => c.char);
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= list.length) return;

    const next = [...list];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);

    setIsMutatingChars(true);
    try {
      const updated = await updateCustomUnit(selectedUnit.id, { characters: next });
      upsertUnitInState(updated);
    } catch (err) {
      showError(err?.message || '调整顺序失败');
    } finally {
      setIsMutatingChars(false);
    }
  };

  const unaddedMatchesCount = useMemo(
    () => searchResults.filter((item) => !selectedCharSet.has(item.char)).length,
    [searchResults, selectedCharSet]
  );

  const navigateTo = (href) => {
    if (onNavigate) {
      onNavigate(href);
    } else {
      window.location.assign(href);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50 via-emerald-50/40 to-sky-50/50 text-stone-800">
      {/* Header */}
      <header className="w-full max-w-5xl mx-auto px-4 pt-4 pb-2">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white/95 border-2 border-emerald-200 px-5 py-3.5 shadow-sm">
          <div className="flex items-center gap-3">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 border-2 border-amber-300 text-2xl shadow-inner"
              aria-hidden="true"
            >
              🐼
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-stone-800 leading-none">
                家长自定义单元管理
              </h1>
              <p className="text-xs sm:text-sm font-medium text-emerald-700 mt-1">
                搜索字库中的汉字并组成专属练习单元（自动保存到本地数据库）
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigateTo('/')}
            className="flex items-center gap-1.5 rounded-2xl border-2 border-stone-200 bg-stone-50 px-3.5 py-2 text-sm font-bold text-stone-700 hover:border-emerald-300 hover:bg-emerald-50 active:scale-95 transition cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>返回练习页</span>
          </button>
        </div>
      </header>

      <main className="w-full max-w-5xl mx-auto px-4 py-4 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Create Unit + Existing Units List */}
          <div className="lg:col-span-4 space-y-4">
            {/* Create Form */}
            <form
              onSubmit={handleCreateUnit}
              className="rounded-3xl bg-white/95 border-2 border-amber-200 p-4 shadow-sm space-y-3"
            >
              <div className="flex items-center gap-2">
                <FolderPlus className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                <h2 className="text-base font-bold text-stone-800">新建自定义单元</h2>
              </div>

              <div className="space-y-2">
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  maxLength={60}
                  placeholder="单元名称（例如：第1周听写、易错字）"
                  aria-label="新单元名称"
                  className="w-full rounded-xl border-2 border-stone-200 bg-stone-50 px-3 py-2 text-sm font-semibold text-stone-800 placeholder:text-stone-400 focus:border-emerald-400 focus:bg-white focus:outline-none"
                />
                <input
                  type="text"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  maxLength={200}
                  placeholder="备注说明（可选）"
                  aria-label="新单元备注说明"
                  className="w-full rounded-xl border-2 border-stone-200 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-700 placeholder:text-stone-400 focus:border-emerald-400 focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={isCreating}
                className="w-full flex items-center justify-center gap-1.5 rounded-2xl border-2 border-emerald-500 bg-emerald-500 px-4 py-2 text-sm font-bold text-white shadow-xs hover:bg-emerald-600 active:scale-95 transition cursor-pointer disabled:opacity-50"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{isCreating ? '创建中...' : '创建单元'}</span>
              </button>
            </form>

            {/* Saved Units List */}
            <div className="rounded-3xl bg-white/95 border-2 border-emerald-200 p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-amber-600" aria-hidden="true" />
                  <h2 className="text-base font-bold text-stone-800">
                    已有单元 ({units.length})
                  </h2>
                </div>
              </div>

              {isLoadingUnits ? (
                <p className="text-sm text-stone-500 py-4 text-center">加载中...</p>
              ) : units.length === 0 ? (
                <p className="rounded-2xl bg-stone-50 border border-dashed border-stone-300 px-3 py-5 text-center text-xs font-medium text-stone-500">
                  还没有自定义单元，先在上方创建一个吧！
                </p>
              ) : (
                <div className="space-y-2">
                  {units.map((unit) => {
                    const isSelected = unit.id === selectedUnitId;
                    const isConfirmingDelete = confirmDeleteId === unit.id;
                    const previewChars = (unit.characters || []).slice(0, 8);

                    return (
                      <div
                        key={unit.id}
                        className={`rounded-2xl border-2 p-3 transition ${
                          isSelected
                            ? 'bg-emerald-50 border-emerald-400 shadow-xs'
                            : 'bg-white border-stone-200 hover:border-emerald-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedUnitId(unit.id)}
                            className="flex-1 min-w-0 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-sm text-stone-800 truncate">
                                {unit.title}
                              </span>
                              <span className="flex-shrink-0 rounded-full bg-amber-100 border border-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                                {unit.characters.length} 字
                              </span>
                            </div>
                            {unit.description && (
                              <p className="text-xs text-stone-500 truncate mt-0.5">
                                {unit.description}
                              </p>
                            )}
                            {previewChars.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-2">
                                {previewChars.map((c) => (
                                  <span
                                    key={c.char}
                                    className="font-hanzi inline-flex h-6 w-6 items-center justify-center rounded-lg bg-white border border-stone-200 text-xs font-bold text-stone-700"
                                  >
                                    {c.char}
                                  </span>
                                ))}
                                {unit.characters.length > previewChars.length && (
                                  <span className="inline-flex items-center px-1 text-[11px] font-semibold text-stone-400">
                                    +{unit.characters.length - previewChars.length}
                                  </span>
                                )}
                              </div>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteId(isConfirmingDelete ? null : unit.id)
                            }
                            aria-label={`删除单元 ${unit.title}`}
                            title="删除单元"
                            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-500 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>

                        {isConfirmingDelete && (
                          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-rose-100/80 border border-rose-300 px-2.5 py-2 text-xs font-semibold text-rose-900">
                            <span>确定删除该单元？</span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg bg-white px-2 py-1 text-stone-700 border border-stone-200 cursor-pointer"
                              >
                                取消
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteUnit(unit.id)}
                                className="rounded-lg bg-rose-600 px-2 py-1 text-white font-bold cursor-pointer"
                              >
                                删除
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Unit Editor + Character Search + Unit Characters */}
          <div className="lg:col-span-8 space-y-4">
            {!selectedUnit ? (
              <div className="rounded-3xl bg-white/90 border-2 border-dashed border-stone-300 p-10 text-center space-y-2">
                <p className="text-3xl" aria-hidden="true">
                  📝
                </p>
                <h2 className="text-lg font-bold text-stone-700">请选择或创建一个自定义单元</h2>
                <p className="text-sm text-stone-500">
                  创建单元后，即可搜索现有字库（2,999 个汉字）并添加到单元中。
                </p>
              </div>
            ) : (
              <>
                {/* Selected Unit Metadata Editor */}
                <form
                  onSubmit={handleSaveUnitMeta}
                  className="rounded-3xl bg-white/95 border-2 border-emerald-200 p-4 sm:p-5 shadow-sm space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base sm:text-lg font-bold text-stone-800">
                      编辑单元：{selectedUnit.title}
                    </h2>
                    <button
                      type="button"
                      disabled={selectedUnit.characters.length === 0}
                      onClick={() =>
                        navigateTo(
                          `/?book=custom&lesson=${encodeURIComponent(selectedUnit.id)}`
                        )
                      }
                      className="flex items-center gap-1.5 rounded-2xl border-2 border-sky-400 bg-sky-500 px-3.5 py-1.5 text-xs sm:text-sm font-bold text-white shadow-xs hover:bg-sky-600 active:scale-95 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>去练习此单元</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      maxLength={60}
                      aria-label="编辑单元名称"
                      placeholder="单元名称"
                      className="sm:col-span-5 rounded-xl border-2 border-stone-200 bg-stone-50 px-3 py-2 text-sm font-bold text-stone-800 focus:border-emerald-400 focus:bg-white focus:outline-none"
                    />
                    <input
                      type="text"
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      maxLength={200}
                      aria-label="编辑单元备注"
                      placeholder="备注说明（可选）"
                      className="sm:col-span-5 rounded-xl border-2 border-stone-200 bg-stone-50 px-3 py-2 text-sm font-medium text-stone-700 focus:border-emerald-400 focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isSavingMeta}
                      className="sm:col-span-2 flex items-center justify-center gap-1.5 rounded-xl border-2 border-emerald-500 bg-emerald-500 px-3 py-2 text-sm font-bold text-white hover:bg-emerald-600 active:scale-95 transition cursor-pointer disabled:opacity-50"
                    >
                      <Save className="h-4 w-4" aria-hidden="true" />
                      <span>{isSavingMeta ? '保存中' : '保存'}</span>
                    </button>
                  </div>
                </form>

                {/* Search Existing Characters to Add */}
                <section className="rounded-3xl bg-white/95 border-2 border-amber-200 p-4 sm:p-5 shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Search className="h-5 w-5 text-amber-600" aria-hidden="true" />
                      <h3 className="text-base font-bold text-stone-800">
                        搜索现有字库并添加汉字
                      </h3>
                    </div>

                    <div
                      className="inline-flex rounded-xl border border-stone-200 bg-stone-50 p-0.5 text-xs font-bold"
                      role="group"
                      aria-label="搜索字库范围"
                    >
                      <button
                        type="button"
                        aria-pressed={searchScope === 'all'}
                        onClick={() => setSearchScope('all')}
                        className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                          searchScope === 'all'
                            ? 'bg-sky-500 text-white'
                            : 'text-stone-600 hover:text-stone-800'
                        }`}
                      >
                        全部识字
                      </button>
                      <button
                        type="button"
                        aria-pressed={searchScope === 'xiezi'}
                        onClick={() => setSearchScope('xiezi')}
                        className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                          searchScope === 'xiezi'
                            ? 'bg-emerald-500 text-white'
                            : 'text-stone-600 hover:text-stone-800'
                        }`}
                      >
                        仅写字表
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 rounded-2xl border-2 border-stone-200 bg-stone-50 px-3.5 py-2 focus-within:border-amber-400 focus-within:bg-white">
                    <Search className="h-4 w-4 text-stone-400 flex-shrink-0" aria-hidden="true" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="输入汉字（如 山）、拼音（如 shan）、词语，或直接粘贴一串汉字（如 天地人）..."
                      aria-label="搜索字库汉字"
                      className="flex-1 bg-transparent text-sm font-semibold text-stone-800 placeholder:text-stone-400 focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="清空搜索"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-stone-400 hover:bg-stone-200/70 hover:text-stone-600 cursor-pointer"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  {searchQuery.trim() && (
                    <div className="space-y-2.5">
                      {unaddedMatchesCount > 1 && (
                        <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2">
                          <span className="text-xs font-semibold text-amber-900">
                            找到 {searchResults.length} 个匹配汉字（{unaddedMatchesCount} 个尚未加入）
                          </span>
                          <button
                            type="button"
                            disabled={isMutatingChars}
                            onClick={handleAddAllMatches}
                            className="rounded-xl bg-amber-500 px-3 py-1 text-xs font-bold text-white hover:bg-amber-600 active:scale-95 transition cursor-pointer disabled:opacity-50"
                          >
                            一键添加全部 ({unaddedMatchesCount})
                          </button>
                        </div>
                      )}

                      {isSearching ? (
                        <p className="text-xs font-medium text-stone-400 py-2">正在搜索字库...</p>
                      ) : searchResults.length === 0 ? (
                        <p className="text-xs font-medium text-stone-400 py-2">
                          字库中没有找到匹配的汉字，请尝试其他汉字、拼音或切换到「全部识字」。
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-72 overflow-y-auto pr-1">
                          {searchResults.map((item) => {
                            const added = selectedCharSet.has(item.char);
                            return (
                              <button
                                key={item.char}
                                type="button"
                                disabled={added || isMutatingChars}
                                onClick={() => handleAddChar(item.char)}
                                className={`flex items-center justify-between gap-2 rounded-2xl border-2 p-2.5 text-left transition ${
                                  added
                                    ? 'bg-emerald-50/70 border-emerald-300 text-stone-500 cursor-default'
                                    : 'bg-white border-stone-200 hover:border-emerald-400 hover:bg-emerald-50/40 active:scale-95 cursor-pointer'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="font-hanzi text-2xl font-bold text-stone-800 leading-none">
                                    {item.char}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-emerald-700 leading-tight">
                                      {item.pinyin}
                                    </div>
                                    <div className="text-[10px] font-medium text-stone-400 truncate mt-0.5">
                                      {item.strokeCount}画 · {item.isXiezi ? '写' : '认'}
                                      {item.words?.[0] ? ` · ${item.words[0]}` : ''}
                                    </div>
                                  </div>
                                </div>

                                <span
                                  className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-xl ${
                                    added
                                      ? 'bg-emerald-500 text-white'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                  aria-hidden="true"
                                >
                                  {added ? (
                                    <Check className="h-4 w-4 stroke-[3]" />
                                  ) : (
                                    <Plus className="h-4 w-4 stroke-[2.5]" />
                                  )}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* Current Characters in Unit */}
                <section className="rounded-3xl bg-white/95 border-2 border-emerald-200 p-4 sm:p-5 shadow-sm space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-stone-800">
                      单元内汉字（{selectedUnit.characters.length} 字）
                    </h3>
                    {selectedUnit.characters.length > 0 && (
                      <span className="text-xs font-medium text-stone-500">
                        可用左右箭头调整练习顺序
                      </span>
                    )}
                  </div>

                  {selectedUnit.characters.length === 0 ? (
                    <div className="rounded-2xl bg-stone-50 border border-dashed border-stone-300 px-4 py-8 text-center text-sm font-medium text-stone-500">
                      该单元还没有汉字，请在上方搜索并点击添加。
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                      {selectedUnit.characters.map((item, idx) => (
                        <div
                          key={item.char}
                          className="relative flex flex-col items-center rounded-2xl border-2 border-stone-200 bg-amber-50/40 p-3 text-center"
                        >
                          <span className="absolute top-1.5 left-2 text-[10px] font-bold text-stone-400">
                            #{idx + 1}
                          </span>
                          <button
                            type="button"
                            disabled={isMutatingChars}
                            onClick={() => handleRemoveChar(item.char)}
                            aria-label={`从单元移除 ${item.char}`}
                            title="移除"
                            className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-lg text-stone-400 hover:bg-rose-100 hover:text-rose-600 cursor-pointer disabled:opacity-40"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>

                          <div className="font-hanzi text-3xl font-bold text-stone-800 leading-none mt-2">
                            {item.char}
                          </div>
                          <div className="text-xs font-bold text-emerald-700 mt-1">
                            {item.pinyin}
                          </div>
                          <div className="text-[11px] font-medium text-stone-500 mt-0.5 truncate max-w-full">
                            {item.strokeCount}画
                            {item.words?.[0] ? ` · ${item.words[0]}` : ''}
                          </div>

                          <div className="flex items-center gap-1.5 mt-2">
                            <button
                              type="button"
                              disabled={idx === 0 || isMutatingChars}
                              onClick={() => handleMoveChar(idx, -1)}
                              aria-label={`将 ${item.char} 前移`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 hover:border-emerald-300 hover:bg-emerald-50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                            >
                              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={
                                idx === selectedUnit.characters.length - 1 || isMutatingChars
                              }
                              onClick={() => handleMoveChar(idx, 1)}
                              aria-label={`将 ${item.char} 后移`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 hover:border-emerald-300 hover:bg-emerald-50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                            >
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      </main>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
