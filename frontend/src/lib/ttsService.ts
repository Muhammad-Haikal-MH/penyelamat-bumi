export interface AudioFrame {
  level: number;
  centroidHz: number;
  highRatio: number;
}

export interface TtsPlaybackCallbacks {
  onSentenceChange: (index: number) => void;
  onPulseWord: (intensity: number) => void;
  onAudioFrame?: (frame: AudioFrame) => void;
  onComplete: () => void;
  onModeDetected?: (
    mode: "html5-media" | "browser-tts" | "caption-timer"
  ) => void;
}

/**
 * Layanan TTS modular untuk SuaraBumi.
 * Mendukung HTML5 Media API (siap untuk stream audio VoiceStudio FastAPI),
 * Web Speech API (id-ID), dan fallback caption-timer tersinkronisasi.
 */
function splitSpeechChunks(text: string, maxLen = 160): string[] {
  const clean = text.trim();
  if (clean.length <= maxLen) return [clean];
  const parts: string[] = [];
  let rest = clean;
  while (rest.length > maxLen) {
    let cut = -1;
    for (const sep of [". ", "; ", ", ", " "]) {
      const idx = rest.lastIndexOf(sep, maxLen);
      if (idx > 40) {
        cut = idx + sep.length;
        break;
      }
    }
    if (cut <= 0) cut = maxLen;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts.length ? parts : [clean];
}

export class IndonesianBroadcastTts {
  private cancelled = false;
  private fallbackTimer: ReturnType<typeof setInterval> | null = null;
  private pulseTimer: ReturnType<typeof setInterval> | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private meterTimer: ReturnType<typeof setInterval> | null = null;

  /** Call synchronously from a click so the AudioContext may start in the running state. */
  prepare() {
    if (typeof window === "undefined" || this.audioCtx) return;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      this.audioCtx = new Ctor();
      void this.audioCtx.resume();
    } catch {
      this.audioCtx = null;
    }
  }

  private startMeter(audio: HTMLAudioElement, callbacks: TtsPlaybackCallbacks): boolean {
    const ctx = this.audioCtx;
    if (!ctx || ctx.state !== "running") return false;
    try {
      const source = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.25;
      source.connect(analyser);
      analyser.connect(ctx.destination);
      const wave = new Uint8Array(analyser.fftSize);
      const spectrum = new Uint8Array(analyser.frequencyBinCount);
      const hzPerBin = ctx.sampleRate / analyser.fftSize;
      let envelope = 0;
      this.meterTimer = setInterval(() => {
        if (this.cancelled) return;
        analyser.getByteTimeDomainData(wave);
        let sum = 0;
        for (let i = 0; i < wave.length; i++) {
          const v = (wave[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / wave.length);
        const raw = Math.min(1, Math.max(0, (rms - 0.015) / 0.2));
        envelope = raw > envelope ? envelope + (raw - envelope) * 0.7 : envelope + (raw - envelope) * 0.35;
        analyser.getByteFrequencyData(spectrum);
        let total = 0;
        let weighted = 0;
        let high = 0;
        const lo = Math.floor(120 / hzPerBin);
        const hi = Math.min(spectrum.length - 1, Math.floor(7000 / hzPerBin));
        const split = Math.floor(2800 / hzPerBin);
        for (let i = lo; i <= hi; i++) {
          const energy = (spectrum[i] / 255) ** 2;
          total += energy;
          weighted += energy * i * hzPerBin;
          if (i >= split) high += energy;
        }
        callbacks.onAudioFrame?.({
          level: envelope,
          centroidHz: total > 1e-4 ? weighted / total : 0,
          highRatio: total > 1e-4 ? high / total : 0,
        });
        callbacks.onPulseWord(envelope);
      }, 33);
      return true;
    } catch {
      return false;
    }
  }

  stop() {
    this.cancelled = true;
    if (this.meterTimer) {
      clearInterval(this.meterTimer);
      this.meterTimer = null;
    }
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.src = "";
      this.audioEl = null;
    }
    if (this.fallbackTimer) {
      clearInterval(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.pulseTimer) {
      clearInterval(this.pulseTimer);
      this.pulseTimer = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  playSentences(
    sentences: string[],
    rate: number,
    callbacks: TtsPlaybackCallbacks
  ) {
    this.stop();
    this.cancelled = false;

    if (sentences.length === 0) {
      callbacks.onComplete();
      return;
    }

    const hasSpeechApi =
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      typeof SpeechSynthesisUtterance !== "undefined";

    const voices = hasSpeechApi ? window.speechSynthesis.getVoices() : [];
    const idVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith("id")) ??
      voices.find((v) => v.lang.toLowerCase().includes("ms")) ??
      voices[0];

    // If browser has SpeechSynthesis support, attempt native TTS with safety watchdog
    if (hasSpeechApi && (voices.length > 0 || !navigator.webdriver)) {
      callbacks.onModeDetected?.("browser-tts");
      this.speakIndex(sentences, 0, rate, idVoice, callbacks);
      return;
    }

    // Fallback timed broadcast so lip-sync & subtitle still work cleanly in any environment
    callbacks.onModeDetected?.("caption-timer");
    this.runTimedFallback(sentences, 0, rate, callbacks);
  }

  /**
   * Memutar audio WAV/MP3 hasil VoiceStudio via HTML5 Media API (<audio>)
   * sambil menyinkronkan indeks kalimat, kecepatan putar, dan gerak bibir avatar 3D.
   */
  playAudioStream(
    audioUrl: string,
    sentences: string[],
    rate: number,
    callbacks: TtsPlaybackCallbacks
  ) {
    this.stop();
    this.cancelled = false;
    if (typeof window === "undefined" || typeof Audio === "undefined") {
      this.playSentences(sentences, rate, callbacks);
      return;
    }

    const audio = new Audio(audioUrl);
    audio.playbackRate = rate;
    this.audioEl = audio;
    callbacks.onModeDetected?.("html5-media");
    const metered = this.startMeter(audio, callbacks);

    audio.ontimeupdate = () => {
      if (this.cancelled || !audio.duration || sentences.length === 0) return;
      const ratio = Math.min(0.999, audio.currentTime / audio.duration);
      const total = sentences.reduce((sum, s) => sum + s.length, 0) || 1;
      let spoken = 0;
      let idx = sentences.length - 1;
      for (let i = 0; i < sentences.length; i++) {
        spoken += sentences[i].length / total;
        if (ratio < spoken) {
          idx = i;
          break;
        }
      }
      callbacks.onSentenceChange(idx);
      if (!metered) callbacks.onPulseWord(0.4 + Math.abs(Math.sin(audio.currentTime * 11)) * 0.6);
    };

    audio.onended = () => {
      if (this.meterTimer) {
        clearInterval(this.meterTimer);
        this.meterTimer = null;
      }
      callbacks.onAudioFrame?.({ level: 0, centroidHz: 0, highRatio: 0 });
      callbacks.onPulseWord(0);
      if (!this.cancelled) callbacks.onComplete();
    };

    audio.onerror = () => {
      if (!this.cancelled) {
        this.playSentences(sentences, rate, callbacks);
      }
    };

    void audio.play().catch(() => {
      if (!this.cancelled) {
        this.playSentences(sentences, rate, callbacks);
      }
    });
  }

  private speakIndex(
    sentences: string[],
    index: number,
    rate: number,
    voice: SpeechSynthesisVoice | undefined,
    callbacks: TtsPlaybackCallbacks
  ) {
    if (this.cancelled || index >= sentences.length) {
      if (!this.cancelled) callbacks.onComplete();
      return;
    }

    callbacks.onSentenceChange(index);
    const chunks = splitSpeechChunks(sentences[index]);
    this.speakChunks(chunks, 0, sentences, index, rate, voice, callbacks);
  }

  private speakChunks(
    chunks: string[],
    chunkIdx: number,
    sentences: string[],
    index: number,
    rate: number,
    voice: SpeechSynthesisVoice | undefined,
    callbacks: TtsPlaybackCallbacks
  ) {
    if (this.cancelled) return;
    if (chunkIdx >= chunks.length) {
      this.speakIndex(sentences, index + 1, rate, voice, callbacks);
      return;
    }

    const utter = new SpeechSynthesisUtterance(chunks[chunkIdx]);
    utter.lang = "id-ID";
    utter.rate = rate;
    if (voice) utter.voice = voice;

    // Gentle syllable mouth envelope while speaking
    if (this.pulseTimer) clearInterval(this.pulseTimer);
    this.pulseTimer = setInterval(() => {
      if (!this.cancelled) {
        callbacks.onPulseWord(0.35 + Math.random() * 0.65);
      }
    }, 115);

    let finished = false;
    const words = chunks[chunkIdx].trim().split(/\s+/).filter(Boolean).length;
    const estimatedMs = Math.max(
      6000,
      Math.round((words * 850) / rate)
    );

    // Watchdog in case browser speechSynthesis stalls silently (never cut off while actively speaking).
    const watchdog = setTimeout(() => {
      if (!finished && !this.cancelled && !window.speechSynthesis.speaking) {
        finished = true;
        if (this.pulseTimer) clearInterval(this.pulseTimer);
        window.speechSynthesis.cancel();
        this.runTimedFallback(sentences, index, rate, callbacks);
      }
    }, estimatedMs + 6000);

    utter.onboundary = () => {
      if (!this.cancelled) callbacks.onPulseWord(0.85);
    };

    utter.onend = () => {
      if (finished) return;
      finished = true;
      clearTimeout(watchdog);
      if (this.pulseTimer) clearInterval(this.pulseTimer);
      callbacks.onPulseWord(0);
      if (!this.cancelled) {
        this.speakChunks(chunks, chunkIdx + 1, sentences, index, rate, voice, callbacks);
      }
    };

    utter.onerror = () => {
      if (finished) return;
      finished = true;
      clearTimeout(watchdog);
      if (this.pulseTimer) clearInterval(this.pulseTimer);
      if (!this.cancelled) {
        callbacks.onModeDetected?.("caption-timer");
        this.runTimedFallback(sentences, index, rate, callbacks);
      }
    };

    window.speechSynthesis.speak(utter);
  }

  private runTimedFallback(
    sentences: string[],
    startIdx: number,
    rate: number,
    callbacks: TtsPlaybackCallbacks
  ) {
    let idx = startIdx;
    const playOne = () => {
      if (this.cancelled || idx >= sentences.length) {
        if (this.pulseTimer) clearInterval(this.pulseTimer);
        callbacks.onPulseWord(0);
        if (!this.cancelled) callbacks.onComplete();
        return;
      }
      callbacks.onSentenceChange(idx);
      const durationMs = Math.max(
        2400,
        Math.round((sentences[idx].split(/\s+/).length * 360) / rate)
      );
      if (this.pulseTimer) clearInterval(this.pulseTimer);
      this.pulseTimer = setInterval(() => {
        if (!this.cancelled) callbacks.onPulseWord(0.3 + Math.random() * 0.7);
      }, 110);

      this.fallbackTimer = setTimeout(() => {
        if (this.fallbackTimer) clearTimeout(this.fallbackTimer);
        idx += 1;
        playOne();
      }, durationMs) as unknown as ReturnType<typeof setInterval>;
    };
    playOne();
  }
}
