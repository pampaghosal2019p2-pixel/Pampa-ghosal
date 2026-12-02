// 100% procedural Web Audio API sound synthesizer — zero external MP3 dependencies

class ViceAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;
  private ambientNoiseBuffer: AudioBuffer | null = null;

  // Background Environment Soundscape nodes
  private ambientStarted = false;
  private ambientMasterGain: GainNode | null = null;
  private surfGain: GainNode | null = null;
  private cityGain: GainNode | null = null;
  private padGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ambientMasterGain && this.ctx) {
      this.ambientMasterGain.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.06);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.noiseBuffer) {
      const sampleRate = this.ctx.sampleRate;
      const len = Math.floor(sampleRate * 0.5);
      const buffer = this.ctx.createBuffer(1, len, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;

      // 3-second pink-ish noise buffer for smooth seamless ocean surf & city breeze loops
      const ambLen = Math.floor(sampleRate * 3.0);
      const ambBuf = this.ctx.createBuffer(1, ambLen, sampleRate);
      const ambData = ambBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < ambLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        ambData[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.02) * 1.4));
      }
      this.ambientNoiseBuffer = ambBuf;
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && !this.ambientStarted) {
      this.startAmbient();
    }
  }

  public startAmbient(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.ambientNoiseBuffer || this.ambientStarted) return;
    this.ambientStarted = true;
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.setValueAtTime(this.muted ? 0 : 1, now);
    master.connect(ctx.destination);
    this.ambientMasterGain = master;

    // 1. Coastal Ocean Surf Waves (looped pink noise + 0.14 Hz LFO filter & amplitude swell)
    const surfSrc = ctx.createBufferSource();
    surfSrc.buffer = this.ambientNoiseBuffer;
    surfSrc.loop = true;

    const surfFilter = ctx.createBiquadFilter();
    surfFilter.type = 'lowpass';
    surfFilter.frequency.setValueAtTime(340, now);
    surfFilter.Q.setValueAtTime(0.7, now);

    const surfGain = ctx.createGain();
    surfGain.gain.setValueAtTime(0.055, now);

    const surfLfo = ctx.createOscillator();
    surfLfo.type = 'sine';
    surfLfo.frequency.setValueAtTime(0.14, now);
    const lfoFreqGain = ctx.createGain();
    lfoFreqGain.gain.setValueAtTime(210, now);
    surfLfo.connect(lfoFreqGain).connect(surfFilter.frequency);

    const lfoAmpGain = ctx.createGain();
    lfoAmpGain.gain.setValueAtTime(0.025, now);
    surfLfo.connect(lfoAmpGain).connect(surfGain.gain);

    surfSrc.connect(surfFilter).connect(surfGain).connect(master);
    surfSrc.start(now);
    surfLfo.start(now);
    this.surfGain = surfGain;

    // 2. Urban Boulevard Distant Traffic & Palm Wind Hum
    const citySrc = ctx.createBufferSource();
    citySrc.buffer = this.ambientNoiseBuffer;
    citySrc.loop = true;
    const cityFilter = ctx.createBiquadFilter();
    cityFilter.type = 'bandpass';
    cityFilter.frequency.setValueAtTime(165, now);
    cityFilter.Q.setValueAtTime(0.9, now);
    const cityGain = ctx.createGain();
    cityGain.gain.setValueAtTime(0.04, now);
    citySrc.connect(cityFilter).connect(cityGain).connect(master);
    citySrc.start(now);
    this.cityGain = cityGain;

    // 3. Soft 80s Sunset Coastal Synth Atmosphere (subtle warm fifth chord)
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.setValueAtTime(320, now);
    const padGain = ctx.createGain();
    padGain.gain.setValueAtTime(0.016, now);
    padFilter.connect(padGain).connect(master);

    for (const freq of [110, 164.81]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.connect(padFilter);
      osc.start(now);
    }
    this.padGain = padGain;

    // 4. Procedural Rain Patter (bandpass/high-shelf hiss active only when raining)
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.ambientNoiseBuffer;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.setValueAtTime(1450, now);
    rainFilter.Q.setValueAtTime(0.6, now);
    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0, now);
    rainSrc.connect(rainFilter).connect(rainGain).connect(master);
    rainSrc.start(now);
    this.rainGain = rainGain;

    // 5. Continuous Vehicle Engine Oscillator (silent unless driving)
    const engOsc = ctx.createOscillator();
    engOsc.type = 'sawtooth';
    engOsc.frequency.setValueAtTime(58, now);
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.setValueAtTime(190, now);
    const engGain = ctx.createGain();
    engGain.gain.setValueAtTime(0, now);
    engOsc.connect(engFilter).connect(engGain).connect(master);
    engOsc.start(now);
    this.engineOsc = engOsc;
    this.engineFilter = engFilter;
    this.engineGain = engGain;
  }

  public updateAmbient(params: {
    active: boolean;
    nearOcean01: number;
    inVehicle: boolean;
    vehicleSpeed01: number;
    isBike: boolean;
    isNitro: boolean;
    rainIntensity?: number;
  }): void {
    if (!this.ctx || !this.ambientStarted) return;
    const now = this.ctx.currentTime;
    const activeMul = params.active && !this.muted ? 1 : 0;

    if (this.surfGain) {
      const surfLevel = (0.032 + params.nearOcean01 * 0.055) * activeMul;
      this.surfGain.gain.setTargetAtTime(surfLevel, now, 0.25);
    }
    if (this.cityGain) {
      const cityLevel = (0.052 - params.nearOcean01 * 0.02) * activeMul;
      this.cityGain.gain.setTargetAtTime(cityLevel, now, 0.25);
    }
    if (this.padGain) {
      this.padGain.gain.setTargetAtTime(0.015 * activeMul, now, 0.3);
    }
    if (this.rainGain) {
      const rainAmt = Math.max(0, Math.min(1, params.rainIntensity ?? 0));
      this.rainGain.gain.setTargetAtTime(0.055 * rainAmt * activeMul, now, 0.35);
    }

    if (this.engineOsc && this.engineFilter && this.engineGain) {
      if (params.active && params.inVehicle && !this.muted) {
        const baseFreq = params.isBike ? 82 : 52;
        const spanFreq = params.isBike ? 145 : 108;
        const nitroBoost = params.isNitro ? 28 : 0;
        const targetFreq = baseFreq + params.vehicleSpeed01 * spanFreq + nitroBoost;
        const targetCut = 180 + params.vehicleSpeed01 * 480 + (params.isNitro ? 240 : 0);
        const targetVol = 0.028 + params.vehicleSpeed01 * 0.038;
        this.engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.08);
        this.engineFilter.frequency.setTargetAtTime(targetCut, now, 0.08);
        this.engineGain.gain.setTargetAtTime(targetVol, now, 0.08);
      } else {
        this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }
  }

  public playFootstep(sprinting: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = (sprinting ? 320 : 240) * (0.92 + Math.random() * 0.16);
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(sprinting ? 0.09 : 0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.07);
  }

  public playJump(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.14);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playLand(intensity = 1): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const vol = Math.min(0.24, 0.08 + intensity * 0.08);

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playPunchSwing(comboStep: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const baseFreq = comboStep === 2 ? 420 : 620 + comboStep * 90;
    filter.frequency.setValueAtTime(baseFreq * 1.4, now);
    filter.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, now + 0.12);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(comboStep === 2 ? 0.22 : 0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.14);
  }

  public playPunchHit(heavy: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    // Sub-bass punch thump
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 185 : 155, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + (heavy ? 0.19 : 0.13));
    oscGain.gain.setValueAtTime(heavy ? 0.36 : 0.26, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.2 : 0.14));
    osc.connect(oscGain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);

    // Crisp slap transient
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = heavy ? 700 : 1000;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(heavy ? 0.24 : 0.17, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    noise.connect(hp).connect(nGain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.09);
  }

  public playPickup(kind: 'cash' | 'health' | 'ammo'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs =
      kind === 'cash'
        ? [660, 990]
        : kind === 'ammo'
          ? [440, 587, 880]
          : [523, 659, 784];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'ammo' ? 'triangle' : 'sine';
      const t = now + idx * 0.045;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  public playWeaponSwitch(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.055);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playGunshot(kind: 'pistol' | 'smg'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const isSmg = kind === 'smg';

    // 1. Sharp gunpowder crack
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((isSmg ? 2100 : 1500) * (0.94 + Math.random() * 0.12), now);
    bp.Q.value = 0.85;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(isSmg ? 0.2 : 0.28, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + (isSmg ? 0.08 : 0.12));
    noise.connect(bp).connect(nGain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.13);

    // 2. Sub punch
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isSmg ? 240 : 190, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + (isSmg ? 0.06 : 0.095));
    oGain.gain.setValueAtTime(isSmg ? 0.18 : 0.24, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(oGain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playDryFire(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(360, now + 0.03);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  public playNpcReaction(archetype: string, lethal: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const startFreq = archetype === 'bystander' ? 460 : archetype === 'heavy' ? 190 : 300;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(
      lethal ? startFreq * 0.45 : startFreq * 1.18,
      now + 0.16,
    );
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playPlayerHurt(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.18);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playSirenChirp(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.linearRampToValueAtTime(920, now + 0.14);
    osc.frequency.linearRampToValueAtTime(620, now + 0.28);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.31);
  }

  public playGameOver(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [220, 185, 138].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 600;
      const t = now + i * 0.16;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.88, t + 0.26);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(filter).connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  public playCarEnter(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Door thunk + starter ignition purr
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    osc.frequency.setValueAtTime(62, now);
    osc.frequency.exponentialRampToValueAtTime(118, now + 0.18);
    osc.frequency.exponentialRampToValueAtTime(76, now + 0.35);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(filter).connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public playTireScreech(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = 7;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    src.connect(bp).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.13);
  }
}

export const audioEngine = new ViceAudioEngine();
