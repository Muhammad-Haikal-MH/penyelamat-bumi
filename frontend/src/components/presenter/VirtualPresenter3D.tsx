"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
  Volume2,
} from "lucide-react";
import { IndonesianBroadcastTts } from "@/lib/ttsService";
import { fetchNarrationAudio, getTtsStatus } from "@/services/simulations";
import { type NewsScene } from "@/lib/presenterScene";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";

const PRESENTER_VIDEO_URL =
  process.env.NEXT_PUBLIC_PRESENTER_VIDEO_URL || "/presenter.mp4";

interface VirtualPresenter3DProps {
  sentences: string[];
  contextLabel: string;
  scene?: NewsScene | null;
}

export default function VirtualPresenter3D({
  sentences,
  contextLabel,
}: VirtualPresenter3DProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const ttsRef = useRef<IndonesianBroadcastTts | null>(null);
  const voiceStudioRef = useRef<boolean | null>(null);
  const narrationUrlRef = useRef<string | null>(null);
  const narrationAbortRef = useRef<AbortController | null>(null);

  const [collapsed, setCollapsed] = useState(false);
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [ttsMode, setTtsMode] = useState<
    "html5-media" | "browser-tts" | "caption-timer"
  >("browser-tts");

  const presenter = useSuaraBumiStore((s) => s.presenter);
  const setPresenterState = useSuaraBumiStore((s) => s.setPresenterState);
  const autoReadAlerts = useSuaraBumiStore(
    (s) => s.accessibility.autoReadAlerts
  );

  // Sinkronkan pemutaran video presenter (tanpa suara video) dengan status audio TTS.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    if (collapsed || !presenter.isSpeaking) {
      video.pause();
      return;
    }
    void video.play().catch(() => {
      // Browser autoplay policy fallback: video akan diputar saat user menekan Putar Berita.
    });
  }, [presenter.isSpeaking, collapsed]);

  useEffect(() => {
    const tts = new IndonesianBroadcastTts();
    ttsRef.current = tts;
    return () => {
      narrationAbortRef.current?.abort();
      tts.stop();
      if (narrationUrlRef.current) URL.revokeObjectURL(narrationUrlRef.current);
    };
  }, []);

  const startBroadcast = async () => {
    const tts = ttsRef.current;
    if (!tts) return;
    tts.prepare();
    let lastSentence = -1;
    setPresenterState({ isSpeaking: true, currentSentenceIndex: 0 });
    const callbacks = {
      onSentenceChange: (idx: number) => {
        if (lastSentence === idx) return;
        lastSentence = idx;
        setPresenterState({ currentSentenceIndex: idx });
      },
      onPulseWord: () => {},
      onModeDetected: (mode: "html5-media" | "browser-tts" | "caption-timer") => {
        setTtsMode(mode);
      },
      onComplete: () => {
        setPresenterState({ isSpeaking: false });
      },
    };

    // Re-check every time: a one-off failure (backend reloading) must not disable the natural voice for good.
    voiceStudioRef.current = await getTtsStatus().then((st) => st.available).catch(() => false);
    if (ttsRef.current !== tts) return;
    if (voiceStudioRef.current) {
      const abort = new AbortController();
      narrationAbortRef.current?.abort();
      narrationAbortRef.current = abort;
      const text = sentences.join(" ");
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const url = await fetchNarrationAudio(text, abort.signal);
          if (abort.signal.aborted || ttsRef.current !== tts) {
            URL.revokeObjectURL(url);
            return;
          }
          if (narrationUrlRef.current) URL.revokeObjectURL(narrationUrlRef.current);
          narrationUrlRef.current = url;
          tts.playAudioStream(url, sentences, presenter.speechRate, callbacks);
          return;
        } catch {
          if (abort.signal.aborted) return;
          await new Promise((resolve) => setTimeout(resolve, 600));
        }
      }
    }
    tts.playSentences(sentences, presenter.speechRate, callbacks);
  };

  const stopBroadcast = () => {
    narrationAbortRef.current?.abort();
    ttsRef.current?.stop();
    setPresenterState({ isSpeaking: false });
  };

  useEffect(() => {
    if (autoReadAlerts) {
      startBroadcast();
    } else {
      stopBroadcast();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextLabel, autoReadAlerts]);

  const currentSubtitle =
    sentences[presenter.currentSentenceIndex] ?? sentences[0] ?? "";

  return (
    <section
      aria-label="Siaran Presenter Berita Virtual"
      className="bg-[#141920] text-[#f4f6f8] rounded-xl overflow-hidden"
    >
      {/* Top Studio Strip */}
      <div className="flex items-center justify-between px-3.5 py-2 bg-[#1e2530] border-b border-[#2b3544]">
        <div className="flex items-center gap-2">
          <span
            className={`inline-block w-2 h-2 rounded-full ${
              presenter.isSpeaking ? "bg-red-500 animate-pulse" : "bg-emerald-500"
            }`}
          />
          <span className="text-xs font-extrabold tracking-wide uppercase">
            Presenter Berita
          </span>
          <span className="font-mono-tabular text-[11px] px-1.5 py-0.5 rounded bg-[#141920] text-slate-200">
            {ttsMode === "html5-media" ? "VOICESTUDIO" : ttsMode === "browser-tts" ? "TTS ID" : "SUBTITLE"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={
            collapsed ? "Buka video presenter" : "Ciutkan video presenter"
          }
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-200 hover:text-white cursor-pointer"
        >
          <span>{collapsed ? "Tampilkan" : "Ciutkan"}</span>
          {collapsed ? (
            <ChevronDown className="w-4 h-4" />
          ) : (
            <ChevronUp className="w-4 h-4" />
          )}
        </button>
      </div>

      {!collapsed && (
        <div className="relative aspect-[8/5] w-full bg-[#0b1220] overflow-hidden">
          {!videoError && (
            <video
              ref={videoRef}
              src={PRESENTER_VIDEO_URL}
              muted
              playsInline
              loop
              preload="auto"
              aria-label="Video Presenter Berita SuaraBumi"
              onLoadedData={() => setVideoLoaded(true)}
              onCanPlay={() => {
                setVideoLoaded(true);
                if (presenter.isSpeaking && !collapsed) {
                  void videoRef.current?.play().catch(() => {});
                }
              }}
              onError={() => setVideoError(true)}
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}

          {!videoLoaded && !videoError && (
            <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-200 bg-[#0b1220]/70">
              Menyiapkan video presenter...
            </div>
          )}

          {videoError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center">
              <Volume2 className="w-7 h-7 text-orange-400 mb-1.5" />
              <p className="text-xs text-slate-100 font-semibold">
                Mode Audio & Subtitle Siaran Aktif
              </p>
            </div>
          )}

          <div className="absolute top-2.5 right-3 max-w-[46%] truncate px-2.5 py-0.5 rounded-full bg-[#141920]/90 text-xs font-semibold text-slate-100">
            {contextLabel}
          </div>
        </div>
      )}

      {/* Synchronized Subtitle & Controls */}
      <div className="p-3 space-y-2.5">
        <p
          className="text-xs leading-relaxed text-slate-100 bg-[#0d1117] px-3 py-2 rounded-lg"
          aria-live="polite"
        >
          “{currentSubtitle}”
        </p>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {!presenter.isSpeaking ? (
              <button
                type="button"
                onClick={startBroadcast}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Putar Berita
              </button>
            ) : (
              <button
                type="button"
                onClick={stopBroadcast}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
                Hentikan
              </button>
            )}

            <button
              type="button"
              onClick={startBroadcast}
              aria-label="Ulangi Siaran"
              className="p-1.5 rounded-lg bg-[#1e2530] hover:bg-[#2b3544] text-slate-100 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1 font-mono-tabular text-xs">
            {[0.85, 1, 1.2].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setPresenterState({ speechRate: r })}
                className={`px-2 py-1 rounded cursor-pointer ${
                  presenter.speechRate === r
                    ? "bg-[#f4f6f8] text-[#141920] font-bold"
                    : "bg-[#1e2530] text-slate-200 hover:bg-[#2b3544]"
                }`}
              >
                {r}x
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
