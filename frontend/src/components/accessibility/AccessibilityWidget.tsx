"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Accessibility,
  Mic,
  MicOff,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { USER_LOCATION_SCENARIOS } from "@/data/mockGeohazard";
import { useMagmaCapFeedQuery, useMagmaVolcanoesQuery } from "@/hooks/useDisasterQueries";
import { isScenarioThreatened, resolveActiveScenario } from "@/lib/geoUtils";
import { getLevelLabel } from "@/lib/magmaHelpers";
import MapLegendWidget from "@/components/shell/MapLegendWidget";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export default function AccessibilityWidget() {
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const [listening, setListening] = useState(false);
  const [readingPage, setReadingPage] = useState(false);

  const a11y = useSuaraBumiStore((s) => s.accessibility);
  const updateAccessibility = useSuaraBumiStore((s) => s.updateAccessibility);
  const selectedLocationId = useSuaraBumiStore((s) => s.selectedLocationId);
  const customGpsScenario = useSuaraBumiStore((s) => s.customGpsScenario);
  const selectNavTab = useSuaraBumiStore((s) => s.selectNavTab);
  const setSelectedLocationId = useSuaraBumiStore(
    (s) => s.setSelectedLocationId
  );
  const closePanel = useSuaraBumiStore((s) => s.closePanel);
  const focusMapOn = useSuaraBumiStore((s) => s.focusMapOn);
  const voiceCommandStatus = useSuaraBumiStore((s) => s.voiceCommandStatus);
  const setVoiceCommandStatus = useSuaraBumiStore(
    (s) => s.setVoiceCommandStatus
  );

  const activeScenario = useMemo(
    () => resolveActiveScenario(selectedLocationId, customGpsScenario),
    [selectedLocationId, customGpsScenario]
  );
  const { data: magmaFeed } = useMagmaCapFeedQuery();
  const { data: officialVolcanoes } = useMagmaVolcanoesQuery(true);
  const officialLocationAwareness = useSuaraBumiStore(
    (s) => s.officialLocationAwareness
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("a11y-font-large", "a11y-font-xlarge");
    if (a11y.fontSize === "large") root.classList.add("a11y-font-large");
    if (a11y.fontSize === "xlarge") root.classList.add("a11y-font-xlarge");

    root.classList.toggle("a11y-high-contrast", a11y.highContrast);
    root.classList.toggle("a11y-dyslexia", a11y.dyslexiaFont);
    root.classList.toggle("a11y-reduced-motion", a11y.reducedMotion);
  }, [
    a11y.fontSize,
    a11y.highContrast,
    a11y.dyslexiaFont,
    a11y.reducedMotion,
  ]);

  const speakText = (text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setVoiceCommandStatus("Pembaca suara tidak didukung di browser ini.");
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "id-ID";
    const voices = window.speechSynthesis.getVoices();
    const idVoice = voices.find((v) => v.lang.toLowerCase().startsWith("id"));
    if (idVoice) utter.voice = idVoice;
    utter.onstart = () => setReadingPage(true);
    utter.onend = () => setReadingPage(false);
    utter.onerror = () => setReadingPage(false);
    window.speechSynthesis.speak(utter);
  };

  const handleReadPageAloud = () => {
    if (readingPage) {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      setReadingPage(false);
      return;
    }
    if (!activeScenario) {
      const topVolcano = Array.isArray(officialVolcanoes?.data)
        ? [...officialVolcanoes.data].sort((a, b) => b.ga_status - a.ga_status)[0]
        : null;
      const latestCap = magmaFeed?.data?.entries?.[0]?.title;
      if (topVolcano || latestCap) {
        const parts = ["Pemantauan SuaraBumi aktif bersumber dari MAGMA Indonesia PVMBG."];
        if (topVolcano) {
          parts.push(
            `Gunung dengan tingkat aktivitas tertinggi saat ini adalah Gunung ${topVolcano.ga_nama_gapi} pada Level ${topVolcano.ga_status} ${getLevelLabel(topVolcano.ga_status)}.`
          );
        }
        if (latestCap) {
          parts.push(`Laporan terbaru: ${latestCap}.`);
        }
        parts.push("Aktifkan tombol GPS atau cari alamat untuk mengecek kerawanan lokasi Anda.");
        speakText(parts.join(" "));
        return;
      }
      speakText(
        "Pemantauan kebencanaan SuaraBumi aktif menggunakan data resmi MAGMA Indonesia PVMBG. Aktifkan tombol GPS atau cari alamat untuk mengecek kerawanan geologi di lokasi Anda."
      );
      return;
    }
    if (officialLocationAwareness?.data) {
      const aw = officialLocationAwareness.data;
      const area = [aw.kab_kota, aw.provinsi].filter(Boolean).join(", ");
      const volText = aw.volcano?.namobj
        ? `Dekat kawasan rawan gunung api ${aw.volcano.namobj}.`
        : "";
      const eqText = aw.earthquake?.kelas ? `Zona gempa: ${aw.earthquake.kelas}.` : "";
      speakText(
        `Hasil pemeriksaan lokasi resmi PVMBG untuk ${activeScenario.name}${
          area ? ` di ${area}` : ""
        }. ${volText} ${eqText}`
      );
      return;
    }
    const stepsText = activeScenario.mitigationSteps
      .map((s, i) => `Langkah ${i + 1}: ${s.title}. ${s.detail}`)
      .join(" ");
    const fullSpeech = `Panduan SuaraBumi untuk ${activeScenario.name}. Status: ${activeScenario.safetyBadge}. ${activeScenario.headline}. ${activeScenario.citizenSummary} ${stepsText}`;
    speakText(fullSpeech);
  };

  const handleToggleVoiceCommand = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceCommandStatus(
        "Perintah suara memerlukan Chrome/Edge dengan izin mikrofon."
      );
      setTimeout(() => setVoiceCommandStatus(null), 4000);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = "id-ID";
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onresult = (ev) => {
      const spoken = ev.results[0]?.[0]?.transcript?.toLowerCase() ?? "";
      setVoiceCommandStatus(`Terdengar: "${spoken}"`);

      if (spoken.includes("terkini") || spoken.includes("info")) {
        selectNavTab("updates");
        speakText("Membuka Info Terkini bencana sedang terjadi dan akan terjadi.");
      } else if (
        spoken.includes("erupsi") ||
        spoken.includes("gunung") ||
        spoken.includes("abu") ||
        spoken.includes("gempa")
      ) {
        selectNavTab("directory");
        speakText("Membuka direktori Erupsi dan Gempa Bumi.");
      } else if (spoken.includes("peta")) {
        selectNavTab("map");
        speakText("Kembali ke tampilan Peta.");
      } else if (spoken.includes("rute") || spoken.includes("evakuasi")) {
        if (isScenarioThreatened(activeScenario)) {
          selectNavTab("route");
          speakText("Membuka rute evakuasi aman.");
        } else {
          speakText(
            "Rute evakuasi hanya aktif bila lokasi Anda terdeteksi berada di zona terdampak."
          );
        }
      } else if (spoken.includes("bandung")) {
        setSelectedLocationId("bandung", true);
        focusMapOn(USER_LOCATION_SCENARIOS[2].coordinates);
        speakText("Menampilkan kondisi wilayah Bandung Raya.");
      } else if (spoken.includes("anyer")) {
        setSelectedLocationId("anyer", true);
        focusMapOn(USER_LOCATION_SCENARIOS[1].coordinates);
        speakText("Menampilkan kondisi wilayah Anyar Banten.");
      } else if (spoken.includes("kalianda")) {
        setSelectedLocationId("kalianda", true);
        focusMapOn(USER_LOCATION_SCENARIOS[0].coordinates);
        speakText("Menampilkan kondisi wilayah Kalianda Lampung Selatan.");
      } else if (spoken.includes("tutup")) {
        closePanel();
        speakText("Panel informasi ditutup.");
      } else {
        speakText(
          "Perintah belum dikenali. Coba ucapkan erupsi, gempa, abu, atau rute evakuasi."
        );
      }
      setTimeout(() => setVoiceCommandStatus(null), 4500);
    };

    rec.onerror = () => {
      setListening(false);
      setVoiceCommandStatus("Mikrofon tidak aktif atau izin ditolak.");
      setTimeout(() => setVoiceCommandStatus(null), 3500);
    };

    rec.onend = () => {
      setListening(false);
    };

    recognitionRef.current = rec;
    setListening(true);
    setVoiceCommandStatus("Mendengarkan perintah suara...");
    rec.start();
  };

  return (
    <div className="fixed bottom-[64px] left-3 z-40 flex flex-col items-start gap-2">
      {/* Expanded Accessibility & Voice Popover */}
      {a11y.isOpen && (
        <div
          role="dialog"
          aria-label="Pengaturan Aksesibilitas & Suara SuaraBumi"
          className="w-[320px] max-w-[calc(100vw-24px)] rounded-2xl bg-[#ffffff] text-[#141920] shadow-[0_18px_40px_rgba(15,23,42,0.34)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <Accessibility className="w-4 h-4 text-[#1d4ed8]" />
              <h2 className="text-sm font-extrabold">
                Aksesibilitas & Panduan Suara
              </h2>
            </div>
            <button
              type="button"
              onClick={() => updateAccessibility({ isOpen: false })}
              aria-label="Tutup widget aksesibilitas"
              className="p-1 rounded-full hover:bg-slate-100 text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Voice Accessibility Section */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700">
              Fitur Suara Inklusif
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleReadPageAloud}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                  readingPage
                    ? "bg-[#dc2626] text-white"
                    : "bg-[#1d4ed8] hover:bg-[#1e40af] text-white"
                }`}
              >
                {readingPage ? (
                  <>
                    <VolumeX className="w-4 h-4" />
                    <span>Stop Baca</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4" />
                    <span>Bacakan Info</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleToggleVoiceCommand}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                  listening
                    ? "bg-[#c2410c] text-white animate-pulse"
                    : "bg-[#141920] hover:bg-slate-800 text-white"
                }`}
              >
                {listening ? (
                  <>
                    <MicOff className="w-4 h-4" />
                    <span>Mendengar...</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    <span>Perintah Suara</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-snug">
              Contoh ucapan: <em>“Buka rute evakuasi”</em>, <em>“Cek gempa”</em>,{" "}
              <em>“Erupsi”</em>, atau <em>“Bandung”</em>.
            </p>
          </div>

          {/* Text Size */}
          <div>
            <div className="text-xs font-bold text-slate-700 mb-1.5">
              Ukuran Teks
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: "normal", label: "Normal" },
                  { id: "large", label: "Besar (A+)" },
                  { id: "xlarge", label: "Ekstra (A++)" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateAccessibility({ fontSize: opt.id })}
                  className={`py-1.5 px-2 rounded-lg text-xs font-bold border cursor-pointer ${
                    a11y.fontSize === opt.id
                      ? "bg-[#1d4ed8] text-white border-[#1d4ed8]"
                      : "bg-slate-50 text-[#141920] border-slate-300 hover:bg-slate-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Toggles */}
          <div className="divide-y divide-slate-200 text-xs">
            <label className="flex items-center justify-between gap-2 py-2 cursor-pointer">
              <span className="font-semibold">Mode Kontras Tinggi</span>
              <input
                type="checkbox"
                checked={a11y.highContrast}
                onChange={(e) =>
                  updateAccessibility({ highContrast: e.target.checked })
                }
                className="w-4 h-4 accent-[#1d4ed8]"
              />
            </label>

            <label className="flex items-center justify-between gap-2 py-2 cursor-pointer">
              <span className="font-semibold">Spasi Baca Ramah Disleksia</span>
              <input
                type="checkbox"
                checked={a11y.dyslexiaFont}
                onChange={(e) =>
                  updateAccessibility({ dyslexiaFont: e.target.checked })
                }
                className="w-4 h-4 accent-[#1d4ed8]"
              />
            </label>

            <label className="flex items-center justify-between gap-2 py-2 cursor-pointer">
              <span className="font-semibold">Kurangi Animasi Peta 3D</span>
              <input
                type="checkbox"
                checked={a11y.reducedMotion}
                onChange={(e) =>
                  updateAccessibility({ reducedMotion: e.target.checked })
                }
                className="w-4 h-4 accent-[#1d4ed8]"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={() =>
              updateAccessibility({
                fontSize: "normal",
                highContrast: false,
                dyslexiaFont: false,
                reducedMotion: false,
                autoReadAlerts: false,
              })
            }
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Pengaturan
          </button>
        </div>
      )}

      {voiceCommandStatus && (
        <div
          role="status"
          className="rounded-full bg-[#141920] text-white text-xs font-semibold px-3.5 py-1.5 shadow-lg"
        >
          {voiceCommandStatus}
        </div>
      )}

      {/* Sticky Bottom-Left Accessibility + Voice Pill */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => updateAccessibility({ isOpen: !a11y.isOpen })}
          aria-expanded={a11y.isOpen}
          aria-label="Buka Widget Aksesibilitas dan Suara"
          className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-bold shadow-[0_10px_24px_rgba(15,23,42,0.34)] cursor-pointer transition-colors"
        >
          <Accessibility className="w-4 h-4" />
          <span>Aksesibilitas</span>
        </button>

        <button
          type="button"
          onClick={handleReadPageAloud}
          title="Bacakan ringkasan status keselamatan"
          aria-label={
            readingPage ? "Hentikan pembacaan suara" : "Bacakan informasi keselamatan"
          }
          className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-full text-xs font-bold shadow-lg cursor-pointer transition-colors ${
            readingPage
              ? "bg-[#dc2626] text-white"
              : "bg-[#141920] hover:bg-slate-800 text-white"
          }`}
        >
          {readingPage ? (
            <VolumeX className="w-4 h-4" />
          ) : (
            <Volume2 className="w-4 h-4 text-orange-400" />
          )}
          <span className="hidden sm:inline">
            {readingPage ? "Stop Suara" : "Suara"}
          </span>
        </button>

        <MapLegendWidget />
      </div>
    </div>
  );
}
