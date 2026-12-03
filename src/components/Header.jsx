import { BookOpen, CloudOff, Sparkles, Star, Volume2, VolumeX } from 'lucide-react';

export default function Header({
  activeProfile,
  unlockedCount,
  totalCharacters,
  totalStars,
  maxStars,
  isMuted,
  isOnline,
  onToggleMute,
  onOpenStickers,
  onOpenProfiles,
}) {
  return (
    <header className="w-full max-w-4xl mx-auto px-4 pt-4 pb-2">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white/90 backdrop-blur border-2 border-emerald-200 px-4 py-3 shadow-sm">
        {/* Brand Title */}
        <div className="flex items-center gap-3">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 border-2 border-emerald-300 text-3xl shadow-inner animate-float-gentle"
            aria-hidden="true"
          >
            🐼
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-stone-800 leading-none">
              Panda Strokes
            </h1>
            <p className="text-xs sm:text-sm font-medium text-emerald-700 mt-0.5">
              Write Chinese step by step!
            </p>
          </div>
        </div>

        {/* Right Controls: Profile, Stars, Sound Toggle, Sticker Book */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {/* Active Learner Profile Button */}
          {activeProfile && (
            <button
              type="button"
              onClick={onOpenProfiles}
              aria-label={`Switch learner profile (${activeProfile.name})`}
              title={
                isOnline
                  ? `Learner: ${activeProfile.name} (saved to database)`
                  : `Learner: ${activeProfile.name} (offline — saved locally)`
              }
              className="flex items-center gap-1.5 rounded-2xl border-2 border-emerald-200 bg-emerald-50/90 px-2.5 sm:px-3 py-1.5 text-sm font-bold text-emerald-900 hover:bg-emerald-100 active:scale-95 transition cursor-pointer"
            >
              <span className="text-base leading-none" aria-hidden="true">
                {activeProfile.avatar}
              </span>
              <span className="max-w-[90px] sm:max-w-[120px] truncate">{activeProfile.name}</span>
              {!isOnline && (
                <CloudOff
                  className="h-3.5 w-3.5 text-amber-600 flex-shrink-0"
                  aria-label="Offline mode"
                />
              )}
            </button>
          )}

          {/* Star Counter Pill (visible on all screen sizes) */}
          <div
            className="flex items-center gap-1.5 rounded-2xl bg-amber-100 border-2 border-amber-300 px-2.5 sm:px-3 py-1.5 text-amber-900 font-semibold text-xs sm:text-sm"
            title={`Earned ${totalStars} out of ${maxStars} stars`}
          >
            <Star className="h-4 w-4 fill-amber-400 text-amber-500" aria-hidden="true" />
            <span>
              {totalStars}/{maxStars}
            </span>
          </div>

          {/* Mute Toggle */}
          <button
            type="button"
            onClick={onToggleMute}
            aria-pressed={isMuted}
            aria-label={isMuted ? 'Unmute sounds and voice' : 'Mute sounds and voice'}
            title={isMuted ? 'Unmute sound' : 'Mute sound'}
            className="flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 active:scale-95 transition cursor-pointer"
          >
            {isMuted ? (
              <VolumeX className="h-5 w-5 text-rose-500" aria-hidden="true" />
            ) : (
              <Volume2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
            )}
          </button>

          {/* Sticker Book Toggle */}
          <button
            type="button"
            onClick={onOpenStickers}
            className="flex items-center gap-2 rounded-2xl border-2 border-amber-400 bg-gradient-to-b from-amber-300 to-amber-400 px-3 sm:px-3.5 py-2 text-sm sm:text-base font-bold text-amber-950 shadow-sm hover:brightness-105 active:scale-95 transition cursor-pointer"
          >
            <BookOpen className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
            <span>Stickers</span>
            <span className="inline-flex items-center gap-1 rounded-xl bg-white/85 px-2 py-0.5 text-xs font-bold text-amber-800">
              <Sparkles className="h-3 w-3 text-amber-500" aria-hidden="true" />
              {unlockedCount}/{totalCharacters}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
