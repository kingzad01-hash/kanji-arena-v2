export type OstTheme = 'NONE' | 'LOBBY' | 'PRACTICE' | 'BATTLE' | 'PROMOTION' | 'VICTORY';

export interface OstTrackMeta {
  theme: OstTheme;
  title: string;
  subtitle: string;
}

export const OST_TRACK_META: Record<OstTheme, OstTrackMeta> = {
  NONE: { theme: 'NONE', title: 'Hening', subtitle: 'Tanpa Musik' },
  LOBBY: { theme: 'LOBBY', title: 'Dojo Horizon', subtitle: 'Theme Utama' },
  PRACTICE: { theme: 'PRACTICE', title: 'Zen Focus', subtitle: 'Latihan Santai' },
  BATTLE: { theme: 'BATTLE', title: 'Speed Duel Blitz', subtitle: 'Battle Theme' },
  PROMOTION: { theme: 'PROMOTION', title: 'Grandmaster Trial', subtitle: 'Boss Theme' },
  VICTORY: { theme: 'VICTORY', title: 'Arena Champion', subtitle: 'Victory Theme' },
};

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface ThemePattern {
  bpm: number;
  steps: number; // 16th-note grid length (32 = 2 bars of 4/4)
  lead: (number | null)[];
  bass: (number | null)[];
  chords: Record<number, number[]>;
  kickSteps: number[];
  snareSteps: number[];
  hatSteps: number[];
  leadWave: OscillatorType;
  leadCutHz: number;
  leadDurSteps: number;
  padVol: number;
}

// MIDI Reference: 60=C4, 62=D4, 64=E4, 65=F4, 67=G4, 69=A4, 71=B4, 72=C5
const THEME_PATTERNS: Record<Exclude<OstTheme, 'NONE'>, ThemePattern> = {
  // Warm Japanese Yo-scale modern arcade groove (Am -> F -> G -> Em)
  LOBBY: {
    bpm: 116,
    steps: 32,
    lead: [
      69, null, 72, null, 76, null, 74, 72,
      69, null, 67, null, 69, null, null, null,
      65, null, 69, null, 72, null, 74, null,
      76, null, 74, 72, 71, null, 67, null,
    ],
    bass: [
      45, null, null, 45, null, null, 45, null,
      41, null, null, 41, null, null, 41, null,
      43, null, null, 43, null, null, 43, null,
      40, null, null, 40, null, null, 43, null,
    ],
    chords: {
      0: [57, 60, 64, 67],
      8: [53, 57, 60, 64],
      16: [55, 59, 62, 67],
      24: [52, 55, 59, 64],
    },
    kickSteps: [0, 6, 8, 14, 16, 22, 24],
    snareSteps: [4, 12, 20, 28],
    hatSteps: [2, 6, 10, 14, 18, 22, 26, 30],
    leadWave: 'triangle',
    leadCutHz: 2800,
    leadDurSteps: 1.8,
    padVol: 0.045,
  },

  // Calm focus marimba/koto theme (D minor pentatonic)
  PRACTICE: {
    bpm: 90,
    steps: 32,
    lead: [
      62, null, null, 65, null, null, 69, null,
      67, null, 65, null, 62, null, null, null,
      58, null, 62, null, 65, null, 69, null,
      67, null, null, 65, 64, null, null, null,
    ],
    bass: [
      38, null, null, null, null, null, null, null,
      46, null, null, null, null, null, null, null,
      48, null, null, null, null, null, null, null,
      45, null, null, null, null, null, null, null,
    ],
    chords: {
      0: [50, 53, 57, 60],
      8: [46, 50, 53, 57],
      16: [48, 52, 55, 60],
      24: [45, 48, 52, 57],
    },
    kickSteps: [0, 16],
    snareSteps: [],
    hatSteps: [4, 12, 20, 28],
    leadWave: 'sine',
    leadCutHz: 2200,
    leadDurSteps: 2.2,
    padVol: 0.05,
  },

  // High-energy anime arcade battle theme (D minor / Hirajoshi)
  BATTLE: {
    bpm: 142,
    steps: 32,
    lead: [
      74, null, 74, 77, 79, null, 81, null,
      79, 77, 74, null, 72, null, 74, null,
      70, null, 74, null, 77, null, 79, 77,
      76, null, 74, 72, 74, null, 81, null,
    ],
    bass: [
      38, 38, 50, 38, 38, 38, 50, 38,
      34, 34, 46, 34, 34, 34, 46, 34,
      36, 36, 48, 36, 36, 36, 48, 36,
      33, 33, 45, 33, 36, 36, 48, 36,
    ],
    chords: {
      0: [50, 57, 62],
      8: [46, 53, 58],
      16: [48, 55, 60],
      24: [45, 52, 57],
    },
    kickSteps: [0, 3, 8, 11, 16, 19, 24, 27, 30],
    snareSteps: [4, 12, 20, 28, 31],
    hatSteps: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30],
    leadWave: 'sawtooth',
    leadCutHz: 2100,
    leadDurSteps: 1.35,
    padVol: 0.038,
  },

  // Promotion Boss Battle Theme (E minor urgent)
  PROMOTION: {
    bpm: 152,
    steps: 32,
    lead: [
      76, 76, null, 79, 83, null, 81, 79,
      78, null, 76, 74, 76, null, 83, null,
      72, 72, null, 76, 79, null, 78, 76,
      74, null, 78, null, 81, 83, 86, null,
    ],
    bass: [
      40, 40, 52, 40, 40, 40, 52, 40,
      40, 40, 52, 40, 43, 43, 55, 43,
      36, 36, 48, 36, 36, 36, 48, 36,
      38, 38, 50, 38, 35, 35, 47, 35,
    ],
    chords: {
      0: [52, 59, 64],
      8: [52, 59, 64],
      16: [48, 55, 60],
      24: [50, 57, 62],
    },
    kickSteps: [0, 2, 6, 8, 10, 14, 16, 18, 22, 24, 26, 28, 30],
    snareSteps: [4, 12, 20, 28, 30, 31],
    hatSteps: [0, 1, 2, 4, 6, 8, 9, 10, 12, 14, 16, 17, 18, 20, 22, 24, 26, 28, 30],
    leadWave: 'sawtooth',
    leadCutHz: 2500,
    leadDurSteps: 1.25,
    padVol: 0.042,
  },

  // Bright Champion Victory Loop (C major pentatonic)
  VICTORY: {
    bpm: 124,
    steps: 16,
    lead: [
      72, null, 76, null, 79, null, 84, null,
      81, null, 79, null, 76, null, 79, null,
    ],
    bass: [
      48, null, 48, null, 45, null, 45, null,
      41, null, 41, null, 43, null, 43, null,
    ],
    chords: {
      0: [60, 64, 67, 72],
      4: [57, 60, 64, 69],
      8: [53, 57, 60, 65],
      12: [55, 59, 62, 67],
    },
    kickSteps: [0, 4, 8, 12],
    snareSteps: [4, 12],
    hatSteps: [2, 6, 10, 14],
    leadWave: 'triangle',
    leadCutHz: 3200,
    leadDurSteps: 1.6,
    padVol: 0.05,
  },
};

class AudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private bgmBus: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted: boolean = false;
  private bgmMuted: boolean = false;
  private bgmVolume: number = 0.55;

  private currentTheme: OstTheme = 'NONE';
  private schedulerId: number | null = null;
  private nextNoteTime: number = 0;
  private currentStep: number = 0;
  private listeners: Set<() => void> = new Set();

  constructor() {
    try {
      this.muted = localStorage.getItem('ka_audio_muted') === 'true';
      this.bgmMuted = localStorage.getItem('ka_bgm_muted') === 'true';
      const savedVol = Number(localStorage.getItem('ka_bgm_volume'));
      if (Number.isFinite(savedVol) && savedVol >= 0 && savedVol <= 1) {
        this.bgmVolume = savedVol;
      }
    } catch {
      this.muted = false;
      this.bgmMuted = false;
    }

    if (typeof window !== 'undefined') {
      const unlockOnGesture = () => {
        if (!this.muted && !this.bgmMuted && this.currentTheme !== 'NONE') {
          this.ensureContext();
          if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().then(() => {
              this.syncSchedulerState();
            }).catch(() => {});
          } else {
            this.syncSchedulerState();
          }
        }
      };

      window.addEventListener('pointerdown', unlockOnGesture, { passive: true });
      window.addEventListener('keydown', unlockOnGesture, { passive: true });
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.visibilityState === 'hidden') {
          this.stopSchedulerOnly();
          this.ctx.suspend().catch(() => {});
        } else if (!this.muted && !this.bgmMuted && this.currentTheme !== 'NONE') {
          this.ctx.resume().then(() => {
            this.syncSchedulerState();
          }).catch(() => {});
        }
      });
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitChange() {
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore listener failure
      }
    });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
      this.compressor.connect(this.ctx.destination);

      this.bgmFilter = this.ctx.createBiquadFilter();
      this.bgmFilter.type = 'lowpass';
      this.bgmFilter.frequency.setValueAtTime(4200, this.ctx.currentTime);

      this.bgmBus = this.ctx.createGain();
      this.bgmBus.gain.setValueAtTime(this.computeTargetBgmGain(), this.ctx.currentTime);
      this.bgmBus.connect(this.bgmFilter);
      this.bgmFilter.connect(this.compressor);

      // Short white noise buffer for snare/hi-hat percussion
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * 0.25);
      const buf = this.ctx.createBuffer(1, length, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getSfxContext(): AudioContext | null {
    if (this.muted) return null;
    return this.ensureContext();
  }

  private computeTargetBgmGain(): number {
    if (this.muted || this.bgmMuted || this.currentTheme === 'NONE') return 0;
    return Math.max(0, Math.min(1, this.bgmVolume)) * 0.36;
  }

  private updateBgmGainSmooth() {
    if (!this.ctx || !this.bgmBus) return;
    const target = this.computeTargetBgmGain();
    this.bgmBus.gain.cancelScheduledValues(this.ctx.currentTime);
    this.bgmBus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    try {
      localStorage.setItem('ka_audio_muted', String(mute));
    } catch {
      // ignore storage failure
    }
    this.updateBgmGainSmooth();
    this.syncSchedulerState();
    this.emitChange();
  }

  public isBgmMuted(): boolean {
    return this.bgmMuted || this.muted;
  }

  public isBgmPreferenceMuted(): boolean {
    return this.bgmMuted;
  }

  public setBgmMuted(mute: boolean): void {
    this.bgmMuted = mute;
    try {
      localStorage.setItem('ka_bgm_muted', String(mute));
    } catch {
      // ignore storage failure
    }
    if (!mute && this.muted) {
      // If user explicitly enables OST, unmute master audio too so they hear it
      this.muted = false;
      try {
        localStorage.setItem('ka_audio_muted', 'false');
      } catch {
        // ignore
      }
    }
    if (!mute) {
      this.ensureContext();
    }
    this.updateBgmGainSmooth();
    this.syncSchedulerState();
    this.emitChange();
  }

  public getBgmVolume(): number {
    return this.bgmVolume;
  }

  public setBgmVolume(vol: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, vol));
    try {
      localStorage.setItem('ka_bgm_volume', String(this.bgmVolume));
    } catch {
      // ignore
    }
    this.updateBgmGainSmooth();
    this.emitChange();
  }

  public getOstTheme(): OstTheme {
    return this.currentTheme;
  }

  public getCurrentTrackMeta(): OstTrackMeta {
    return OST_TRACK_META[this.currentTheme];
  }

  public setOstTheme(theme: OstTheme): void {
    if (this.currentTheme === theme) {
      this.syncSchedulerState();
      return;
    }
    this.currentTheme = theme;
    this.currentStep = 0;
    if (this.ctx) {
      this.nextNoteTime = this.ctx.currentTime + 0.06;
    }
    this.updateBgmGainSmooth();
    this.syncSchedulerState();
    this.emitChange();
  }

  private stopSchedulerOnly() {
    if (this.schedulerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private syncSchedulerState() {
    if (typeof window === 'undefined') return;
    const shouldPlay =
      !this.muted &&
      !this.bgmMuted &&
      this.currentTheme !== 'NONE' &&
      document.visibilityState !== 'hidden';

    if (!shouldPlay) {
      this.stopSchedulerOnly();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (this.schedulerId === null) {
      this.nextNoteTime = Math.max(ctx.currentTime + 0.05, this.nextNoteTime || ctx.currentTime + 0.05);
      this.schedulerId = window.setInterval(() => {
        this.scheduleAhead();
      }, 65);
    }
  }

  private scheduleAhead() {
    if (!this.ctx || !this.bgmBus || this.ctx.state !== 'running') return;
    if (this.currentTheme === 'NONE' || this.muted || this.bgmMuted) return;

    const pattern = THEME_PATTERNS[this.currentTheme];
    const stepDuration = 60 / pattern.bpm / 4; // 16th note duration in seconds
    const lookaheadSec = 0.18;

    while (this.nextNoteTime < this.ctx.currentTime + lookaheadSec) {
      this.scheduleStep(this.currentStep, this.nextNoteTime, stepDuration, pattern);
      this.nextNoteTime += stepDuration;
      this.currentStep = (this.currentStep + 1) % pattern.steps;
    }
  }

  private scheduleStep(step: number, time: number, stepDur: number, p: ThemePattern) {
    if (!this.ctx || !this.bgmBus) return;
    const ctx = this.ctx;
    const bus = this.bgmBus;

    // 1. Lead melody (koto / arcade synth)
    const leadMidi = p.lead[step];
    if (leadMidi !== null && leadMidi !== undefined) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      const dur = Math.max(0.14, stepDur * p.leadDurSteps);

      osc.type = p.leadWave;
      osc.frequency.setValueAtTime(midiToHz(leadMidi), time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(p.leadCutHz, time);
      filter.frequency.exponentialRampToValueAtTime(Math.max(700, p.leadCutHz * 0.45), time + dur);

      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.24, time + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, time + dur);

      osc.connect(filter);
      filter.connect(g);
      g.connect(bus);
      osc.start(time);
      osc.stop(time + dur + 0.03);
    }

    // 2. Bassline
    const bassMidi = p.bass[step];
    if (bassMidi !== null && bassMidi !== undefined) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      const dur = stepDur * 1.45;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToHz(bassMidi), time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(480, time);

      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.32, time + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, time + dur);

      osc.connect(filter);
      filter.connect(g);
      g.connect(bus);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }

    // 3. Warm atmospheric chord pad on bar boundaries
    const chordMidis = p.chords[step];
    if (chordMidis && chordMidis.length > 0) {
      const chordDur = stepDur * 7.8;
      chordMidis.forEach((midi) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(midiToHz(midi), time);

        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(p.padVol, time + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0008, time + chordDur);

        osc.connect(g);
        g.connect(bus);
        osc.start(time);
        osc.stop(time + chordDur + 0.03);
      });
    }

    // 4. Taiko / Kick drum
    if (p.kickSteps.includes(step)) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(132, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.13);

      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.38, time + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.15);

      osc.connect(g);
      g.connect(bus);
      osc.start(time);
      osc.stop(time + 0.17);
    }

    // 5. Snare / Rim
    if (p.snareSteps.includes(step) && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1750, time);
      bp.Q.setValueAtTime(1.1, time);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.14, time + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0008, time + 0.11);

      src.connect(bp);
      bp.connect(g);
      g.connect(bus);
      src.start(time);
      src.stop(time + 0.12);
    }

    // 6. Crisp Closed Hi-Hat
    if (p.hatSteps.includes(step) && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(6800, time);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.055, time + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0005, time + 0.042);

      src.connect(hp);
      hp.connect(g);
      g.connect(bus);
      src.start(time);
      src.stop(time + 0.05);
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume: number = 0.14,
    delay: number = 0,
    slideTo?: number
  ) {
    const ctx = this.getSfxContext();
    if (!ctx) return;
    const dest = this.compressor ?? ctx.destination;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playCorrect(combo: number = 1) {
    const semitoneBoost = Math.min(12, combo - 1);
    const base = 523.25 * Math.pow(2, semitoneBoost / 24);
    this.playTone(base, 0.11, 'triangle', 0.16, 0);
    this.playTone(base * 1.25, 0.14, 'sine', 0.14, 0.05);
  }

  public playSpeedBonus() {
    this.playTone(880, 0.09, 'sine', 0.12, 0.07);
    this.playTone(1174.66, 0.14, 'triangle', 0.13, 0.12);
  }

  public playWrong() {
    this.playTone(190, 0.16, 'sawtooth', 0.12, 0, 120);
    this.playTone(145, 0.2, 'square', 0.08, 0.08, 95);
  }

  public playTickWarning() {
    this.playTone(740, 0.06, 'square', 0.07, 0);
  }

  public playMatchStart() {
    this.playTone(440, 0.1, 'triangle', 0.14, 0);
    this.playTone(554.37, 0.1, 'triangle', 0.14, 0.1);
    this.playTone(659.25, 0.1, 'triangle', 0.14, 0.2);
    this.playTone(880, 0.24, 'sawtooth', 0.12, 0.3);
  }

  public playVictory() {
    this.playTone(523.25, 0.14, 'triangle', 0.15, 0);
    this.playTone(659.25, 0.14, 'triangle', 0.15, 0.1);
    this.playTone(783.99, 0.14, 'triangle', 0.15, 0.2);
    this.playTone(1046.5, 0.35, 'triangle', 0.18, 0.3);
  }

  public playDefeat() {
    this.playTone(392, 0.18, 'triangle', 0.13, 0);
    this.playTone(349.23, 0.18, 'triangle', 0.13, 0.15);
    this.playTone(293.66, 0.32, 'sawtooth', 0.09, 0.3);
  }

  public playPromotionTrigger() {
    this.playTone(330, 0.12, 'sawtooth', 0.1, 0);
    this.playTone(440, 0.12, 'sawtooth', 0.11, 0.1);
    this.playTone(587.33, 0.14, 'sawtooth', 0.12, 0.2);
    this.playTone(880, 0.35, 'triangle', 0.16, 0.32);
  }

  public playPromotionWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((n, idx) => {
      this.playTone(n, idx === notes.length - 1 ? 0.45 : 0.12, 'triangle', 0.16, idx * 0.09);
    });
  }

  public playRenTalk() {
    this.playTone(640, 0.05, 'sine', 0.06, 0, 760);
    this.playTone(780, 0.06, 'sine', 0.05, 0.05, 860);
  }
}

export const audioEngine = new AudioEngine();
