import { Check, Star } from 'lucide-react';
import { PACKS, getCharactersByPack } from '../data/curriculum';

export default function PackSelector({
  activePackId,
  activeChar,
  progress,
  onSelectPack,
  onSelectCharacter,
}) {
  const packCharacters = getCharactersByPack(activePackId);

  return (
    <section aria-label="Character packs" className="w-full max-w-4xl mx-auto px-4 mt-2">
      {/* Theme Tabs (single scrollable row on small screens, centered on wider screens) */}
      <div
        className="flex items-center justify-start sm:justify-center gap-2 mb-3 overflow-x-auto pb-1"
        role="group"
        aria-label="Character themes"
      >
        {PACKS.map((pack) => {
          const isActive = pack.id === activePackId;
          const packChars = getCharactersByPack(pack.id);
          const completedInPack = packChars.filter((c) => (progress[c.char]?.stars || 0) > 0).length;

          return (
            <button
              key={pack.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelectPack(pack.id)}
              className={`relative flex-shrink-0 flex items-center gap-1.5 rounded-2xl border-2 px-3.5 py-2 text-sm sm:text-base font-semibold transition cursor-pointer active:scale-95 ${
                isActive
                  ? `${pack.activeTab} ring-2 ring-offset-1 ring-stone-700/20`
                  : 'bg-white/90 text-stone-700 border-stone-200 hover:border-stone-300 hover:bg-white'
              }`}
            >
              <span aria-hidden="true">{pack.emoji}</span>
              <span>{pack.name}</span>
              {isActive && <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />}
              <span
                className={`ml-0.5 rounded-full px-1.5 py-0.5 text-xs font-bold ${
                  isActive ? 'bg-white/25 text-white' : 'bg-stone-100 text-stone-500'
                }`}
              >
                {completedInPack}/{packChars.length}
              </span>
            </button>
          );
        })}
      </div>

      {/* Character Pill Selector */}
      <div className="flex items-center justify-start sm:justify-center gap-2.5 overflow-x-auto pb-2 pt-1 px-1">
        {packCharacters.map((item) => {
          const isSelected = item.char === activeChar;
          const stars = progress[item.char]?.stars || 0;

          return (
            <button
              key={item.char}
              type="button"
              onClick={() => onSelectCharacter(item.char)}
              aria-current={isSelected ? 'true' : undefined}
              aria-label={`${item.char} (${item.meaning}), ${stars} of 3 stars`}
              className={`group relative flex-shrink-0 flex flex-col items-center justify-center min-w-[68px] rounded-2xl border-2 px-3 py-2 transition cursor-pointer active:scale-95 ${
                isSelected
                  ? 'bg-emerald-50 border-emerald-500 shadow-md shadow-emerald-100 ring-2 ring-emerald-300/60'
                  : 'bg-white border-stone-200 hover:border-emerald-300 hover:bg-emerald-50/40'
              }`}
            >
              <div className="flex items-center gap-1">
                <span className="text-xs" aria-hidden="true">
                  {item.emoji}
                </span>
                <span className="font-hanzi text-2xl font-bold text-stone-800 leading-none">
                  {item.char}
                </span>
              </div>
              <span className="text-[11px] font-medium text-stone-500 mt-1 leading-none">
                {item.meaning}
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
