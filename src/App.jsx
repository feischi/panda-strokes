import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Header from './components/Header';
import PackSelector from './components/PackSelector';
import CharacterCard from './components/CharacterCard';
import StrokeCanvas from './components/StrokeCanvas';
import ModeControls from './components/ModeControls';
import StickerModal from './components/StickerModal';
import ProfileModal from './components/ProfileModal';
import { playPop, setSoundMuted } from './utils/soundEffects';
import { speakCharacter, stopSpeaking } from './utils/speech';
import {
  createProfile,
  deleteProfile,
  fetchCurriculumBook,
  fetchCurriculumBooks,
  fetchProfileProgress,
  fetchProfiles,
  importProgress,
  recordAttempt,
  resetProgress,
  updateProfile,
} from './api/client';

const STORAGE_KEY = 'panda-strokes-progress-v1';
const ACTIVE_PROFILE_KEY = 'panda-strokes-active-profile-v1';
const SCOPE_KEY = 'panda-strokes-scope-v1';
const MIGRATED_KEY = 'panda-strokes-migrated-v1';

const DEFAULT_BOOK_ID = '1a';
const DEFAULT_CHAR = '一';
const DEFAULT_PROFILE = {
  id: 'default',
  name: 'Little Panda',
  avatar: '🐼',
  unlockedCount: 0,
  totalStars: 0,
  totalPractices: 0,
};

function loadLocalProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function saveLocalProgress(progress) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

function loadSavedProfileId() {
  try {
    return localStorage.getItem(ACTIVE_PROFILE_KEY) || 'default';
  } catch {
    return 'default';
  }
}

function loadSavedScope() {
  try {
    return localStorage.getItem(SCOPE_KEY) === 'all' ? 'all' : 'xiezi';
  } catch {
    return 'xiezi';
  }
}

function loadInitialUrlTarget() {
  try {
    const params = new URLSearchParams(window.location.search);
    const bookId = params.get('book');
    const lessonId = params.get('lesson');
    if (bookId) {
      return { bookId, lessonId: lessonId || null };
    }
  } catch {
    // Ignore URL parse errors
  }
  return null;
}

