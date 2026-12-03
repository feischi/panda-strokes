import { useEffect, useRef, useState } from 'react';
import { Lock, Sparkles, Star, Trophy, X } from 'lucide-react';
import { fetchCurriculumBook } from '../api/client';
import { attachDialogDismissListeners, closeTopLayer } from '../utils/dialog';

export default function StickerModal({
  isOpen,
  onClose,
  books,
  activeBookId,
  scope,
  progress,
  totalCharacters = 2999,
  totalStars = 0,
  totalPractices = 0,
  onSelectCharacterFromBook,
}) {
  const dialogRef = useRef(null);
  const [selectedBookId, setSelectedBookId] = useState(activeBookId || '1a');
  const [bookData, setBookData] = useState(null);
  const [isLoadingBook, setIsLoadingBook] = useState(false);

  useEffect(() => {
    if (isOpen && activeBookId) {
      setSelectedBookId(activeBookId);
    }
  }, [isOpen, activeBookId]);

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

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    return attachDialogDismissListeners(dialog, onClose);
  }, [onClose]);

  useEffect(() => {
    if (!isOpen || !selectedBookId) return undefined;

    let cancelled = false;
    setIsLoadingBook(true);
    fetchCurriculumBook(selectedBookId, { scope })
      .then((data) => {
        if (!cancelled) {
          setBookData(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBookData(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingBook(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedBookId, scope]);

  const unlockedCount = Object.values(progress).filter(
    (entry) => Boolean(entry?.unlocked) || (entry?.stars || 0) > 0
  ).length;
  const maxStars = totalCharacters * 3;

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      onClose={() => {
        if (isOpen) onClose();
      }}
      aria-labelledby="sticker-modal-title"
      className="sticker-dialog m-auto w-[min(94vw,720px)] max-h-[88vh] rounded-3xl border-4 border-amber-300 bg-amber-50 p-0 shadow-2xl"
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
              <h2 id="sticker-modal-title" className="text-xl font-bold text-stone-800">
                生字收集册
              </h2>
              <p className="text-xs sm:text-sm font-medium text-stone-500">
                已解锁 {unlockedCount} / {totalCharacters} 字 · {totalStars} / {maxStars} 星
                {totalPractices > 0 ? ` · 练习 ${totalPractices} 次` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            autoFocus
            onClick={onClose}
            aria-label="关闭生字收集册"
            className="flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100 active:scale-95 transition cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Book Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-amber-200 bg-amber-50/90 px-4 py-2.5">
          {books.map((book) => {
            const isSelected = book.id === selectedBookId;
            return (
              <button
                key={book.id}
                type="button"
                onClick={() => setSelectedBookId(book.id)}
                className={`flex-shrink-0 rounded-xl border px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-500 text-white border-emerald-600 shadow-2xs'
                    : 'bg-white text-stone-700 border-stone-200 hover:border-emerald-300'
                }`}
              >
                {book.short} ({book.unlockedCount}/{book.totalChars})
              </button>
            );
          })}
        </div>

        {/* Sticker Collection Grid */}
        <div className="overflow-y-auto p-5 space-y-5">
          {isLoadingBook ? (
            <p className="text-center text-sm font-semibold text-stone-500 py-8">
              正在加载生字表...
            </p>
          ) : !bookData || !bookData.lessons?.length ? (
            <p className="text-center text-sm font-semibold text-stone-500 py-8">
              暂无生字数据
            </p>
          ) : (
            bookData.lessons.map((lesson) => {
              const items = bookData.characters.filter((c) => c.lessonId === lesson.id);
              if (items.length === 0) return null;

              return (
                <div key={lesson.id}>
                  <h3 className="flex items-center gap-2 text-xs sm:text-sm font-bold text-stone-600 mb-2">
                    <span className="rounded-lg bg-amber-200/70 px-2 py-0.5 text-amber-900">
                      {lesson.kind} {lesson.lessonNo}
                    </span>
                    <span>{lesson.title}</span>
                  </h3>

                  <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2">
                    {items.map((item) => {
                      const entry = progress[item.char];
                      const stars = entry?.stars || 0;
                      const unlocked = Boolean(entry?.unlocked) || stars > 0;
                      const attempts = entry?.attempts || 0;

                      return (
                        <button
                          key={`${lesson.id}-${item.char}`}
                          type="button"
                          onClick={() => {
                            onSelectCharacterFromBook(selectedBookId, lesson.id, item.char);
                            onClose();
                          }}
                          title={
                            unlocked && attempts > 0
                              ? `${item.char} (${item.pinyin}) — 已练习 ${attempts} 次`
                              : `${item.char} (${item.pinyin})`
                          }
                          aria-label={`${item.char} (${item.pinyin}), ${
                            unlocked ? `${stars} / 3 星` : '未解锁'
                          }`}
                          className={`relative flex flex-col items-center rounded-2xl border-2 p-2.5 text-center transition cursor-pointer active:scale-95 ${
                            unlocked
                              ? 'bg-white border-emerald-300 shadow-xs hover:border-emerald-400'
                              : 'bg-stone-100/80 border-dashed border-stone-300 text-stone-400 hover:border-stone-400'
                          }`}
                        >
                          {unlocked ? (
                            <Sparkles
                              className="absolute top-1.5 right-1.5 h-3 w-3 text-amber-400"
                              aria-hidden="true"
                            />
                          ) : (
                            <Lock
                              className="absolute top-1.5 right-1.5 h-3 w-3 text-stone-300"
                              aria-hidden="true"
                            />
                          )}

                          <div className="font-hanzi text-2xl font-bold text-stone-800 leading-none mt-1">
                            {item.char}
                          </div>
                          <div className="text-[11px] font-semibold text-emerald-700 mt-1 leading-none">
                            {item.pinyin}
                          </div>
                          <div className="flex items-center gap-0.5 mt-1.5" aria-hidden="true">
                            {[1, 2, 3].map((slot) => (
                              <Star
                                key={slot}
                                className={`h-3 w-3 ${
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
            })
          )}
        </div>
      </div>
    </dialog>
  );
}
