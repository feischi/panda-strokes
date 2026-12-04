import { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Search, Star, X } from 'lucide-react';
import { searchCurriculum } from '../api/client';

export default function PackSelector({
  books,
  activeBookId,
  units,
  lessons,
  activeLessonId,
  lessonCharacters,
  activeChar,
  scope,
  curriculumTotals = { xieziCharacters: 2486, totalCharacters: 2999 },
  progress,
  onChangeScope,
  onSelectBook,
  onSelectLesson,
  onSelectCharacter,
  onJumpToCharacter,
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!searchOpen || !trimmed) {
      setSearchResults([]);
      setIsSearching(false);
      return undefined;
    }

    let cancelled = false;
    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const data = await searchCurriculum(trimmed, { scope, limit: 24 });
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
  }, [searchOpen, searchQuery, scope]);

  const activeLessonIndex = lessons.findIndex((l) => l.id === activeLessonId);
  const canPrevLesson = activeLessonIndex > 0;
  const canNextLesson = activeLessonIndex >= 0 && activeLessonIndex < lessons.length - 1;

  // Group lessons by unit for the lesson dropdown
  const unitById = new Map(units.map((u) => [u.id, u]));

  return (
    <section aria-label="统编版小学语文课程选择" className="w-full max-w-4xl mx-auto px-4 mt-2 space-y-2.5">
      {/* Top Bar: Scope Toggle (写字表 / 全部识字) + Character Search */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex items-center rounded-2xl border-2 border-emerald-200 bg-white/90 p-1 shadow-2xs"
          role="group"
          aria-label="字表范围"
        >
          <button
            type="button"
            aria-pressed={scope === 'xiezi'}
            onClick={() => onChangeScope('xiezi')}
            className={`rounded-xl px-3 py-1.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
              scope === 'xiezi'
                ? 'bg-emerald-500 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-800 hover:bg-stone-50'
            }`}
          >
            写字表 ({curriculumTotals.xieziCharacters})
          </button>
          <button
            type="button"
            aria-pressed={scope === 'all'}
            onClick={() => onChangeScope('all')}
            className={`rounded-xl px-3 py-1.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
              scope === 'all'
                ? 'bg-sky-500 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-800 hover:bg-stone-50'
            }`}
          >
            全部识字 ({curriculumTotals.totalCharacters})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSearchOpen((open) => !open);
              setSearchQuery('');
            }}
            aria-expanded={searchOpen}
            className={`flex items-center gap-1.5 rounded-2xl border-2 px-3 py-1.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
              searchOpen
                ? 'bg-amber-100 border-amber-400 text-amber-900'
                : 'bg-white/90 border-stone-200 text-stone-700 hover:border-emerald-300'
            }`}
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>查字 / 拼音</span>
          </button>
        </div>
      </div>

      {/* Expandable Search Panel */}
      {searchOpen && (
        <div className="rounded-2xl border-2 border-amber-300 bg-white/95 p-3 shadow-sm space-y-2.5">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-stone-400 flex-shrink-0" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="输入汉字、拼音 (如 shan) 或词语..."
              aria-label="搜索汉字或拼音"
              autoFocus
              className="flex-1 bg-transparent text-sm font-semibold text-stone-800 placeholder:text-stone-400 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="清空搜索"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-stone-400 hover:bg-stone-100 hover:text-stone-600 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {searchQuery.trim() && (
            <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto pt-1 border-t border-stone-100">
              {isSearching ? (
                <span className="text-xs font-medium text-stone-400 py-1">搜索中...</span>
              ) : searchResults.length === 0 ? (
                <span className="text-xs font-medium text-stone-400 py-1">没有找到匹配的汉字</span>
              ) : (
                searchResults.map((item) => {
                  const stars = progress[item.char]?.stars || 0;
                  return (
                    <button
                      key={item.char}
                      type="button"
                      onClick={() => {
                        onJumpToCharacter(item);
                        setSearchOpen(false);
                        setSearchQuery('');
                      }}
                      className="flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-semibold text-stone-800 hover:border-emerald-400 hover:bg-emerald-50 cursor-pointer"
                    >
                      <span className="font-hanzi text-base font-bold">{item.char}</span>
                      <span className="text-emerald-700">{item.pinyin}</span>
                      {stars > 0 && (
                        <span className="inline-flex items-center text-amber-500">
                          <Star className="h-3 w-3 fill-amber-400" aria-hidden="true" />
                          {stars}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* 12 Grade / Semester Pills (一上 -> 六下) */}
      <div
        className="flex items-center justify-start gap-1.5 overflow-x-auto pb-1"
        role="group"
        aria-label="年级与册别"
      >
        {books.map((book) => {
          const isActive = book.id === activeBookId;
          const isCustom = Boolean(book.isCustom || book.id === 'custom');
          return (
            <button
              key={book.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelectBook(book.id)}
              className={`flex-shrink-0 flex items-center gap-1.5 rounded-2xl border-2 px-3 py-1.5 text-xs sm:text-sm font-bold transition cursor-pointer active:scale-95 ${
                isActive
                  ? isCustom
                    ? 'bg-amber-500 text-white border-amber-600 shadow-sm shadow-amber-200'
                    : 'bg-emerald-500 text-white border-emerald-600 shadow-sm shadow-emerald-200'
                  : isCustom
                  ? 'bg-amber-50/90 text-amber-900 border-amber-300 hover:border-amber-400 hover:bg-amber-50'
                  : 'bg-white/90 text-stone-700 border-stone-200 hover:border-emerald-300 hover:bg-white'
              }`}
            >
              {isCustom && (
                <Star
                  className={`h-3.5 w-3.5 ${isActive ? 'fill-white text-white' : 'fill-amber-400 text-amber-500'}`}
                  aria-hidden="true"
                />
              )}
              <span>{book.short}</span>
              {isActive && <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />}
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                  isActive ? 'bg-white/25 text-white' : 'bg-stone-100 text-stone-500'
                }`}
              >
                {book.unlockedCount}/{book.totalChars}
              </span>
            </button>
          );
        })}
      </div>

      {/* Lesson Selector Row */}
      {lessons.length > 0 && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!canPrevLesson}
            onClick={() => canPrevLesson && onSelectLesson(lessons[activeLessonIndex - 1].id)}
            aria-label="上一课"
            title="上一课"
            className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-2xl border-2 border-stone-200 bg-white text-stone-600 hover:border-emerald-300 hover:bg-emerald-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <select
            value={activeLessonId || ''}
            onChange={(e) => onSelectLesson(e.target.value)}
            aria-label="选择课文"
            className="flex-1 min-w-0 rounded-2xl border-2 border-stone-200 bg-white px-3.5 py-2 text-sm font-bold text-stone-800 focus:border-emerald-400 focus:outline-none cursor-pointer"
          >
            {units.map((unit) => {
              const unitLessons = lessons.filter((l) => l.unitId === unit.id);
              if (unitLessons.length === 0) return null;
              return (
                <optgroup key={unit.id} label={`${unit.title} · ${unit.theme}`}>
                  {unitLessons.map((lesson) => (
                    <option key={lesson.id} value={lesson.id}>
                      {lesson.kind} {lesson.lessonNo} · {lesson.title}
                    </option>
                  ))}
                </optgroup>
              );
            })}
            {/* Fallback for any lesson whose unit wasn't matched */}
            {lessons
              .filter((l) => !unitById.has(l.unitId))
              .map((lesson) => (
                <option key={lesson.id} value={lesson.id}>
                  {lesson.kind} {lesson.lessonNo} · {lesson.title}
                </option>
              ))}
          </select>

          <button
            type="button"
            disabled={!canNextLesson}
            onClick={() => canNextLesson && onSelectLesson(lessons[activeLessonIndex + 1].id)}
            aria-label="下一课"
            title="下一课"
            className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-2xl border-2 border-stone-200 bg-white text-stone-600 hover:border-emerald-300 hover:bg-emerald-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Character Pill Strip for Active Lesson */}
      <div className="flex items-center justify-start gap-2 overflow-x-auto pb-2 pt-0.5 px-0.5">
        {lessonCharacters.map((item) => {
          const isSelected = item.char === activeChar;
          const stars = progress[item.char]?.stars || 0;

          return (
            <button
              key={`${item.lessonId}-${item.char}`}
              type="button"
              onClick={() => onSelectCharacter(item.char)}
              aria-current={isSelected ? 'true' : undefined}
              aria-label={`${item.char} (${item.pinyin}), ${stars} / 3 星`}
              className={`group relative flex-shrink-0 flex flex-col items-center justify-center min-w-[64px] rounded-2xl border-2 px-3 py-2 transition cursor-pointer active:scale-95 ${
                isSelected
                  ? 'bg-emerald-50 border-emerald-500 shadow-md shadow-emerald-100 ring-2 ring-emerald-300/60'
                  : 'bg-white border-stone-200 hover:border-emerald-300 hover:bg-emerald-50/40'
              }`}
            >
              {scope === 'all' && (
                <span
                  className={`absolute top-1 right-1 rounded-md px-1 text-[9px] font-bold leading-tight ${
                    item.isXiezi
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-sky-100 text-sky-700'
                  }`}
                >
                  {item.isXiezi ? '写' : '认'}
                </span>
              )}

              <span className="font-hanzi text-2xl font-bold text-stone-800 leading-none">
                {item.char}
              </span>
              <span className="text-[11px] font-semibold text-emerald-700 mt-1 leading-none">
                {item.pinyin}
              </span>

              {/* Star Badges */}
              <div className="flex items-center gap-0.5 mt-1.5" aria-hidden="true">
                {[1, 2, 3].map((slot) => (
                  <Star
                    key={slot}
                    className={`h-3 w-3 ${
                      slot <= stars
                        ? 'fill-amber-400 text-amber-500'
                        : 'fill-stone-100 text-stone-300'
                    }`}
                  />
                ))}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
