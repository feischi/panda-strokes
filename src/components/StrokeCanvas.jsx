import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import HanziWriter from 'hanzi-writer';
import confetti from 'canvas-confetti';
import { ArrowRight, Brain, Loader2, Sparkles, Star } from 'lucide-react';
import {
  playCompleteFanfare,
  playCorrectStroke,
  playErrorNudge,
} from '../utils/soundEffects';

const TRACE_PAUSE_HINT_MS = 4500;

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const StrokeCanvas = forwardRef(function StrokeCanvas(
  {
    character,
    mode,
    onWatchComplete,
    onQuizComplete,
    onCompletionChange,
    onSwitchToMemory,
    onNextCharacter,
  },
  ref
) {
  const containerRef = useRef(null);
  const targetRef = useRef(null);
  const writerRef = useRef(null);
  const currentStrokeRef = useRef(0);
  const totalStrokesRef = useRef(0);
  const hintTimerRef = useRef(null);
  const isCompletedRef = useRef(false);

  // Keep latest callbacks in refs so effect never holds stale closures
  const onWatchCompleteRef = useRef(onWatchComplete);
  const onQuizCompleteRef = useRef(onQuizComplete);
  const onCompletionChangeRef = useRef(onCompletionChange);

  useEffect(() => {
    onWatchCompleteRef.current = onWatchComplete;
  }, [onWatchComplete]);

  useEffect(() => {
    onQuizCompleteRef.current = onQuizComplete;
  }, [onQuizComplete]);

  useEffect(() => {
    onCompletionChangeRef.current = onCompletionChange;
  }, [onCompletionChange]);

  const [canvasSize, setCanvasSize] = useState(320);
  const [replayNonce, setReplayNonce] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [strokeProgress, setStrokeProgress] = useState({ current: 0, total: 0 });
  const [feedback, setFeedback] = useState(null);
  const [completionInfo, setCompletionInfo] = useState(null);

  // Measure responsive square container so HanziWriter pointer mapping stays 1:1
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const measured = Math.round(el.clientWidth);
      if (measured > 120) {
        setCanvasSize((prev) => (Math.abs(prev - measured) > 4 ? measured : prev));
      }
    };

    updateSize();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateSize);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const clearHintTimer = () => {
    if (hintTimerRef.current) {
      clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  };

  const schedulePauseHint = (activeMode) => {
    clearHintTimer();
    if (activeMode !== 'trace' || isCompletedRef.current) return;

    hintTimerRef.current = setTimeout(() => {
      if (
        writerRef.current &&
        !isCompletedRef.current &&
        currentStrokeRef.current < totalStrokesRef.current
      ) {
        try {
          writerRef.current.highlightStroke(currentStrokeRef.current);
          setFeedback('Follow the glowing green stroke!');
        } catch {
          // Ignore if quiz already completed or cancelled
        }
      }
    }, TRACE_PAUSE_HINT_MS);
  };

  useImperativeHandle(
    ref,
    () => ({
      replay() {
        setReplayNonce((n) => n + 1);
      },
      showHint() {
        if (
          mode === 'watch' ||
          isCompletedRef.current ||
          !writerRef.current ||
          currentStrokeRef.current >= totalStrokesRef.current
        ) {
          return;
        }
        try {
          writerRef.current.highlightStroke(currentStrokeRef.current);
          setFeedback('Follow the glowing green stroke!');
        } catch {
          // Ignore if not in active quiz
        }
      },
    }),
    [mode]
  );

  useEffect(() => {
    const targetEl = targetRef.current;
    if (!targetEl || !character) return undefined;

    let isCancelled = false;
    let watchTimeoutId = null;

    clearHintTimer();
    targetEl.innerHTML = '';
    writerRef.current = null;
    currentStrokeRef.current = 0;
    totalStrokesRef.current = 0;
    isCompletedRef.current = false;
    onCompletionChangeRef.current?.(false);

    setIsLoading(true);
    setLoadError(false);
    setCompletionInfo(null);
    setStrokeProgress({ current: 0, total: 0 });
    setFeedback(
      mode === 'watch'
        ? 'Watch carefully how each stroke is drawn!'
        : mode === 'trace'
        ? 'Trace along the outline in order!'
        : 'Write from memory for 3 stars!'
    );

    const sleep = (ms) =>
      new Promise((resolve) => {
        watchTimeoutId = setTimeout(resolve, ms);
      });

    const writer = HanziWriter.create(targetEl, character.char, {
      width: canvasSize,
      height: canvasSize,
      padding: 16,
      charDataLoader: (char, onLoad, onError) => {
        fetch(`/strokes/${encodeURIComponent(char)}.json`)
          .then((res) => {
            if (!res.ok) throw new Error(`Failed to load stroke data for ${char}`);
            return res.json();
          })
          .then(onLoad)
          .catch(onError);
      },
      strokeAnimationSpeed: 0.85,
      delayBetweenStrokes: 350,
      drawingWidth: 28,
      leniency: 1.5,
      showHintAfterMisses: mode === 'trace' ? 1 : 2,
      showOutline: mode !== 'memory',
      showCharacter: false,
      strokeColor: '#1c1917',
      outlineColor: '#d6d3d1',
      highlightColor: '#10b981',
      drawingColor: '#059669',
      highlightOnComplete: true,
      onLoadCharDataSuccess: async (charData) => {
        if (isCancelled) return;
        const total = charData?.strokes?.length || 0;
        totalStrokesRef.current = total;
        setIsLoading(false);
        setStrokeProgress({ current: 0, total });

        if (mode === 'watch') {
          try {
            await writer.hideCharacter({ duration: 0 });
            for (let i = 0; i < total; i += 1) {
              if (isCancelled) return;
              setStrokeProgress({ current: i + 1, total });
              const res = await writer.animateStroke(i);
              if (isCancelled || res?.canceled) return;
              if (i < total - 1) {
                await sleep(350);
              }
            }
            if (isCancelled) return;
            setFeedback('Great watching! Now it is your turn to trace!');
            await sleep(650);
            if (!isCancelled) {
              onWatchCompleteRef.current?.();
            }
          } catch {
            // Animation interrupted by cleanup
          }
          return;
        }

        // Trace or Memory interactive quiz
        schedulePauseHint(mode);
        writer.quiz({
          onCorrectStroke: (strokeData) => {
            if (isCancelled) return;
            const completedCount = strokeData.strokeNum + 1;
            currentStrokeRef.current = completedCount;
            setStrokeProgress({ current: completedCount, total });
            playCorrectStroke(strokeData.strokeNum);
            setFeedback(
              strokeData.strokesRemaining > 0
                ? `Nice stroke! ${strokeData.strokesRemaining} left.`
                : 'Amazing finish!'
            );
            if (strokeData.strokesRemaining > 0) {
              schedulePauseHint(mode);
            } else {
              clearHintTimer();
            }
          },
          onMistake: () => {
            if (isCancelled) return;
            playErrorNudge();
            setFeedback(
              mode === 'trace'
                ? 'Oops! Follow the glowing green path.'
                : 'Almost! Try that stroke again.'
            );
            schedulePauseHint(mode);
          },
          onComplete: (summaryData) => {
            if (isCancelled) return;
            clearHintTimer();
            isCompletedRef.current = true;
            onCompletionChangeRef.current?.(true);

            const starsAwarded = mode === 'memory' ? 3 : 2;
            const totalMistakes = summaryData?.totalMistakes ?? 0;
            playCompleteFanfare();

            if (!prefersReducedMotion()) {
              confetti({
                particleCount: 75,
                spread: 75,
                origin: { y: 0.65 },
                colors: ['#10b981', '#fbbf24', '#38bdf8', '#fb7185'],
                disableForReducedMotion: true,
              });
            }

            setCompletionInfo({
              starsAwarded,
              totalMistakes,
            });
            setFeedback(
              mode === 'memory'
                ? 'Memory Master! You earned 3 gold stars!'
                : 'Great tracing! You earned 2 stars!'
            );
            onQuizCompleteRef.current?.({
              char: character.char,
              mode,
              starsAwarded,
              totalMistakes,
            });
          },
        });
      },
      onLoadCharDataError: () => {
        if (isCancelled) return;
        setIsLoading(false);
        setLoadError(true);
        setFeedback('Could not load stroke data. Please check your connection.');
      },
    });

    writerRef.current = writer;

    return () => {
      isCancelled = true;
      clearHintTimer();
      if (watchTimeoutId) {
        clearTimeout(watchTimeoutId);
      }
      if (writerRef.current) {
        try {
          writerRef.current.cancelQuiz();
          writerRef.current._renderState?.cancelAll?.();
        } catch {
          // Ignore cleanup errors
        }
        writerRef.current = null;
      }
      targetEl.innerHTML = '';
    };
  }, [character.char, mode, replayNonce, canvasSize]);

  const handleCanvasPointerDown = () => {
    if (mode === 'trace' && !isCompletedRef.current) {
      schedulePauseHint(mode);
    }
  };

  return (
    <div className="flex flex-col items-center w-full">
      {/* Live Stroke Progress Pill & Mode Status */}
      <div className="flex items-center justify-between w-full max-w-[340px] mb-2.5 px-1">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border ${
            mode === 'watch'
              ? 'bg-sky-100 text-sky-800 border-sky-300'
              : mode === 'trace'
              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
              : 'bg-violet-100 text-violet-800 border-violet-300'
          }`}
        >
          {mode === 'watch' ? '👀 Watching' : mode === 'trace' ? '✍️ Tracing' : '🧠 Memory'}
        </span>

        <span className="inline-flex items-center gap-1 rounded-full bg-white border border-stone-200 px-3 py-1 text-xs font-bold text-stone-700 shadow-2xs">
          {strokeProgress.total > 0
            ? `Stroke ${Math.min(strokeProgress.current, strokeProgress.total)} of ${strokeProgress.total}`
            : 'Loading strokes...'}
        </span>
      </div>

      {/* Responsive Square Mi Zi Ge Canvas */}
      <div
        ref={containerRef}
        onPointerDown={handleCanvasPointerDown}
        className="stroke-canvas-touch relative w-full max-w-[340px] aspect-square rounded-3xl bg-white border-4 border-emerald-300 shadow-lg overflow-hidden"
      >
        {/* Traditional Mi Zi Ge (米字格) SVG Grid */}
        <svg
          viewBox="0 0 100 100"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <rect
            x="3"
            y="3"
            width="94"
            height="94"
            rx="4"
            fill="none"
            stroke="#fca5a5"
            strokeWidth="0.8"
            strokeOpacity="0.65"
          />
          <line
            x1="50"
            y1="3"
            x2="50"
            y2="97"
            stroke="#f87171"
            strokeWidth="0.6"
            strokeDasharray="2.5 2.5"
            strokeOpacity="0.5"
          />
          <line
            x1="3"
            y1="50"
            x2="97"
            y2="50"
            stroke="#f87171"
            strokeWidth="0.6"
            strokeDasharray="2.5 2.5"
            strokeOpacity="0.5"
          />
          <line
            x1="3"
            y1="3"
            x2="97"
            y2="97"
            stroke="#fca5a5"
            strokeWidth="0.5"
            strokeDasharray="2.5 2.5"
            strokeOpacity="0.45"
          />
          <line
            x1="97"
            y1="3"
            x2="3"
            y2="97"
            stroke="#fca5a5"
            strokeWidth="0.5"
            strokeDasharray="2.5 2.5"
            strokeOpacity="0.45"
          />
        </svg>

        {/* HanziWriter SVG Mount Target */}
        <div
          ref={targetRef}
          className="relative z-10 h-full w-full flex items-center justify-center cursor-crosshair"
        />

        {/* Loading Overlay */}
        {isLoading && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-white/80 backdrop-blur-xs">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-500" aria-hidden="true" />
            <span className="mt-2 text-sm font-semibold text-stone-600">
              Preparing bamboo brush...
            </span>
          </div>
        )}

        {/* Load Error Overlay */}
        {loadError && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-white/95 p-6 text-center">
            <span className="text-3xl mb-2" aria-hidden="true">
              🐼
            </span>
            <p className="text-sm font-semibold text-stone-700">
              Could not load stroke animation for {character.char}.
            </p>
            <button
              type="button"
              onClick={() => setReplayNonce((n) => n + 1)}
              className="mt-3 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-bold text-white cursor-pointer"
            >
              Try Again
            </button>
          </div>
        )}
      </div>

      {/* Live Feedback / Celebration Banner */}
      <div className="w-full max-w-[340px] mt-3">
        {completionInfo ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 to-emerald-50 p-3 shadow-sm animate-pop-in"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-amber-500 flex-shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-bold text-stone-800">{feedback}</p>
                  <div className="flex items-center gap-0.5 mt-0.5" aria-hidden="true">
                    {[1, 2, 3].map((slot) => (
                      <Star
                        key={slot}
                        className={`h-4 w-4 ${
                          slot <= completionInfo.starsAwarded
                            ? 'fill-amber-400 text-amber-500 animate-star-bounce'
                            : 'fill-stone-200 text-stone-300'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {mode === 'trace' && (
                  <button
                    type="button"
                    onClick={onSwitchToMemory}
                    className="flex items-center gap-1 rounded-xl bg-violet-500 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-violet-600 active:scale-95 transition cursor-pointer"
                  >
                    <Brain className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>3★</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onNextCharacter}
                  className="flex items-center gap-1 rounded-xl bg-emerald-500 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-600 active:scale-95 transition cursor-pointer"
                >
                  <span>Next</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <p
            aria-live="polite"
            className="text-center text-sm font-semibold text-stone-600 min-h-[24px]"
          >
            {feedback}
          </p>
        )}
      </div>
    </div>
  );
});

export default StrokeCanvas;
