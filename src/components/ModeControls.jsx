import { useRef } from 'react';
import { Lightbulb, RotateCcw } from 'lucide-react';

const MODES = [
  {
    id: 'watch',
    emoji: '👀',
    label: 'Watch',
    description: 'See stroke order',
    activeClass: 'bg-sky-500 text-white border-sky-600 shadow-md shadow-sky-200',
  },
  {
    id: 'trace',
    emoji: '✍️',
    label: 'Trace',
    description: 'Draw on the guide',
    activeClass: 'bg-emerald-500 text-white border-emerald-600 shadow-md shadow-emerald-200',
  },
  {
    id: 'memory',
    emoji: '🧠',
    label: 'Memory',
    description: 'Write from memory (3★)',
    activeClass: 'bg-violet-500 text-white border-violet-600 shadow-md shadow-violet-200',
  },
];

export default function ModeControls({
  mode,
  isCompleted = false,
  onChangeMode,
  onReplay,
  onHint,
}) {
  const radioRefs = useRef([]);

  const handleRadioKeyDown = (event, index) => {
    let nextIndex = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % MODES.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + MODES.length) % MODES.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = MODES.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      onChangeMode(MODES[nextIndex].id);
      radioRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div className="w-full space-y-2.5">
      {/* Three Learning Modes */}
      <div
        className="grid grid-cols-3 gap-2"
        role="radiogroup"
        aria-label="Learning mode"
      >
        {MODES.map((m, index) => {
          const isActive = mode === m.id;
          return (
            <button
              key={m.id}
              ref={(el) => {
                radioRefs.current[index] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isActive}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onChangeMode(m.id)}
              onKeyDown={(e) => handleRadioKeyDown(e, index)}
              className={`flex flex-col items-center justify-center rounded-2xl border-2 px-2 py-2.5 text-center transition cursor-pointer active:scale-95 ${
                isActive
                  ? m.activeClass
                  : 'bg-white border-stone-200 text-stone-700 hover:border-stone-300 hover:bg-stone-50'
              }`}
            >
              <span className="text-xl leading-none" aria-hidden="true">
                {m.emoji}
              </span>
              <span className="text-sm sm:text-base font-bold mt-1 leading-tight">
                {m.label}
              </span>
              <span
                className={`text-[11px] leading-tight mt-0.5 hidden sm:block ${
                  isActive ? 'text-white/90' : 'text-stone-400'
                }`}
              >
                {m.description}
              </span>
            </button>
          );
        })}
      </div>

      {/* Replay & Hint Action Buttons */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onReplay}
          className="flex items-center justify-center gap-2 rounded-2xl border-2 border-stone-200 bg-white px-4 py-2.5 text-sm sm:text-base font-bold text-stone-700 hover:border-sky-300 hover:bg-sky-50 active:scale-95 transition cursor-pointer"
        >
          <RotateCcw className="h-4 w-4 text-sky-600" aria-hidden="true" />
          <span>{mode === 'watch' ? 'Replay Watch' : 'Reset Stroke'}</span>
        </button>

        <button
          type="button"
          onClick={onHint}
          disabled={mode === 'watch' || isCompleted}
          className="flex items-center justify-center gap-2 rounded-2xl border-2 border-amber-300 bg-amber-50 px-4 py-2.5 text-sm sm:text-base font-bold text-amber-900 hover:bg-amber-100 active:scale-95 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:active:scale-100"
        >
          <Lightbulb className="h-4 w-4 text-amber-500" aria-hidden="true" />
          <span>Show Hint</span>
        </button>
      </div>
    </div>
  );
}
