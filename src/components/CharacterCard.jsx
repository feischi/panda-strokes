import { ChevronLeft, ChevronRight, Lightbulb, Star, Volume2 } from 'lucide-react';

export default function CharacterCard({
  character,
  starsEarned,
  onSpeak,
  onPrev,
  onNext,
}) {
  if (!character) return null;

  return (
    <div className="w-full rounded-3xl bg-white/95 border-2 border-amber-200 p-4 sm:p-5 shadow-sm">
      {/* Top Row: Prev / Pictograph + Pinyin / Next */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onPrev}
          aria-label="Previous character"
          className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl border-2 border-stone-200 bg-stone-50 text-stone-600 hover:bg-amber-50 hover:border-amber-300 active:scale-95 transition cursor-pointer"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <div
            className="flex h-16 w-16 sm:h-20 sm:w-20 flex-shrink-0 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-100 to-emerald-100 border-2 border-amber-200 text-4xl sm:text-5xl shadow-inner"
            aria-hidden="true"
          >
            {character.emoji}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-hanzi text-3xl sm:text-4xl font-bold text-stone-800 leading-none">
                {character.char}
              </span>
              <span className="text-xl sm:text-2xl font-bold text-emerald-700">
                {character.pinyin}
              </span>
            </div>
            <p className="text-base sm:text-lg font-semibold text-stone-600 mt-0.5">
              {character.meaning}
            </p>
            <div className="flex items-center gap-1 mt-1" aria-label={`Best score: ${starsEarned} of 3 stars`}>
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
                <span className="ml-1 text-xs font-bold text-amber-600">Mastered!</span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onNext}
          aria-label="Next character"
          className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl border-2 border-stone-200 bg-stone-50 text-stone-600 hover:bg-amber-50 hover:border-amber-300 active:scale-95 transition cursor-pointer"
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Kid-Friendly Hint + Audio Pronunciation Button */}
      <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2 rounded-2xl bg-amber-50/90 border border-amber-200 px-3.5 py-2.5 flex-1">
          <Lightbulb className="h-4 w-4 text-amber-500 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-sm font-medium text-stone-700 leading-snug">
            {character.hint}
          </p>
        </div>

        <button
          type="button"
          onClick={onSpeak}
          aria-label={`Hear pronunciation for ${character.char} (${character.pinyin})`}
          className="flex items-center justify-center gap-2 rounded-2xl border-2 border-sky-400 bg-gradient-to-b from-sky-400 to-sky-500 px-4 py-2.5 text-sm sm:text-base font-bold text-white shadow-sm hover:brightness-105 active:scale-95 transition cursor-pointer flex-shrink-0"
        >
          <Volume2 className="h-5 w-5" aria-hidden="true" />
          <span>Hear It</span>
        </button>
      </div>
    </div>
  );
}
