import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Header from './components/Header';
import PackSelector from './components/PackSelector';
import CharacterCard from './components/CharacterCard';
import StrokeCanvas from './components/StrokeCanvas';
import ModeControls from './components/ModeControls';
import StickerModal from './components/StickerModal';
import { CHARACTERS, PACKS, getCharactersByPack } from './data/curriculum';
import { playPop, setSoundMuted } from './utils/soundEffects';
import { speakCharacter } from './utils/speech';

const STORAGE_KEY = 'panda-strokes-progress-v1';

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export default function App() {
  const [activePackId, setActivePackId] = useState(PACKS[0].id);
  const [activeChar, setActiveChar] = useState(CHARACTERS[0].char);
  const [mode, setMode] = useState('watch'); // 'watch' | 'trace' | 'memory'
  const [progress, setProgress] = useState(loadProgress);
  const [isMuted, setIsMuted] = useState(false);
  const [isStickerModalOpen, setIsStickerModalOpen] = useState(false);

  const canvasRef = useRef(null);
  const hasMountedRef = useRef(false);

  const currentCharacter = useMemo(
    () => CHARACTERS.find((c) => c.char === activeChar) || CHARACTERS[0],
    [activeChar]
  );

  // Persist progress in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage quota errors
    }
  }, [progress]);

  // Sync mute state with Web Audio helper
  useEffect(() => {
    setSoundMuted(isMuted);
  }, [isMuted]);

  // Speak character automatically when a new character loads (and on initial load if speech allows)
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
    }
    speakCharacter(currentCharacter.char, { muted: isMuted });
  }, [currentCharacter.char, isMuted]);

  const unlockedCount = useMemo(
    () => CHARACTERS.filter((c) => progress[c.char]?.unlocked).length,
    [progress]
  );

  const totalStars = useMemo(
    () => CHARACTERS.reduce((sum, c) => sum + (progress[c.char]?.stars || 0), 0),
    [progress]
  );

  const handleSelectPack = useCallback(
    (packId) => {
      playPop();
      setActivePackId(packId);
      const packChars = getCharactersByPack(packId);
      if (packChars.length > 0) {
        setActiveChar(packChars[0].char);
        setMode('watch');
      }
    },
    []
  );

  const handleSelectCharacter = useCallback((char, packId) => {
    playPop();
    if (packId) {
      setActivePackId(packId);
    }
    setActiveChar(char);
    setMode('watch');
  }, []);

  const handlePrevCharacter = useCallback(() => {
    playPop();
    const index = CHARACTERS.findIndex((c) => c.char === activeChar);
    const prevIndex = (index - 1 + CHARACTERS.length) % CHARACTERS.length;
    const prevItem = CHARACTERS[prevIndex];
    setActivePackId(prevItem.pack);
    setActiveChar(prevItem.char);
    setMode('watch');
  }, [activeChar]);

  const handleNextCharacter = useCallback(() => {
    playPop();
    const index = CHARACTERS.findIndex((c) => c.char === activeChar);
    const nextIndex = (index + 1) % CHARACTERS.length;
    const nextItem = CHARACTERS[nextIndex];
    setActivePackId(nextItem.pack);
    setActiveChar(nextItem.char);
    setMode('watch');
  }, [activeChar]);

  const handleWatchComplete = useCallback(() => {
    setMode('trace');
  }, []);

  const handleQuizComplete = useCallback(({ char, starsAwarded }) => {
    setProgress((prev) => {
      const existing = prev[char] || { unlocked: false, stars: 0 };
      return {
        ...prev,
        [char]: {
          unlocked: true,
          stars: Math.max(existing.stars || 0, starsAwarded),
        },
      };
    });
  }, []);

  const handleSpeak = useCallback(() => {
    speakCharacter(currentCharacter.char, { muted: isMuted });
  }, [currentCharacter.char, isMuted]);

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-amber-50 via-emerald-50/40 to-sky-50/50">
      <Header
        unlockedCount={unlockedCount}
        totalCharacters={CHARACTERS.length}
        totalStars={totalStars}
        maxStars={CHARACTERS.length * 3}
        isMuted={isMuted}
        onToggleMute={() => setIsMuted((m) => !m)}
        onOpenStickers={() => {
          playPop();
          setIsStickerModalOpen(true);
        }}
      />

      <PackSelector
        activePackId={activePackId}
        activeChar={currentCharacter.char}
        progress={progress}
        onSelectPack={handleSelectPack}
        onSelectCharacter={(char) => handleSelectCharacter(char)}
      />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 py-4 pb-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Left Column: Character Info + Mode Controls */}
          <div className="md:col-span-5 space-y-4 order-2 md:order-1">
            <CharacterCard
              character={currentCharacter}
              starsEarned={progress[currentCharacter.char]?.stars || 0}
              onSpeak={handleSpeak}
              onPrev={handlePrevCharacter}
              onNext={handleNextCharacter}
            />

            <ModeControls
              mode={mode}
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
              onSwitchToMemory={() => setMode('memory')}
              onNextCharacter={handleNextCharacter}
            />
          </div>
        </div>
      </main>

      <StickerModal
        isOpen={isStickerModalOpen}
        onClose={() => setIsStickerModalOpen(false)}
        progress={progress}
        onSelectCharacter={handleSelectCharacter}
      />
    </div>
  );
}
