export interface TtsPlaybackCallbacks {
  onSentenceChange: (index: number) => void;
  onPulseWord: (intensity: number) => void;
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
export class IndonesianBroadcastTts {
  private cancelled = false;
  private fallbackTimer: ReturnType<typeof setInterval> | null = null;
  private pulseTimer: ReturnType<typeof setInterval> | null = null;
  private audioEl: HTMLAudioElement | null = null;

  stop() {
    this.cancelled = true;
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

    audio.ontimeupdate = () => {
      if (this.cancelled || !audio.duration || sentences.length === 0) return;
      const ratio = Math.min(0.999, audio.currentTime / audio.duration);
      const idx = Math.floor(ratio * sentences.length);
      callbacks.onSentenceChange(idx);
      callbacks.onPulseWord(0.4 + Math.abs(Math.sin(audio.currentTime * 11)) * 0.6);
    };

    audio.onended = () => {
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
    const utter = new SpeechSynthesisUtterance(sentences[index]);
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
    const estimatedMs = Math.max(
      2600,
      Math.round((sentences[index].split(/\s+/).length * 420) / rate)
    );

    // Watchdog in case browser speechSynthesis stalls silently
    const watchdog = setTimeout(() => {
      if (!finished && !this.cancelled) {
        finished = true;
        if (this.pulseTimer) clearInterval(this.pulseTimer);
        window.speechSynthesis.cancel();
        this.runTimedFallback(sentences, index, rate, callbacks);
      }
    }, estimatedMs + 3500);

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
        this.speakIndex(sentences, index + 1, rate, voice, callbacks);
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
