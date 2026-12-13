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

const BOX_W = 640;
const BOX_H = 112;

interface VirtualPresenter3DProps {
  sentences: string[];
  contextLabel: string;
  scene?: NewsScene | null;
}

const WEATHER_TEXT: Record<string, string> = {
  clear: "Cerah",
  cloudy: "Berawan",
  fog: "Berkabut",
  rain: "Hujan",
};

function drawConditionBox(
  ctx: CanvasRenderingContext2D,
  scene: NewsScene | null,
  t: number,
  speaking: boolean,
  reducedMotion: boolean,
) {
  ctx.clearRect(0, 0, BOX_W, BOX_H);
  const animT = reducedMotion ? 0 : t;

  const accent =
    scene?.kind === "volcano"
      ? scene.color
      : scene?.kind === "earthquake"
        ? "#dc2626"
        : scene?.kind === "route"
          ? "#16a34a"
          : "#0284c7";

  const intensity =
    scene?.kind === "volcano"
      ? scene.level
      : scene?.kind === "earthquake"
        ? scene.magnitude && scene.magnitude >= 6
          ? 4
          : 3
        : 1;

  // Box background gradient tinted by current condition
  const bg = ctx.createLinearGradient(0, 0, BOX_W, 0);
  bg.addColorStop(0, "#0b1220");
  bg.addColorStop(0.65, "#111a2e");
  bg.addColorStop(1, `${accent}28`);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, BOX_W, BOX_H);

  // Subtle animated condition particles inside the box
  if (scene?.kind === "volcano") {
    const count = intensity >= 4 ? 26 : intensity === 3 ? 18 : intensity === 2 ? 10 : 5;
    const windDrift = scene.windToward ? Math.sin((scene.windToward.bearing * Math.PI) / 180) * 30 : 12;
    for (let i = 0; i < count; i++) {
      const seed = (i * 97.31) % 1;
      const speed = 0.22 + (i % 5) * 0.05 + intensity * 0.04;
      const life = (animT * speed + seed) % 1;
      const px = ((360 + i * 29 + life * windDrift * 1.5) % (BOX_W - 320)) + 310;
      const py = BOX_H - 8 - life * (BOX_H - 16);
      const r = intensity >= 3 ? 1.8 + (i % 3) * 1.1 : 1.4 + (i % 2);
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      const alpha = (1 - life) * (intensity >= 3 ? 0.7 : 0.4);
      ctx.fillStyle =
        intensity >= 3 && i % 3 === 0
          ? `rgba(251, 146, 60, ${alpha})`
          : `rgba(226, 232, 240, ${alpha * 0.75})`;
      ctx.fill();
    }

    if (scene.weather === "rain") {
      ctx.strokeStyle = "rgba(186, 230, 253, 0.35)";
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 16; i++) {
        const rx = 310 + ((i * 37 + animT * 140) % (BOX_W - 310));
        const ry = (i * 43 + animT * 220) % BOX_H;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 6, ry + 14);
        ctx.stroke();
      }
    }
  } else if (scene?.kind === "earthquake") {
    for (let i = 0; i < 3; i++) {
      const p = (animT * 0.5 + i / 3) % 1;
      ctx.beginPath();
      ctx.arc(BOX_W - 56, BOX_H / 2, 8 + p * 36, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(239, 68, 68, ${(1 - p) * 0.65})`;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  }

  // Status badge pill on the left
  const badgeText =
    scene?.kind === "volcano"
      ? `LV ${scene.level}`
      : scene?.kind === "earthquake"
        ? `M${scene.magnitude?.toFixed(1) ?? "?"}`
        : scene?.kind === "route"
          ? "RUTE"
          : "INFO";

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(14, 16, 68, BOX_H - 32, 10);
  ctx.fill();

  ctx.fillStyle = scene?.kind === "volcano" && scene.level === 2 ? "#141920" : "#ffffff";
  ctx.font = "800 17px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(badgeText, 48, BOX_H / 2);

  // Condition text (title + real-time telemetry)
  ctx.textAlign = "left";
  ctx.fillStyle = "#f8fafc";
  ctx.font = "800 16px system-ui, sans-serif";
  const title = scene?.title ?? "Kondisi Siaran SuaraBumi";
  ctx.fillText(title.slice(0, 28), 96, 36);

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "600 12px system-ui, sans-serif";
  let detail = "MAGMA Indonesia, PVMBG";
  if (scene?.kind === "volcano") {
    const weatherPart = scene.weather ? ` · ${WEATHER_TEXT[scene.weather] ?? scene.weather}` : "";
    const seismicPart = scene.seismic ? ` · ${scene.seismic.total} gempa` : "";
    detail = `${scene.levelLabel} · ${scene.place}${weatherPart}${seismicPart}`;
  } else if (scene?.kind === "earthquake") {
    detail = `${scene.place}${scene.depthKm ? ` · Kedalaman ${scene.depthKm} km` : ""}`;
  }
  ctx.fillText(detail.slice(0, 44), 96, 60);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 11px system-ui, sans-serif";
  ctx.fillText(
    speaking ? "Status: Membacakan kondisi & prakiraan LSTM" : "Status: Siap diputar",
    96,
    82,
  );

  // Live seismograph waveform on the right side of the box
  const waveX = 430;
  const waveW = 192;
  ctx.beginPath();
  const amp = (speaking ? 12 : 5) * (0.55 + intensity * 0.25);
  for (let x = 0; x <= waveW; x += 3) {
    const freq = 0.11 + intensity * 0.04;
    const env = Math.sin((x / waveW) * Math.PI);
    const yOff =
      Math.sin(x * freq - animT * (4 + intensity * 1.8)) *
      Math.cos(x * 0.06 + animT * 2.2) *
      amp *
      env;
    const px = waveX + x;
    const py = BOX_H / 2 + yOff;
    if (x === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.2;
  ctx.stroke();
}

export default function VirtualPresenter3D({
  sentences,
  contextLabel,
  scene = null,
}: VirtualPresenter3DProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const conditionCanvasRef = useRef<HTMLCanvasElement>(null);
  const ttsRef = useRef<IndonesianBroadcastTts | null>(null);
  const voiceStudioRef = useRef<boolean | null>(null);
  const narrationUrlRef = useRef<string | null>(null);
  const narrationAbortRef = useRef<AbortController | null>(null);
  const sceneRef = useRef<NewsScene | null>(scene);
  const sentencesRef = useRef<string[]>(sentences);
  const isSpeakingRef = useRef<boolean>(false);
  sceneRef.current = scene;
  sentencesRef.current = sentences;

  const [collapsed, setCollapsed] = useState(false);
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [ttsMode, setTtsMode] = useState<
    "html5-media" | "browser-tts" | "caption-timer"
  >("browser-tts");

  const presenter = useSuaraBumiStore((s) => s.presenter);
  const setPresenterState = useSuaraBumiStore((s) => s.setPresenterState);
  const reducedMotion = useSuaraBumiStore((s) => s.accessibility.reducedMotion);
  const autoReadAlerts = useSuaraBumiStore(
    (s) => s.accessibility.autoReadAlerts
  );

  isSpeakingRef.current = presenter.isSpeaking;

  // Separate real-time condition animation box loop (does not overlap video)
  useEffect(() => {
    if (collapsed) return;
    const canvas = conditionCanvasRef.current;
    const ctx = canvas?.getContext("2d") ?? null;
    if (!ctx) return;

    let raf = 0;
    let lastMs = 0;
    const startMs = performance.now();

    const tick = (nowMs: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) return;
      const gap = reducedMotion ? 160 : isSpeakingRef.current ? 33 : 60;
      if (nowMs - lastMs < gap) return;
      lastMs = nowMs;
      drawConditionBox(
        ctx,
        sceneRef.current,
        (nowMs - startMs) / 1000,
        isSpeakingRef.current,
        reducedMotion,
      );
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [collapsed, reducedMotion, scene]);

  // Sinkronkan pemutaran video presenter (tanpa suara video) dengan status audio TTS.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    if (collapsed || !presenter.isSpeaking) {
      video.pause();
      return;
    }
    void video.play().catch(() => {});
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
    const activeSentences = sentencesRef.current;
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

    voiceStudioRef.current = await getTtsStatus().then((st) => st.available).catch(() => false);
    if (ttsRef.current !== tts) return;
    if (voiceStudioRef.current) {
      const abort = new AbortController();
      narrationAbortRef.current?.abort();
      narrationAbortRef.current = abort;
      const text = activeSentences.join(" ");
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const url = await fetchNarrationAudio(text, abort.signal);
          if (abort.signal.aborted || ttsRef.current !== tts) {
            URL.revokeObjectURL(url);
            return;
          }
          if (narrationUrlRef.current) URL.revokeObjectURL(narrationUrlRef.current);
          narrationUrlRef.current = url;
          tts.playAudioStream(url, activeSentences, presenter.speechRate, callbacks);
          return;
        } catch {
          if (abort.signal.aborted) return;
          await new Promise((resolve) => setTimeout(resolve, 600));
        }
      }
    }
    tts.playSentences(activeSentences, presenter.speechRate, callbacks);
  };

  const stopBroadcast = () => {
    narrationAbortRef.current?.abort();
    ttsRef.current?.stop();
    setPresenterState({ isSpeaking: false });
  };

  useEffect(() => {
    if (!autoReadAlerts) {
      stopBroadcast();
      return;
    }
    const timer = setTimeout(() => {
      void startBroadcast();
    }, 220);
    return () => clearTimeout(timer);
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
        <div className="space-y-2 p-2.5 pb-0">
          {/* Clean presenter video box (no overlapping animation) */}
          <div className="relative aspect-[8/5] w-full rounded-lg bg-[#0b1220] overflow-hidden">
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

          {/* Dedicated real-time condition animation box */}
          <div className="rounded-lg border border-[#2b3544] bg-[#0b1220] overflow-hidden">
            <canvas
              ref={conditionCanvasRef}
              width={BOX_W}
              height={BOX_H}
              aria-label="Animasi kondisi real-time gunung api atau gempa"
              className="block w-full h-[76px] object-cover"
            />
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
