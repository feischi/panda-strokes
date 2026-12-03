import { BookOpen, ChevronLeft, ChevronRight, MessageSquareQuote, Star, Volume2 } from 'lucide-react';

export default function CharacterCard({
  character,
  bookName,
  lessonLabel,
  starsEarned,
  onSpeak,
  onSpeakText,
  onPrev,
  onNext,
}) {
  if (!character) return null;

  const altReadings = Array.isArray(character.readings)
    ? character.readings.filter((r) => r.py && r.py !== character.pinyin)
    : [];
  const words = Array.isArray(character.words) ? character.words.slice(0, 6) : [];

  return (
    <div className="w-full rounded-3xl bg-white/95 border-2 border-amber-200 p-4 sm:p-5 shadow-sm">
      {/* Top Row: Prev / Hanzi Tile + Pinyin + Stars / Next */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onPrev}
          aria-label="上一个字"
          className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl border-2 border-stone-200 bg-stone-50 text-stone-600 hover:bg-amber-50 hover:border-amber-300 active:scale-95 transition cursor-pointer"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1 justify-center sm:justify-start">
          <div className="flex h-16 w-16 sm:h-20 sm:w-20 flex-shrink-0 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-100 to-emerald-100 border-2 border-amber-200 font-hanzi text-4xl sm:text-5xl font-bold text-stone-800 shadow-inner">
            {character.char}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-bold text-emerald-700 leading-none">
                {character.pinyin}
              </span>
              {character.strokeCount > 0 && (
                <span className="rounded-full bg-stone-100 border border-stone-200 px-2 py-0.5 text-xs font-bold text-stone-600">
                  {character.strokeCount} 画
                </span>
              )}
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                  character.isXiezi
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-sky-100 text-sky-800'
                }`}
              >
                {character.isXiezi ? '写字表' : '识字表'}
              </span>
            </div>

            {altReadings.length > 0 && (
              <p className="text-xs font-semibold text-amber-700 mt-1">
                多音字：{altReadings.map((r) => r.py).join(' / ')}
              </p>
            )}

            {(bookName || lessonLabel) && (
              <p className="flex items-center gap-1 text-xs font-medium text-stone-500 mt-1 truncate">
                <BookOpen className="h-3.5 w-3.5 text-emerald-600 flex-shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {[bookName, lessonLabel].filter(Boolean).join(' · ')}
                </span>
              </p>
            )}

            <div className="flex items-center gap-1 mt-1.5" aria-label={`最高成绩：${starsEarned} / 3 星`}>
              {[1, 2, 3].map((slot) => (
                <Star
                  key={slot}
                  aria-hidden="true"
                  className={`h-4 w-4 ${
                    slot <= starsEarned
                      ? 'fill-amber-400 text-amber-500'
                      : 'fill-stone-100 text-stone-300'
                  }`}
                />
              ))}
              {starsEarned === 3 && (
                <span className="ml-1 text-xs font-bold text-amber-600">已掌握</span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onNext}
          aria-label="下一个字"
          className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl border-2 border-stone-200 bg-stone-50 text-stone-600 hover:bg-amber-50 hover:border-amber-300 active:scale-95 transition cursor-pointer"
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Pronunciation Button + Example Words (组词) */}
      <div className="mt-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 flex-1">
            <span className="text-xs font-bold text-stone-500 mr-0.5">组词：</span>
            {words.length > 0 ? (
              words.map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => (onSpeakText ? onSpeakText(word) : onSpeak?.())}
                  title={`点击听 "${word}" 读音`}
                  className="rounded-xl border border-amber-200 bg-amber-50/90 px-2.5 py-1 text-xs sm:text-sm font-semibold text-stone-700 hover:bg-amber-100 hover:border-amber-300 active:scale-95 transition cursor-pointer font-hanzi"
                >
                  {word}
                </button>
              ))
            ) : (
              <span className="text-xs text-stone-400">暂无例词</span>
            )}
          </div>

          <button
            type="button"
            onClick={onSpeak}
            aria-label={`听 ${character.char} (${character.pinyin}) 的发音`}
            className="flex items-center justify-center gap-1.5 rounded-2xl border-2 border-sky-400 bg-gradient-to-b from-sky-400 to-sky-500 px-3.5 py-2 text-sm font-bold text-white shadow-sm hover:brightness-105 active:scale-95 transition cursor-pointer flex-shrink-0"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            <span>听发音</span>
          </button>
        </div>

        {/* Example Sentence (例句) */}
        {character.sentence && (
          <button
            type="button"
            onClick={() => (onSpeakText ? onSpeakText(character.sentence) : onSpeak?.())}
            title="点击听例句朗读"
            className="w-full flex items-start gap-2 rounded-2xl bg-emerald-50/80 border border-emerald-200 px-3.5 py-2.5 text-left hover:bg-emerald-50 active:scale-[0.99] transition cursor-pointer"
          >
            <MessageSquareQuote
              className="h-4 w-4 text-emerald-600 flex-shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span className="text-xs sm:text-sm font-medium text-stone-700 leading-snug font-hanzi">
              {character.sentence}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