export default function App() {
  const initialUrlTargetRef = useRef(loadInitialUrlTarget());
  const [profiles, setProfiles] = useState([DEFAULT_PROFILE]);
  const [activeProfileId, setActiveProfileId] = useState(loadSavedProfileId);
  const [isOnline, setIsOnline] = useState(true);

  const [scope, setScope] = useState(loadSavedScope); // 'xiezi' | 'all'
  const [books, setBooks] = useState([]);
  const [activeBookId, setActiveBookId] = useState(
    () => initialUrlTargetRef.current?.bookId || DEFAULT_BOOK_ID
  );
  const [bookData, setBookData] = useState({ book: null, units: [], lessons: [], characters: [] });
  const [activeLessonId, setActiveLessonId] = useState(
    () => initialUrlTargetRef.current?.lessonId || null
  );
  const [activeChar, setActiveChar] = useState(DEFAULT_CHAR);

  const [mode, setMode] = useState('watch'); // 'watch' | 'trace' | 'memory'
  const [progress, setProgress] = useState(loadLocalProgress);
  const [curriculumTotals, setCurriculumTotals] = useState({ totalCharacters: 2999, xieziCharacters: 2486 });
  const [totalPractices, setTotalPractices] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isCanvasCompleted, setIsCanvasCompleted] = useState(false);
  const [isStickerModalOpen, setIsStickerModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const canvasRef = useRef(null);
  const isMutedRef = useRef(isMuted);
  const isOnlineRef = useRef(isOnline);
  const isHydratedRef = useRef(false);
  const activeProfileIdRef = useRef(activeProfileId);
  const activeCharRef = useRef(activeChar);
  const pendingTargetRef = useRef(
    initialUrlTargetRef.current
      ? {
          bookId: initialUrlTargetRef.current.bookId,
          lessonId: initialUrlTargetRef.current.lessonId,
          position: initialUrlTargetRef.current.lessonId ? 'lesson' : 'first',
        }
      : null
  );

  useEffect(() => {
    isOnlineRef.current = isOnline;
  }, [isOnline]);

  useEffect(() => {
    activeProfileIdRef.current = activeProfileId;
  }, [activeProfileId]);

  useEffect(() => {
    activeCharRef.current = activeChar;
  }, [activeChar]);

  const persistProfilePatch = useCallback((patch) => {
    if (!isHydratedRef.current || !isOnlineRef.current) return;
    updateProfile(activeProfileIdRef.current, patch).catch(() => {
      // Non-blocking preference sync
    });
  }, []);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) || profiles[0] || DEFAULT_PROFILE,
    [profiles, activeProfileId]
  );

  const refreshBooks = useCallback(async (profileId, targetScope) => {
    try {
      const data = await fetchCurriculumBooks({ profileId, scope: targetScope });
      setBooks(data.books || []);
    } catch {
      // Non-blocking
    }
  }, []);

  const applyProfileSnapshot = useCallback((snapshot) => {
    if (!snapshot) return;
    setProgress(snapshot.progress || {});
    setTotalPractices(snapshot.stats?.totalPractices || 0);
    if (snapshot.stats) {
      setCurriculumTotals({
        totalCharacters: snapshot.stats.totalCharacters || 2999,
        xieziCharacters: snapshot.stats.xieziCharacters || 2486,
      });
    }
    if (snapshot.profile) {
      setIsMuted(Boolean(snapshot.profile.isMuted));
      if (!initialUrlTargetRef.current) {
        setActiveBookId(snapshot.profile.activePackId || DEFAULT_BOOK_ID);
        setActiveChar(snapshot.profile.activeChar || DEFAULT_CHAR);
      } else {
        initialUrlTargetRef.current = null;
      }
    }
    if (snapshot.stats) {
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === snapshot.profile?.id
            ? {
                ...p,
                unlockedCount: snapshot.stats.unlockedCount,
                totalStars: snapshot.stats.totalStars,
                totalPractices: snapshot.stats.totalPractices,
              }
            : p
        )
      );
    }
  }, []);

  // Bootstrap profiles, progress, and curriculum books from SQLite backend
  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      try {
        const list = await fetchProfiles();
        if (cancelled) return;

        const savedId = loadSavedProfileId();
        const chosen = list.find((p) => p.id === savedId) || list[0];
        setProfiles(list);
        setActiveProfileId(chosen.id);
        setIsOnline(true);

        try {
          localStorage.setItem(ACTIVE_PROFILE_KEY, chosen.id);
        } catch {
          // Ignore storage errors
        }

        const localProgress = loadLocalProgress();
        let alreadyMigrated = false;
        try {
          alreadyMigrated = localStorage.getItem(MIGRATED_KEY) === '1';
        } catch {
          alreadyMigrated = false;
        }

        let snapshot;
        if (
          chosen.id === 'default' &&
          !alreadyMigrated &&
          Object.keys(localProgress).length > 0
        ) {
          snapshot = await importProgress(chosen.id, localProgress);
          try {
            localStorage.setItem(MIGRATED_KEY, '1');
          } catch {
            // Ignore storage errors
          }
        } else {
          snapshot = await fetchProfileProgress(chosen.id);
        }

        if (cancelled) return;
        applyProfileSnapshot(snapshot);
        isHydratedRef.current = true;

        const booksData = await fetchCurriculumBooks({
          profileId: chosen.id,
          scope: loadSavedScope(),
        });
        if (!cancelled) {
          setBooks(booksData.books || []);
        }
      } catch {
        if (cancelled) return;
        setIsOnline(false);
        isHydratedRef.current = true;
      }
    }

    bootstrap();

    return () => {
      cancelled = true;
    };
  }, [applyProfileSnapshot]);

  // Reload book list stats when profile or scope changes
  useEffect(() => {
    if (!isHydratedRef.current || !isOnline) return;
    refreshBooks(activeProfileId, scope);
  }, [activeProfileId, scope, isOnline, refreshBooks]);

  // Load units, lessons, and characters whenever activeBookId or scope changes
  useEffect(() => {
    let cancelled = false;

    async function loadBook() {
      try {
        const data = await fetchCurriculumBook(activeBookId, { scope });
        if (cancelled) return;
        setBookData(data);

        const chars = data.characters || [];
        const lessons = data.lessons || [];
        const target = pendingTargetRef.current;

        if (target && target.bookId === activeBookId) {
          pendingTargetRef.current = null;
          if (target.position === 'last' && lessons.length > 0) {
            const lastLesson = lessons[lessons.length - 1];
            const lastLessonChars = chars.filter((c) => c.lessonId === lastLesson.id);
            const lastChar = lastLessonChars[lastLessonChars.length - 1] || chars[chars.length - 1];
            setActiveLessonId(lastLesson.id);
            if (lastChar) {
              setActiveChar(lastChar.char);
              persistProfilePatch({ activePackId: activeBookId, activeChar: lastChar.char });
            }
            return;
          }

          if (target.position === 'lesson' && target.lessonId && lessons.length > 0) {
            const targetLesson = lessons.find((l) => l.id === target.lessonId) || lessons[0];
            const firstChar = chars.find((c) => c.lessonId === targetLesson.id) || chars[0];
            setActiveLessonId(targetLesson.id);
            if (firstChar) {
              setActiveChar(firstChar.char);
              persistProfilePatch({ activePackId: activeBookId, activeChar: firstChar.char });
            }
            return;
          }

          if (target.position === 'first' && lessons.length > 0) {
            const firstLesson = lessons[0];
            const firstChar = chars.find((c) => c.lessonId === firstLesson.id) || chars[0];
            setActiveLessonId(firstLesson.id);
            if (firstChar) {
              setActiveChar(firstChar.char);
              persistProfilePatch({ activePackId: activeBookId, activeChar: firstChar.char });
            }
            return;
          }

          const exactMatch =
            (target.lessonId &&
              chars.find((c) => c.lessonId === target.lessonId && c.char === target.char)) ||
            chars.find((c) => c.char === target.char);

          if (exactMatch) {
            setActiveLessonId(exactMatch.lessonId);
            setActiveChar(exactMatch.char);
            return;
          }
        }

        // Keep activeChar if it belongs to this book
        const existingMatch = chars.find((c) => c.char === activeCharRef.current);
        if (existingMatch) {
          setActiveLessonId(existingMatch.lessonId);
          return;
        }

        // Otherwise jump to the first lesson & first character in this book
        if (lessons.length > 0) {
          const firstLesson = lessons[0];
          const firstChar = chars.find((c) => c.lessonId === firstLesson.id) || chars[0];
          setActiveLessonId(firstLesson.id);
          if (firstChar) {
            setActiveChar(firstChar.char);
          }
        }
      } catch (err) {
        if (cancelled) return;
        // If a saved book (e.g. 'custom') no longer exists, fall back cleanly to Grade 1A
        if (err?.status === 404 && activeBookId !== DEFAULT_BOOK_ID) {
          pendingTargetRef.current = { bookId: DEFAULT_BOOK_ID, position: 'first' };
          setActiveBookId(DEFAULT_BOOK_ID);
        }
      }
    }

    loadBook();

    return () => {
      cancelled = true;
    };
  }, [activeBookId, scope, persistProfilePatch]);

  // Keep activeLessonId aligned with activeChar when bookData is already loaded (e.g. profile switch/hydration)
  useEffect(() => {
    if (!bookData.book || bookData.book.id !== activeBookId) return;
    const chars = bookData.characters || [];
    if (chars.length === 0) return;

    const inCurrentLesson = chars.some(
      (c) => c.lessonId === activeLessonId && c.char === activeChar
    );
    if (inCurrentLesson) return;

    const match = chars.find((c) => c.char === activeChar);
    if (match && match.lessonId !== activeLessonId) {
      setActiveLessonId(match.lessonId);
    }
  }, [bookData, activeBookId, activeLessonId, activeChar]);

  // Keep localStorage cache in sync for offline resilience
  useEffect(() => {
    if (activeProfileId === 'default' || !isOnline) {
      saveLocalProgress(progress);
    }
  }, [progress, activeProfileId, isOnline]);

  // Sync mute state with Web Audio helper and stop active speech when muting
  useEffect(() => {
    isMutedRef.current = isMuted;
    setSoundMuted(isMuted);
    if (isMuted) {
      stopSpeaking();
    }
  }, [isMuted]);

  // Speak character automatically only when the active character changes
  useEffect(() => {
    speakCharacter(activeChar, { muted: isMutedRef.current });
  }, [activeChar]);

  // Ordered flat character list for the current book (following lesson order)
  const orderedBookCharacters = useMemo(() => {
    const lessonOrder = new Map((bookData.lessons || []).map((l, idx) => [l.id, idx]));
    return [...(bookData.characters || [])].sort((a, b) => {
      const la = lessonOrder.get(a.lessonId) ?? 9999;
      const lb = lessonOrder.get(b.lessonId) ?? 9999;
      if (la !== lb) return la - lb;
      return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    });
  }, [bookData]);

  const lessonCharacters = useMemo(
    () => (bookData.characters || []).filter((c) => c.lessonId === activeLessonId),
    [bookData.characters, activeLessonId]
  );

  const activeLesson = useMemo(
    () => (bookData.lessons || []).find((l) => l.id === activeLessonId) || null,
    [bookData.lessons, activeLessonId]
  );

  const currentCharacter = useMemo(() => {
    const match =
      lessonCharacters.find((c) => c.char === activeChar) ||
      (bookData.characters || []).find((c) => c.char === activeChar);

    if (match) return match;
    return {
      char: activeChar,
      pinyin: '',
      readings: [],
      words: [],
      sentence: '',
      strokeCount: 0,
      isXiezi: true,
      isShizi: true,
    };
  }, [lessonCharacters, bookData.characters, activeChar]);

  const unlockedCount = useMemo(
    () =>
      Object.values(progress).filter(
        (entry) => Boolean(entry?.unlocked) || (entry?.stars || 0) > 0
      ).length,
    [progress]
  );

  const totalStars = useMemo(
    () => Object.values(progress).reduce((sum, entry) => sum + (entry?.stars || 0), 0),
    [progress]
  );

  const scopeTotalChars =
    scope === 'xiezi' ? curriculumTotals.xieziCharacters : curriculumTotals.totalCharacters;

  const displayProfiles = useMemo(() => {
    if (isOnline) return profiles;
    return profiles.map((p) =>
      p.id === activeProfileId
        ? { ...p, unlockedCount, totalStars, totalPractices }
        : p
    );
  }, [isOnline, profiles, activeProfileId, unlockedCount, totalStars, totalPractices]);

  const handleChangeScope = useCallback((nextScope) => {
    if (nextScope !== 'xiezi' && nextScope !== 'all') return;
    playPop();
    setScope(nextScope);
    try {
      localStorage.setItem(SCOPE_KEY, nextScope);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      persistProfilePatch({ isMuted: next });
      return next;
    });
  }, [persistProfilePatch]);

  const handleSelectBook = useCallback(
    (bookId) => {
      playPop();
      pendingTargetRef.current = { bookId, position: 'first' };
      setActiveBookId(bookId);
      setMode('watch');
      persistProfilePatch({ activePackId: bookId });
    },
    [persistProfilePatch]
  );

  const handleSelectLesson = useCallback(
    (lessonId) => {
      playPop();
      setActiveLessonId(lessonId);
      const firstInLesson = (bookData.characters || []).find((c) => c.lessonId === lessonId);
      if (firstInLesson) {
        setActiveChar(firstInLesson.char);
        setMode('watch');
        persistProfilePatch({ activePackId: activeBookId, activeChar: firstInLesson.char });
      }
    },
    [bookData.characters, activeBookId, persistProfilePatch]
  );

  const handleSelectCharacter = useCallback(
    (char) => {
      playPop();
      setActiveChar(char);
      setMode('watch');
      persistProfilePatch({ activePackId: activeBookId, activeChar: char });
    },
    [activeBookId, persistProfilePatch]
  );

  const handleSelectCharacterFromBook = useCallback(
    (bookId, lessonId, char) => {
      playPop();
      setMode('watch');
      if (bookId === activeBookId) {
        if (lessonId) setActiveLessonId(lessonId);
        setActiveChar(char);
      } else {
        pendingTargetRef.current = { bookId, lessonId, char };
        setActiveBookId(bookId);
        setActiveChar(char);
      }
      persistProfilePatch({ activePackId: bookId, activeChar: char });
    },
    [activeBookId, persistProfilePatch]
  );

  const handleJumpToCharacter = useCallback(
    (item) => {
      const targetBookId =
        scope === 'xiezi'
          ? item.writeBookId || item.firstBookId || DEFAULT_BOOK_ID
          : item.firstBookId || item.writeBookId || DEFAULT_BOOK_ID;
      const targetLessonId =
        scope === 'xiezi'
          ? item.writeLessonId || item.firstLessonId || null
          : item.firstLessonId || item.writeLessonId || null;

      handleSelectCharacterFromBook(targetBookId, targetLessonId, item.char);
    },
    [scope, handleSelectCharacterFromBook]
  );

  const handlePrevCharacter = useCallback(() => {
    playPop();
    const list = orderedBookCharacters;
    if (list.length === 0) return;

    let idx = list.findIndex((c) => c.lessonId === activeLessonId && c.char === activeChar);
    if (idx === -1) {
      idx = list.findIndex((c) => c.char === activeChar);
    }

    if (idx > 0) {
      const prev = list[idx - 1];
      setActiveLessonId(prev.lessonId);
      setActiveChar(prev.char);
      setMode('watch');
      persistProfilePatch({ activePackId: activeBookId, activeChar: prev.char });
      return;
    }

    // Move to previous book if available
    const bookIdx = books.findIndex((b) => b.id === activeBookId);
    if (bookIdx > 0) {
      const prevBookId = books[bookIdx - 1].id;
      pendingTargetRef.current = { bookId: prevBookId, position: 'last' };
      setActiveBookId(prevBookId);
      setMode('watch');
      persistProfilePatch({ activePackId: prevBookId });
    }
  }, [orderedBookCharacters, activeLessonId, activeChar, activeBookId, books, persistProfilePatch]);

  const handleNextCharacter = useCallback(() => {
    playPop();
    const list = orderedBookCharacters;
    if (list.length === 0) return;

    let idx = list.findIndex((c) => c.lessonId === activeLessonId && c.char === activeChar);
    if (idx === -1) {
      idx = list.findIndex((c) => c.char === activeChar);
    }

    if (idx >= 0 && idx < list.length - 1) {
      const next = list[idx + 1];
      setActiveLessonId(next.lessonId);
      setActiveChar(next.char);
      setMode('watch');
      persistProfilePatch({ activePackId: activeBookId, activeChar: next.char });
      return;
    }

    // Move to next book if available
    const bookIdx = books.findIndex((b) => b.id === activeBookId);
    if (bookIdx >= 0 && bookIdx < books.length - 1) {
      const nextBookId = books[bookIdx + 1].id;
      pendingTargetRef.current = { bookId: nextBookId, position: 'first' };
      setActiveBookId(nextBookId);
      setMode('watch');
      persistProfilePatch({ activePackId: nextBookId });
    }
  }, [orderedBookCharacters, activeLessonId, activeChar, activeBookId, books, persistProfilePatch]);

  const handleWatchComplete = useCallback(() => {
    setMode('trace');
  }, []);

  const handleQuizComplete = useCallback(
    ({ char, mode: attemptMode, starsAwarded, totalMistakes = 0 }) => {
      setProgress((prev) => {
        const existing = prev[char] || { unlocked: false, stars: 0, attempts: 0 };
        return {
          ...prev,
          [char]: {
            ...existing,
            unlocked: true,
            stars: Math.max(existing.stars || 0, starsAwarded),
            attempts: (existing.attempts || 0) + 1,
            lastMode: attemptMode,
          },
        };
      });
      setTotalPractices((n) => n + 1);

      const profileId = activeProfileIdRef.current;
      recordAttempt(profileId, {
        char,
        mode: attemptMode,
        starsAwarded,
        totalMistakes,
      })
        .then((snapshot) => {
          setIsOnline(true);
          if (activeProfileIdRef.current === profileId) {
            setProgress(snapshot.progress || {});
            setTotalPractices(snapshot.stats?.totalPractices || 0);
          }
          if (snapshot.stats) {
            setProfiles((prev) =>
              prev.map((p) =>
                p.id === profileId
                  ? {
                      ...p,
                      unlockedCount: snapshot.stats.unlockedCount,
                      totalStars: snapshot.stats.totalStars,
                      totalPractices: snapshot.stats.totalPractices,
                    }
                  : p
              )
            );
          }
          refreshBooks(profileId, scope);
        })
        .catch(() => {
          setIsOnline(false);
        });
    },
    [refreshBooks, scope]
  );

  const handleSpeak = useCallback(() => {
    speakCharacter(currentCharacter.char, { muted: isMuted });
  }, [currentCharacter.char, isMuted]);

  const handleSpeakText = useCallback(
    (text) => {
      speakCharacter(text, { muted: isMuted });
    },
    [isMuted]
  );

  const handleSelectProfile = useCallback(
    async (profileId) => {
      if (profileId === activeProfileIdRef.current) return;
      playPop();
      setActiveProfileId(profileId);
      setMode('watch');
      try {
        localStorage.setItem(ACTIVE_PROFILE_KEY, profileId);
      } catch {
        // Ignore storage errors
      }

      if (!isOnline) return;
      try {
        const snapshot = await fetchProfileProgress(profileId);
        applyProfileSnapshot(snapshot);
        refreshBooks(profileId, scope);
      } catch {
        setIsOnline(false);
      }
    },
    [isOnline, applyProfileSnapshot, refreshBooks, scope]
  );

  const handleCreateProfile = useCallback(
    async ({ name, avatar }) => {
      const created = await createProfile({ name, avatar });
      const list = await fetchProfiles();
      setProfiles(list);
      setActiveProfileId(created.id);
      setMode('watch');
      try {
        localStorage.setItem(ACTIVE_PROFILE_KEY, created.id);
      } catch {
        // Ignore storage errors
      }
      const snapshot = await fetchProfileProgress(created.id);
      applyProfileSnapshot(snapshot);
      refreshBooks(created.id, scope);
    },
    [applyProfileSnapshot, refreshBooks, scope]
  );

  const handleDeleteProfile = useCallback(
    async (profileId) => {
      const result = await deleteProfile(profileId);
      const nextProfiles = result.profiles || (await fetchProfiles());
      setProfiles(nextProfiles);

      if (profileId === activeProfileIdRef.current && nextProfiles.length > 0) {
        const nextActive = nextProfiles[0];
        setActiveProfileId(nextActive.id);
        setMode('watch');
        try {
          localStorage.setItem(ACTIVE_PROFILE_KEY, nextActive.id);
        } catch {
          // Ignore storage errors
        }
        const snapshot = await fetchProfileProgress(nextActive.id);
        applyProfileSnapshot(snapshot);
        refreshBooks(nextActive.id, scope);
      }
    },
    [applyProfileSnapshot, refreshBooks, scope]
  );

  const handleResetProgress = useCallback(
    async (profileId) => {
      if (!isOnline) {
        setProgress({});
        setTotalPractices(0);
        saveLocalProgress({});
        return;
      }

      const snapshot = await resetProgress(profileId);
      if (profileId === activeProfileIdRef.current) {
        setProgress(snapshot.progress || {});
        setTotalPractices(snapshot.stats?.totalPractices || 0);
        if (profileId === 'default') {
          saveLocalProgress({});
        }
      }
      if (snapshot.stats) {
        setProfiles((prev) =>
          prev.map((p) =>
            p.id === profileId
              ? {
                  ...p,
                  unlockedCount: snapshot.stats.unlockedCount,
                  totalStars: snapshot.stats.totalStars,
                  totalPractices: snapshot.stats.totalPractices,
                }
              : p
          )
        );
      }
      refreshBooks(profileId, scope);
    },
    [isOnline, refreshBooks, scope]
  );

  const handleOpenStickers = useCallback(() => {
    playPop();
    setIsStickerModalOpen(true);
  }, []);

  const handleCloseStickers = useCallback(() => {
    setIsStickerModalOpen(false);
  }, []);

  const handleOpenProfiles = useCallback(() => {
    playPop();
    setIsProfileModalOpen(true);
  }, []);

  const handleCloseProfiles = useCallback(() => {
    setIsProfileModalOpen(false);
  }, []);

  const lessonLabel = activeLesson
    ? activeLesson.kind === '自定义'
      ? `自定义 · ${activeLesson.title}`
      : `${activeLesson.kind}${activeLesson.lessonNo}《${activeLesson.title}》`
    : '';

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-amber-50 via-emerald-50/40 to-sky-50/50">
      <Header
        activeProfile={activeProfile}
        unlockedCount={unlockedCount}
        totalCharacters={scopeTotalChars}
        totalStars={totalStars}
        maxStars={scopeTotalChars * 3}
        isMuted={isMuted}
        isOnline={isOnline}
        onToggleMute={handleToggleMute}
        onOpenStickers={handleOpenStickers}
        onOpenProfiles={handleOpenProfiles}
      />

      <PackSelector
        books={books}
        activeBookId={activeBookId}
        units={bookData.units || []}
        lessons={bookData.lessons || []}
        activeLessonId={activeLessonId}
        lessonCharacters={lessonCharacters}
        activeChar={currentCharacter.char}
        scope={scope}
        curriculumTotals={curriculumTotals}
        progress={progress}
        onChangeScope={handleChangeScope}
        onSelectBook={handleSelectBook}
        onSelectLesson={handleSelectLesson}
        onSelectCharacter={handleSelectCharacter}
        onJumpToCharacter={handleJumpToCharacter}
      />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 py-4 pb-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Left Column: Character Info + Mode Controls */}
          <div className="md:col-span-5 space-y-4 order-2 md:order-1">
            <CharacterCard
              character={currentCharacter}
              bookName={bookData.book?.name || ''}
              lessonLabel={lessonLabel}
              starsEarned={progress[currentCharacter.char]?.stars || 0}
              onSpeak={handleSpeak}
              onSpeakText={handleSpeakText}
              onPrev={handlePrevCharacter}
              onNext={handleNextCharacter}
            />

            <ModeControls
              mode={mode}
              isCompleted={isCanvasCompleted}
              onChangeMode={(nextMode) => {
                playPop();
                setMode(nextMode);
              }}
              onReplay={() => {
                playPop();
                canvasRef.current?.replay();
              }}
              onHint={() => {
                playPop();
                canvasRef.current?.showHint();
              }}
            />
          </div>

          {/* Right Column: Mi Zi Ge Stroke Canvas */}
          <div className="md:col-span-7 flex flex-col items-center justify-center rounded-3xl bg-white/75 border-2 border-emerald-200/80 p-4 sm:p-6 shadow-sm order-1 md:order-2">
            <StrokeCanvas
              ref={canvasRef}
              character={currentCharacter}
              mode={mode}
              onWatchComplete={handleWatchComplete}
              onQuizComplete={handleQuizComplete}
              onCompletionChange={setIsCanvasCompleted}
              onSwitchToMemory={() => setMode('memory')}
              onNextCharacter={handleNextCharacter}
            />
          </div>
        </div>
      </main>

      <StickerModal
        isOpen={isStickerModalOpen}
        onClose={handleCloseStickers}
        books={books}
        activeBookId={activeBookId}
        scope={scope}
        progress={progress}
        totalCharacters={scopeTotalChars}
        totalStars={totalStars}
        totalPractices={totalPractices}
        onSelectCharacterFromBook={handleSelectCharacterFromBook}
      />

      <ProfileModal
        isOpen={isProfileModalOpen}
        onClose={handleCloseProfiles}
        profiles={displayProfiles}
        activeProfileId={activeProfileId}
        isOnline={isOnline}
        onSelectProfile={handleSelectProfile}
        onCreateProfile={handleCreateProfile}
        onDeleteProfile={handleDeleteProfile}
        onResetProgress={handleResetProgress}
      />
    </div>
  );
}
