// Web Audio API synthesized sound effects for kid-friendly feedback

let audioCtx = null;
let muted = false;

const PENTATONIC_FREQS = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
  1174.66, // D6
  1318.51, // E6
  1567.98, // G6
  1760.0,  // A6
];

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx) {
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setSoundMuted(value) {
  muted = Boolean(value);
}

export function isSoundMuted() {
  return muted;
}

function playTone({ freq, duration = 0.22, startTimeOffset = 0, type = 'sine', volume = 0.16, endFreq = null }) {
  if (muted) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime + startTimeOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch {
    // Ignore audio errors on restricted devices
  }
}

export function playCorrectStroke(strokeIndex = 0) {
  const index = Math.max(0, strokeIndex) % PENTATONIC_FREQS.length;
  const freq = PENTATONIC_FREQS[index];
  playTone({ freq, duration: 0.24, type: 'sine', volume: 0.18 });
  playTone({ freq: freq * 2, duration: 0.16, startTimeOffset: 0.02, type: 'triangle', volume: 0.05 });
}

export function playErrorNudge() {
  // Gentle, encouraging low woodblock-like nudge (never harsh)
  playTone({
    freq: 240,
    endFreq: 185,
    duration: 0.16,
    type: 'sine',
    volume: 0.11,
  });
}

export function playCompleteFanfare() {
  // Celebratory ascending C-major pentatonic / chord arpeggio
  const notes = [
    { freq: 523.25, offset: 0.0, duration: 0.25 },   // C5
    { freq: 659.25, offset: 0.09, duration: 0.25 },  // E5
    { freq: 783.99, offset: 0.18, duration: 0.28 },  // G5
    { freq: 1046.5, offset: 0.28, duration: 0.55 },  // C6
    { freq: 1318.51, offset: 0.36, duration: 0.5 },  // E6
  ];

  notes.forEach((n) => {
    playTone({
      freq: n.freq,
      duration: n.duration,
      startTimeOffset: n.offset,
      type: 'triangle',
      volume: 0.16,
    });
  });
}

export function playPop() {
  playTone({
    freq: 440,
    endFreq: 560,
    duration: 0.08,
    type: 'sine',
    volume: 0.07,
  });
}
