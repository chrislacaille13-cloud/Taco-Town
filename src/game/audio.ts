import { MUTE_STORAGE_KEY } from './catalog';

const MUSIC_STORAGE_KEY = 'taco_town_music_v1';

const DINER_CHORDS: number[][] = [
  [53, 57, 60, 64, 67], // Fmaj9
  [52, 55, 59, 62, 64], // Em7
  [50, 53, 57, 60, 64], // Dm9
  [48, 52, 55, 59, 62], // Cmaj9
];

const DINER_MELODIES: number[][] = [
  [72, 69, 67, 64],
  [71, 67, 64, 62],
  [69, 65, 64, 60],
  [67, 64, 62, 64],
];

const LAB_CHORDS: number[][] = [
  [50, 53, 57, 60, 65], // Dm9
  [46, 50, 53, 57, 62], // Bbmaj7
  [45, 48, 52, 55, 60], // Am7
  [43, 46, 50, 55, 58], // Gm9
];

const LAB_MELODIES: number[][] = [
  [69, 65, 62, 60],
  [65, 62, 58, 57],
  [64, 60, 57, 55],
  [62, 58, 55, 53],
];

const CASINO_CHORDS: number[][] = [
  [58, 62, 65, 69, 72], // Bbmaj9
  [55, 59, 62, 65],     // G7
  [53, 57, 60, 63],     // C7
  [50, 53, 57, 60],     // F7
];

const CASINO_MELODIES: number[][] = [
  [74, 72, 69, 67],
  [72, 69, 67, 65],
  [71, 67, 65, 62],
  [69, 65, 62, 60],
];

function midiToHz(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private stepIdx = 0;
  private currentTheme: 'diner' | 'lab' | 'casino' = 'diner';
  public muted: boolean = false;
  public musicEnabled: boolean = true;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_STORAGE_KEY) === '1';
      this.musicEnabled = localStorage.getItem(MUSIC_STORAGE_KEY) !== '0';
    } catch {
      this.muted = false;
      this.musicEnabled = true;
    }
  }

  public unlock() {
    if (this.muted) return;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.musicEnabled && !this.musicTimer && typeof window !== 'undefined') {
      this.startCozyMusic();
    }
  }

  public setMusicTheme(theme: 'diner' | 'lab' | 'casino') {
    if (this.currentTheme !== theme) {
      this.currentTheme = theme;
      this.stepIdx = 0;
    }
  }

  public setMuted(val: boolean) {
    this.muted = val;
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, val ? '1' : '0');
    } catch {
      // ignore
    }
    if (val) {
      this.stopCozyMusic();
    } else if (this.musicEnabled) {
      this.startCozyMusic();
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.unlock();
      this.playTap();
    }
    return this.muted;
  }

  public setMusicEnabled(val: boolean) {
    this.musicEnabled = val;
    try {
      localStorage.setItem(MUSIC_STORAGE_KEY, val ? '1' : '0');
    } catch {
      // ignore
    }
    if (val && !this.muted) {
      this.unlock();
      this.startCozyMusic();
    } else {
      this.stopCozyMusic();
    }
  }

  public toggleMusic(): boolean {
    this.setMusicEnabled(!this.musicEnabled);
    return this.musicEnabled;
  }

  public startCozyMusic() {
    if (this.musicTimer || typeof window === 'undefined' || !this.musicEnabled || this.muted) return;
    this.musicTimer = setInterval(() => {
      if (this.muted || !this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
      
      const chords = this.currentTheme === 'lab' ? LAB_CHORDS : this.currentTheme === 'casino' ? CASINO_CHORDS : DINER_CHORDS;
      const melodies = this.currentTheme === 'lab' ? LAB_MELODIES : this.currentTheme === 'casino' ? CASINO_MELODIES : DINER_MELODIES;
      const oscType: OscillatorType = this.currentTheme === 'lab' ? 'sawtooth' : this.currentTheme === 'casino' ? 'triangle' : 'sine';

      const chordIdx = Math.floor(this.stepIdx / 4) % chords.length;
      const beat = this.stepIdx % 4;
      const chord = chords[chordIdx];

      if (beat === 0) {
        for (let i = 0; i < Math.min(4, chord.length); i++) {
          this.softPad(midiToHz(chord[i]), 2.4, i === 0 ? 0.016 : 0.01, oscType);
        }
      }

      if (beat === 0 || beat === 2) {
        this.tone(midiToHz(chord[0] - 12), midiToHz(chord[0] - 12), 0.5, oscType, 0.02);
      }

      const mel = melodies[chordIdx][beat];
      if (beat !== 3 || Math.random() < 0.75) {
        this.tone(midiToHz(mel), midiToHz(mel), 0.38, oscType, 0.016, 0.04);
      }

      this.stepIdx += 1;
    }, this.currentTheme === 'casino' ? 580 : 680);
  }

  public stopCozyMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private softPad(freq: number, duration: number, gainLevel: number, type: OscillatorType = 'triangle') {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(750, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainLevel, now + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainLevel = 0.08,
    delay = 0
  ) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainLevel, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playTap() {
    this.tone(420, 520, 0.055, 'triangle', 0.045);
  }

  public playPlace() {
    this.tone(170, 95, 0.11, 'sine', 0.11);
    this.tone(360, 480, 0.08, 'triangle', 0.06, 0.03);
  }

  public playSell() {
    this.tone(880, 920, 0.07, 'sine', 0.065);
    this.tone(1320, 1480, 0.16, 'triangle', 0.065, 0.06);
  }

  public playVipSell() {
    this.tone(587, 620, 0.08, 'triangle', 0.07);
    this.tone(880, 920, 0.08, 'triangle', 0.07, 0.06);
    this.tone(1174, 1568, 0.2, 'sine', 0.085, 0.12);
  }

  public playFizzPop() {
    this.tone(320, 740, 0.085, 'sine', 0.05);
  }

  public playFloorSwitch(toLab: boolean) {
    if (toLab) {
      this.tone(240, 110, 0.16, 'sine', 0.08);
    } else {
      this.tone(160, 320, 0.15, 'triangle', 0.07);
    }
  }

  public playRepair() {
    this.tone(520, 410, 0.06, 'square', 0.03);
    this.tone(660, 780, 0.09, 'triangle', 0.05, 0.055);
  }

  public playResearch() {
    this.tone(440, 554, 0.1, 'triangle', 0.065);
    this.tone(554, 659, 0.1, 'triangle', 0.065, 0.08);
    this.tone(880, 1108, 0.26, 'sine', 0.08, 0.16);
  }

  public playSiren() {
    this.tone(560, 820, 0.22, 'sawtooth', 0.035);
    this.tone(820, 560, 0.24, 'sawtooth', 0.035, 0.22);
  }

  public playVanHorn() {
    this.tone(220, 218, 0.13, 'sawtooth', 0.032);
    this.tone(277, 275, 0.16, 'sawtooth', 0.032, 0.14);
  }

  public playError() {
    this.tone(190, 130, 0.14, 'square', 0.04);
  }

  public playClaim() {
    this.tone(523, 523, 0.09, 'triangle', 0.07);
    this.tone(659, 659, 0.09, 'triangle', 0.07, 0.07);
    this.tone(784, 1046, 0.22, 'sine', 0.09, 0.14);
  }

  public playRaid() {
    this.tone(180, 140, 0.28, 'sawtooth', 0.06);
    this.tone(150, 100, 0.36, 'sawtooth', 0.06, 0.26);
  }
}

export const soundEngine = new SoundEngine();
