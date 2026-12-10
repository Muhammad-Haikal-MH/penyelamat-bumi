"use client";

import {
  FormEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Activity,
  CloudFog,
  Crosshair,
  Flame,
  Loader2,
  Map as MapIcon,
  MapPin,
  Navigation,
  Search,
  X,
} from "lucide-react";
import {
  buildScenarioFromCoords,
  isScenarioThreatened,
  resolveActiveScenario,
  searchIndonesianPlace,
} from "@/lib/geoUtils";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";
import { NavFocusTab } from "@/types/disaster";

const BASE_NAV_ITEMS: {
  id: NavFocusTab;
  label: string;
  icon: React.ReactNode;
}[] = [
  { id: "map", label: "Peta 3D", icon: <MapIcon className="w-4 h-4" /> },
  { id: "eruption", label: "Erupsi", icon: <Flame className="w-4 h-4" /> },
  {
    id: "earthquake",
    label: "Gempa Bumi",
    icon: <Activity className="w-4 h-4" />,
  },
  {
    id: "ash",
    label: "Sebaran Abu",
    icon: <CloudFog className="w-4 h-4" />,
  },
];

const ROUTE_NAV_ITEM: {
  id: NavFocusTab;
  label: string;
  icon: React.ReactNode;
} = {
  id: "route",
  label: "Rute Evakuasi",
  icon: <Navigation className="w-4 h-4" />,
};

