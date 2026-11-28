import { useEffect, useRef } from 'react';
import { Lock, Sparkles, Star, Trophy, X } from 'lucide-react';
import { CHARACTERS, PACKS } from '../data/curriculum';

let supportsDisplayTransition;

function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (
    typeof window === 'undefined' ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
    !document.body
  ) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit() {
  return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
}

async function closeTopLayer(dialog) {
  if (!dialog.open) return;
  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((resolve) => setTimeout(resolve, 400)),
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  if (dialog.open) {
    dialog.close();
  }
}

export default function StickerModal({ isOpen, onClose, progress, onSelectCharacter }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      dialog.removeAttribute('data-closing');
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      closeTopLayer(dialog);
    }
  }, [isOpen]);

  // Intercept Esc/cancel and handle light-dismiss fallback when closedBy is unsupported
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    const handleCancel = (event) => {
      event.preventDefault();
      onClose();
    };
    dialog.addEventListener('cancel', handleCancel);

    if ('closedBy' in HTMLDialogElement.prototype) {
      return () => {
        dialog.removeEventListener('cancel', handleCancel);
      };
    }

    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const handlePointerDown = (e) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e) => {
      if (pressedOutside && isOutside(e)) {
        onClose();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);

    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, [onClose]);

  const unlockedCount = CHARACTERS.filter((c) => progress[c.char]?.unlocked).length;
  const totalStars = CHARACTERS.reduce((sum, c) => sum + (progress[c.char]?.stars || 0), 0);
  const maxStars = CHARACTERS.length * 3;

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      onClose={() => {
        if (isOpen) onClose();
      }}
      aria-labelledby="sticker-modal-title"
      className="sticker-dialog m-auto w-[min(94vw,680px)] max-h-[88vh] rounded-3xl border-4 border-amber-300 bg-amber-50 p-0 shadow-2xl"
    >
      <div className="flex flex-col max-h-[85vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b-2 border-amber-200 bg-white px-5 py-4">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 border-2 border-amber-300"
              aria-hidden="true"
            >
              <Trophy className="h-6 w-6 text-amber-600" />
            </div>
            <div>
              <h1 id="sticker-modal-title" className="text-xl font-bold text-stone-800">
                Panda Sticker Book
              </h1>
              <p className="text-xs sm:text-sm font-medium text-stone-500">
                {unlockedCount} of {CHARACTERS.length} stickers unlocked · {totalStars}/{maxStars} stars
              </p>
            </div>
          </div>

          <button
            type="button"
            autoFocus
            onClick={onClose}
            aria-label="Close sticker book"
            className="flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100 active:scale-95 transition cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Sticker Collection Grid */}
        <div className="overflow-y-auto p-5 space-y-5">
          {PACKS.map((pack) => {
            const items = CHARACTERS.filter((c) => c.pack === pack.id);
            return (
              <div key={pack.id}>
                <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-stone-600 mb-2.5">
                  <span aria-hidden="true">{pack.emoji}</span>
                  <span>{pack.name}</span>
                </h2>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                  {items.map((item) => {
                    const entry = progress[item.char];
                    const unlocked = Boolean(entry?.unlocked);
                    const stars = entry?.stars || 0;

                    return (
                      <button
                        key={item.char}
                        type="button"
                        onClick={() => {
                          onSelectCharacter(item.char, item.pack);
                          onClose();
                        }}
                        aria-label={`${item.char} (${item.meaning}), ${
                          unlocked ? `${stars} of 3 stars` : 'locked'
                        }`}
                        className={`relative flex flex-col items-center rounded-2xl border-2 p-3 text-center transition cursor-pointer active:scale-95 ${
                          unlocked
                            ? 'bg-white border-emerald-300 shadow-sm hover:border-emerald-400'
                            : 'bg-stone-100/80 border-dashed border-stone-300 text-stone-400 hover:border-stone-400'
                        }`}
                      >
                        {unlocked && (
                          <Sparkles
                            className="absolute top-2 right-2 h-3.5 w-3.5 text-amber-400"
                            aria-hidden="true"
                          />
                        )}
                        <div className="text-3xl mb-1" aria-hidden="true">
                          {unlocked ? (
                            item.emoji
                          ) : (
                            <Lock className="h-6 w-6 text-stone-300 my-1" aria-hidden="true" />
                          )}
                        </div>
                        <div className="font-hanzi text-xl font-bold text-stone-800 leading-none">
                          {item.char}
                        </div>
                        <div className="text-xs font-medium text-stone-500 mt-1">
                          {item.meaning}
                        </div>
                        <div className="flex items-center gap-0.5 mt-1.5" aria-hidden="true">
                          {[1, 2, 3].map((slot) => (
                            <Star
                              key={slot}
                              className={`h-3.5 w-3.5 ${
                                slot <= stars
                                  ? 'fill-amber-400 text-amber-500'
                                  : 'fill-stone-200 text-stone-300'
                              }`}
                            />
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </dialog>
  );
}