export default function FloatingPillNavbar() {
  const [searchText, setSearchText] = useState("");
  const [locating, setLocating] = useState(false);
  const [gpsFeedback, setGpsFeedback] = useState<string | null>(null);

  const activeNavTab = useSuaraBumiStore((s) => s.activeNavTab);
  const selectNavTab = useSuaraBumiStore((s) => s.selectNavTab);
  const openPanelFor = useSuaraBumiStore((s) => s.openPanelFor);
  const focusMapOn = useSuaraBumiStore((s) => s.focusMapOn);
  const userMode = useSuaraBumiStore((s) => s.userMode);
  const setUserMode = useSuaraBumiStore((s) => s.setUserMode);
  const forecastHourIndex = useSuaraBumiStore((s) => s.forecastHourIndex);
  const selectedLocationId = useSuaraBumiStore((s) => s.selectedLocationId);
  const locationSource = useSuaraBumiStore((s) => s.locationSource);
  const customGpsScenario = useSuaraBumiStore((s) => s.customGpsScenario);
  const setCustomGpsScenario = useSuaraBumiStore((s) => s.setCustomGpsScenario);
  const clearLocation = useSuaraBumiStore((s) => s.clearLocation);

  const activeScenario = useMemo(
    () => resolveActiveScenario(selectedLocationId, customGpsScenario),
    [selectedLocationId, customGpsScenario]
  );

  const showRouteTab = isScenarioThreatened(activeScenario);

  const navItems = useMemo(
    () => (showRouteTab ? [...BASE_NAV_ITEMS, ROUTE_NAV_ITEM] : BASE_NAV_ITEMS),
    [showRouteTab]
  );

  const desktopNavRef = useRef<HTMLElement>(null);
  const desktopBtnRefs = useRef<Record<NavFocusTab, HTMLButtonElement | null>>({
    map: null,
    eruption: null,
    earthquake: null,
    ash: null,
    route: null,
  });
  const [desktopPill, setDesktopPill] = useState({
    left: 0,
    width: 0,
    ready: false,
  });

  const mobileNavRef = useRef<HTMLElement>(null);
  const mobileBtnRefs = useRef<Record<NavFocusTab, HTMLButtonElement | null>>({
    map: null,
    eruption: null,
    earthquake: null,
    ash: null,
    route: null,
  });
  const [mobilePill, setMobilePill] = useState({
    left: 0,
    width: 0,
    ready: false,
  });

  const measureIndicators = useCallback(() => {
    const activeDesktop = desktopBtnRefs.current[activeNavTab];
    if (activeDesktop && desktopNavRef.current) {
      setDesktopPill({
        left: activeDesktop.offsetLeft,
        width: activeDesktop.offsetWidth,
        ready: activeDesktop.offsetWidth > 0,
      });
    }
    const activeMobile = mobileBtnRefs.current[activeNavTab];
    if (activeMobile && mobileNavRef.current) {
      setMobilePill({
        left: activeMobile.offsetLeft,
        width: activeMobile.offsetWidth,
        ready: activeMobile.offsetWidth > 0,
      });
    }
  }, [activeNavTab]);

  useLayoutEffect(() => {
    measureIndicators();
  }, [measureIndicators, showRouteTab]);

  useEffect(() => {
    window.addEventListener("resize", measureIndicators);
    return () => window.removeEventListener("resize", measureIndicators);
  }, [measureIndicators]);

  const handleUseGps = () => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsFeedback("GPS tidak didukung browser ini.");
      return;
    }
    setLocating(true);
    setGpsFeedback(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords: [number, number] = [
          pos.coords.longitude,
          pos.coords.latitude,
        ];
        const scenario = buildScenarioFromCoords(
          "Lokasi GPS Anda",
          coords,
          forecastHourIndex
        );
        setCustomGpsScenario(scenario, "gps");
        setLocating(false);
        setGpsFeedback(
          scenario.safetyStatus === "safe"
            ? "GPS terdeteksi: wilayah Anda terpantau aman."
            : "GPS terdeteksi: wilayah Anda terdampak, rute evakuasi aktif."
        );
        setTimeout(() => setGpsFeedback(null), 4000);
      },
      () => {
        setLocating(false);
        setGpsFeedback("Izin GPS ditolak — ketik nama kota atau coba simulasi.");
        setTimeout(() => setGpsFeedback(null), 3500);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSearchSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!searchText.trim()) return;
    setLocating(true);
    setGpsFeedback(null);
    const result = await searchIndonesianPlace(searchText);
    setLocating(false);
    if (!result) {
      setGpsFeedback("Alamat tidak ditemukan, coba nama kota/kecamatan.");
      setTimeout(() => setGpsFeedback(null), 3500);
      return;
    }
    const scenario = buildScenarioFromCoords(
      result.name,
      result.coords,
      forecastHourIndex
    );
    setCustomGpsScenario(scenario, "search");
    setSearchText("");
  };

  const sourceBadgeLabel =
    locationSource === "gps"
      ? "GPS Aktif"
      : locationSource === "simulation"
      ? "Simulasi"
      : "Lokasi";

  const sourceChipClass =
    activeScenario?.safetyStatus === "danger"
      ? "bg-[#dc2626] text-white"
      : activeScenario?.safetyStatus === "caution"
      ? "bg-[#c2410c] text-white"
      : "bg-[#1d4ed8] text-white";

  return (
    <header className="fixed top-3 left-3 right-3 z-30 flex flex-col items-center gap-2 pointer-events-none">
      {/* Main Floating Pill Navbar */}
      <div className="pointer-events-auto w-full max-w-[1380px] rounded-full bg-[#fafaf9]/95 backdrop-blur-md text-[#141920] shadow-[0_10px_30px_rgba(15,23,42,0.18)] border border-slate-200/90 px-3 sm:px-5 py-2 flex items-center justify-between gap-2.5">
        {/* Brand Logo (clicks back to Peta 3D) */}
        <button
          type="button"
          onClick={() => selectNavTab("map")}
          className="flex items-center gap-2.5 shrink-0 cursor-pointer text-left"
        >
          <div
            className="w-9 h-9 rounded-full bg-[#c2410c] flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#ffffff"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 19L10 6l4 7 3-4 4 10H3z" />
            </svg>
          </div>
          <span className="font-extrabold text-base sm:text-lg tracking-tight text-[#141920]">
            SuaraBumi
          </span>
        </button>

        {/* Center Tabs with Horizontal Sliding Pill */}
        <nav
          ref={desktopNavRef}
          aria-label="Navigasi Utama Kebencanaan"
          className="hidden lg:flex items-center gap-1 relative"
        >
          {desktopPill.ready && (
            <span
              aria-hidden="true"
              style={{
                width: `${desktopPill.width}px`,
                transform: `translate3d(${desktopPill.left}px, 0, 0)`,
                transition:
                  "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), width 280ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
              className={`absolute left-0 top-0 bottom-0 rounded-full pointer-events-none ${
                activeNavTab === "route" ? "bg-[#15803d]" : "bg-[#141920]"
              }`}
            />
          )}

          {navItems.map((item) => {
            const active = activeNavTab === item.id;
            const isRoute = item.id === "route";
            return (
              <button
                key={item.id}
                ref={(el) => {
                  desktopBtnRefs.current[item.id] = el;
                }}
                type="button"
                onClick={() => selectNavTab(item.id)}
                className={`relative z-10 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-bold transition-colors duration-200 cursor-pointer whitespace-nowrap ${
                  active
                    ? "text-white"
                    : isRoute
                    ? "text-[#15803d] hover:text-[#14532d]"
                    : "text-slate-700 hover:text-[#141920]"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Active GPS/Location Badge with Clear (X) OR Search + GPS */}
        <div className="flex items-center gap-2 min-w-0">
          {activeScenario ? (
            <div className="flex items-center gap-1.5 bg-slate-100 border border-slate-300 rounded-full pl-1.5 pr-1 py-1 max-w-[230px] sm:max-w-[280px]">
              <button
                type="button"
                onClick={() => {
                  openPanelFor("location");
                  focusMapOn(activeScenario.coordinates);
                }}
                title={`${sourceBadgeLabel}: ${activeScenario.name} — klik untuk fokus & ringkasan`}
                className="flex items-center gap-1.5 min-w-0 cursor-pointer text-left"
              >
                <span
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-extrabold shrink-0 ${sourceChipClass}`}
                >
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span className="hidden sm:inline">{sourceBadgeLabel}</span>
                </span>
                <span className="text-xs font-bold text-[#141920] truncate pr-1">
                  {activeScenario.name.split(",")[0]}
                </span>
              </button>
              <button
                type="button"
                onClick={clearLocation}
                aria-label="Lepas lokasi GPS aktif"
                title="Lepas lokasi aktif"
                className="w-7 h-7 rounded-full bg-white hover:bg-slate-200 border border-slate-300 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleSearchSubmit}
              className="flex items-center bg-slate-100 border border-slate-300 rounded-full pl-3 pr-1 py-1 gap-1.5"
            >
              <Search className="w-3.5 h-3.5 text-slate-600 shrink-0" />
              <label htmlFor="address-search" className="sr-only">
                Masukkan alamat atau kota untuk cek keamanan
              </label>
              <input
                id="address-search"
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Cek alamat / kota..."
                className="bg-transparent text-xs sm:text-sm font-medium text-[#141920] placeholder:text-slate-600 focus:outline-none w-[112px] sm:w-[155px]"
              />
              <button
                type="button"
                onClick={handleUseGps}
                disabled={locating}
                title="Gunakan GPS lokasi saya sekarang"
                aria-label="Deteksi lokasi dengan GPS"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
              >
                {locating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Crosshair className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">GPS</span>
              </button>
            </form>
          )}

          {/* Dual-Mode Sliding Toggle */}
          <div
            role="group"
            aria-label="Mode tampilan"
            className="hidden sm:grid grid-cols-2 relative items-center bg-slate-100 border border-slate-300 rounded-full p-0.5 text-xs font-bold shrink-0 w-[132px]"
          >
            <span
              aria-hidden="true"
              style={{
                transform:
                  userMode === "citizen"
                    ? "translate3d(0, 0, 0)"
                    : "translate3d(100%, 0, 0)",
                transition:
                  "transform 260ms cubic-bezier(0.22, 1, 0.36, 1), background-color 200ms ease",
              }}
              className={`absolute left-0.5 top-0.5 bottom-0.5 w-[calc(50%-2px)] rounded-full pointer-events-none ${
                userMode === "citizen" ? "bg-[#141920]" : "bg-[#c2410c]"
              }`}
            />
            <button
              type="button"
              onClick={() => setUserMode("citizen")}
              className={`relative z-10 py-1.5 rounded-full transition-colors cursor-pointer ${
                userMode === "citizen"
                  ? "text-white"
                  : "text-slate-700 hover:text-[#141920]"
              }`}
            >
              Warga
            </button>
            <button
              type="button"
              onClick={() => setUserMode("analyst")}
              className={`relative z-10 py-1.5 rounded-full transition-colors cursor-pointer ${
                userMode === "analyst"
                  ? "text-white"
                  : "text-slate-700 hover:text-[#141920]"
              }`}
            >
              Analis
            </button>
          </div>
        </div>
      </div>

      {/* Mobile / Tablet Pill Strip with Sliding Indicator */}
      <nav
        ref={mobileNavRef}
        aria-label="Navigasi Fokus Kebencanaan Mobile"
        className="pointer-events-auto lg:hidden relative flex items-center gap-1 overflow-x-auto max-w-full rounded-full bg-[#fafaf9]/95 px-2 py-1.5 shadow-lg border border-slate-200"
      >
        {mobilePill.ready && (
          <span
            aria-hidden="true"
            style={{
              width: `${mobilePill.width}px`,
              transform: `translate3d(${mobilePill.left}px, 0, 0)`,
              transition:
                "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), width 280ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
            className={`absolute left-0 top-1.5 bottom-1.5 rounded-full pointer-events-none ${
              activeNavTab === "route" ? "bg-[#15803d]" : "bg-[#141920]"
            }`}
          />
        )}
        {navItems.map((item) => {
          const active = activeNavTab === item.id;
          const isRoute = item.id === "route";
          return (
            <button
              key={item.id}
              ref={(el) => {
                mobileBtnRefs.current[item.id] = el;
              }}
              type="button"
              onClick={() => selectNavTab(item.id)}
              className={`relative z-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? "text-white"
                  : isRoute
                  ? "text-[#15803d]"
                  : "text-slate-700 hover:text-[#141920]"
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {gpsFeedback && (
        <div
          role="status"
          className="pointer-events-auto rounded-full bg-[#141920] text-white text-xs font-semibold px-4 py-1.5 shadow-lg"
        >
          {gpsFeedback}
        </div>
      )}
    </header>
  );
}
