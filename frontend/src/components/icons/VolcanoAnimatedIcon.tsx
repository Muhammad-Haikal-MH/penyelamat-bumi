"use client";

import { VolcanoLevel } from "@/types/disaster";

export function VolcanoAnimatedSvg({
  level,
  size = 38,
}: {
  level: VolcanoLevel;
  size?: number;
}) {
  const fill =
    level === 4
      ? "#dc2626"
      : level === 3
      ? "#ea580c"
      : level === 2
      ? "#eab308"
      : "#16a34a";

  const cloudClass =
    level === 4
      ? "volcano-sparks-l4"
      : level === 3
      ? "volcano-puff-l3"
      : level === 2
      ? "volcano-puff-l2"
      : "volcano-puff-l1";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
    >
      {/* Smoke / Ash cloud distinct per level */}
      <g className={cloudClass}>
        <circle
          cx="21"
          cy="14"
          r={level >= 3 ? "5.2" : "4"}
          fill={level === 4 ? "#fb923c" : level === 3 ? "#cbd5e1" : "#e2e8f0"}
        />
        <circle
          cx="27"
          cy="12"
          r={level >= 3 ? "6" : "4.5"}
          fill={level === 4 ? "#ef4444" : level === 3 ? "#94a3b8" : "#cbd5e1"}
        />
        {level >= 3 && (
          <circle cx="24" cy="8.5" r="3.6" fill={level === 4 ? "#facc15" : "#fb923c"} />
        )}
      </g>

      {/* Mountain Cone */}
      <path
        d="M19 20L9 39H39L29 20H19Z"
        fill={fill}
        stroke="#141920"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Crater Rim & Lava Throat */}
      <path
        d="M20.5 20H27.5L26 24H22L20.5 20Z"
        fill={level >= 3 ? "#facc15" : "#334155"}
      />
      {/* Base Ridge */}
      <path
        d="M15 39L19 29M33 39L29 29"
        stroke="#141920"
        strokeOpacity="0.35"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Menghasilkan elemen DOM animasi ikon gunung api ala MAGMA Indonesia untuk MapLibre Marker.
 */
export function createVolcanoMarkerNode(
  level: VolcanoLevel,
  name: string,
  levelLabel: string
): HTMLButtonElement {
  const safeName = name.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char] ?? char);
  const btn = document.createElement("button");
  btn.type = "button";
  btn.setAttribute("aria-label", `${name} — Level ${level} ${levelLabel}`);
  btn.style.cssText = `
    width: 40px;
    height: 40px;
    border: none;
    background: transparent;
    padding: 0;
    cursor: pointer;
    display: grid;
    place-items: center;
    overflow: visible;
  `;

  const ringColor =
    level === 4
      ? "rgba(220,38,38,0.55)"
      : level === 3
      ? "rgba(234,88,12,0.45)"
      : level === 2
      ? "rgba(234,179,8,0.38)"
      : "rgba(22,163,74,0.25)";

  const fill =
    level === 4
      ? "#dc2626"
      : level === 3
      ? "#ea580c"
      : level === 2
      ? "#eab308"
      : "#16a34a";

  const cloudClass =
    level === 4
      ? "volcano-sparks-l4"
      : level === 3
      ? "volcano-puff-l3"
      : level === 2
      ? "volcano-puff-l2"
      : "volcano-puff-l1";

  const radarHtml =
    level >= 3
      ? `<span class="volcano-radar-ring" style="position:absolute;inset:6px;border-radius:9999px;border:2px solid ${ringColor};pointer-events:none;"></span>
         <span class="volcano-radar-ring-delay" style="position:absolute;inset:6px;border-radius:9999px;border:2px solid ${ringColor};pointer-events:none;"></span>`
      : level === 2
      ? `<span class="volcano-radar-ring" style="position:absolute;inset:8px;border-radius:9999px;border:1.5px solid ${ringColor};pointer-events:none;"></span>`
      : "";

  btn.innerHTML = `
    ${radarHtml}
    <svg width="36" height="36" viewBox="0 0 48 48" fill="none" style="position:relative;z-index:2;filter:drop-shadow(0 3px 6px rgba(0,0,0,0.45));" aria-hidden="true">
      <g class="${cloudClass}">
        <circle cx="21" cy="14" r="${level >= 3 ? 5 : 3.8}" fill="${
    level === 4 ? "#fb923c" : "#e2e8f0"
  }" />
        <circle cx="27" cy="12" r="${level >= 3 ? 5.8 : 4.3}" fill="${
    level === 4 ? "#ef4444" : "#cbd5e1"
  }" />
        ${
          level >= 3
            ? `<circle cx="24" cy="8.5" r="3.4" fill="${
                level === 4 ? "#facc15" : "#fb923c"
              }" />`
            : ""
        }
      </g>
      <path d="M19 20L9 39H39L29 20H19Z" fill="${fill}" stroke="#ffffff" stroke-width="2.4" stroke-linejoin="round" />
      <path d="M20.5 20H27.5L26 24H22L20.5 20Z" fill="${
        level >= 3 ? "#facc15" : "#1e293b"
      }" />
    </svg>
    <span style="position:absolute;top:36px;left:50%;transform:translateX(-50%);z-index:2;background:#141920;color:#ffffff;font-size:11px;font-weight:700;padding:1px 7px;border-radius:9999px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.4);pointer-events:none;">
      ${safeName.replace("Gunung ", "")}
    </span>
  `;

  return btn;
}

/**
 * Animated vector person marker for the user's active or simulated location.
 * Root <button> avoids CSS transform/position overrides so MapLibre keeps exact geo-anchoring.
 */
export function createUserLocationMarkerNode(locationName: string): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "sb-user-marker";
  btn.dataset.markerKind = "user-location";
  btn.setAttribute("aria-label", `Lokasi Anda: ${locationName}`);
  btn.title = `Lokasi Anda: ${locationName} (klik untuk ringkasan)`;
  btn.style.cssText = `
    border: none;
    background: transparent;
    padding: 0;
    cursor: pointer;
    z-index: 10;
  `;

  btn.innerHTML = `
    <span class="sb-user-inner" style="position:relative;display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;">
      <span class="user-location-ring" style="position:absolute;inset:-4px;border-radius:9999px;border:2px solid #2563eb;background:rgba(37,99,235,0.16);pointer-events:none;"></span>
      <span class="user-location-ring-delayed" style="position:absolute;inset:-4px;border-radius:9999px;border:2px solid #3b82f6;pointer-events:none;"></span>
      <span style="position:relative;display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:9999px;background:#1d4ed8;color:#ffffff;border:2.5px solid #ffffff;box-shadow:0 4px 12px rgba(15,23,42,0.4);">
        <svg class="user-person-bob" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="7" r="3.4" fill="#ffffff" />
          <path d="M5.5 20c0-3.5 2.9-6 6.5-6s6.5 2.5 6.5 6" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" />
        </svg>
      </span>
      <span style="position:absolute;top:calc(100% + 4px);left:50%;transform:translateX(-50%);padding:2px 7px;border-radius:9999px;background:#1d4ed8;color:#ffffff;border:1.5px solid #ffffff;box-shadow:0 2px 8px rgba(15,23,42,0.35);font-family:ui-sans-serif,system-ui,sans-serif;font-size:11px;font-weight:700;line-height:1.2;white-space:nowrap;">
        Lokasi Anda
      </span>
    </span>
  `;

  return btn;
}

/**
 * Crisp seismic epicenter & seismograph pulse vector icon for Earthquake markers.
 * Distinguishes Tektonik (crimson/dark) vs Vulkanik (burnt-orange/amber) cleanly.
 */
export function createEarthquakeMarkerNode(eq: {
  title: string;
  magnitude: number;
  sourceType: "tektonik" | "vulkanik";
  sourceLabel: string;
}): HTMLButtonElement {
  const isVolcanic = eq.sourceType === "vulkanik";
  const bg = isVolcanic ? "#7c2d12" : "#141920";
  const border = isVolcanic ? "#fb923c" : "#dc2626";
  const accent = isVolcanic ? "#fed7aa" : "#facc15";
  const waveColor = isVolcanic ? "#fdba74" : "#f87171";

  const btn = document.createElement("button");
  btn.type = "button";
  btn.dataset.markerKind = "quake";
  btn.setAttribute(
    "aria-label",
    `${eq.title} (${isVolcanic ? "Gempa Vulkanik" : "Gempa Tektonik"}) M${eq.magnitude.toFixed(1)}`
  );
  btn.title = `${eq.title} • ${eq.sourceLabel}`;
  btn.style.cssText = `
    border: none;
    background: transparent;
    padding: 0;
    cursor: pointer;
    z-index: 15;
  `;

  btn.innerHTML = `
    <span style="display:inline-flex;align-items:center;gap:5px;padding:3px 8px 3px 6px;border-radius:9999px;background:${bg};color:#ffffff;border:2px solid ${border};box-shadow:0 3px 10px rgba(15,23,42,0.4);white-space:nowrap;font-family:ui-sans-serif,system-ui,sans-serif;font-size:11px;font-weight:800;">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" stroke="${waveColor}" stroke-width="1.6" stroke-dasharray="3 2" />
        <path d="M4 12h3.5l2-4.5 3 9 2.5-6 1.5 1.5H20" stroke="${accent}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <span style="font-family:ui-monospace,monospace;color:${accent};">M${eq.magnitude.toFixed(1)}</span>
      <span>${isVolcanic ? "Vulk." : "Tekt."}</span>
    </span>
  `;

  return btn;
}

/**
 * Ikon SVG pergeseran lempeng tektonik untuk kartu dan legenda.
 */
export function TectonicQuakeSvg({
  size = 36,
  variant = "magma",
}: {
  size?: number;
  variant?: "magma" | "bmkg";
}) {
  const plateLeft = variant === "bmkg" ? "#1d4ed8" : "#dc2626";
  const plateRight = variant === "bmkg" ? "#3b82f6" : "#f97316";

  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="24" cy="24" r="20" fill="#141920" stroke={plateLeft} strokeWidth="2.2" />
      {/* Lempeng kiri bergeser turun-kiri */}
      <g>
        <path
          d="M11 26L21 18V33H11V26Z"
          fill={plateLeft}
          stroke="#ffffff"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path d="M13 22L17 19" stroke="#fef08a" strokeWidth="1.8" strokeLinecap="round" />
      </g>
      {/* Lempeng kanan bergeser naik-kanan */}
      <g>
        <path
          d="M25 15L37 15V29L25 34V15Z"
          fill={plateRight}
          stroke="#ffffff"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path d="M30 22L34 19" stroke="#fef08a" strokeWidth="1.8" strokeLinecap="round" />
      </g>
      {/* Garis patahan / sesar */}
      <path d="M23 12L21 24L25 27L22 36" stroke="#facc15" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Marker peta beranimasi pergeseran lempeng tektonik + gelombang seismik untuk MapLibre.
 */
export function createTectonicQuakeMarkerNode(params: {
  title: string;
  magnitude: number;
  source: "bmkg" | "magma";
  reducedMotion?: boolean;
}): HTMLButtonElement {
  const isBmkg = params.source === "bmkg";
  const ringColor = isBmkg ? "rgba(29,78,216,0.45)" : "rgba(220,38,38,0.5)";
  const badgeBg = isBmkg ? "#1d4ed8" : "#141920";
  const badgeBorder = isBmkg ? "#93c5fd" : "#ef4444";
  const leftPlate = isBmkg ? "#2563eb" : "#dc2626";
  const rightPlate = isBmkg ? "#60a5fa" : "#f97316";

  const safeTitle = params.title.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char] ?? char);

  const btn = document.createElement("button");
  btn.type = "button";
  btn.dataset.markerKind = isBmkg ? "bmkg-quake" : "official-quake";
  btn.setAttribute(
    "aria-label",
    `${isBmkg ? "Gempa Tektonik BMKG" : "Kajian Gempa Tektonik MAGMA"} M${params.magnitude.toFixed(1)}: ${safeTitle}`
  );
  btn.title = `${isBmkg ? "BMKG" : "MAGMA PVMBG"} • M${params.magnitude.toFixed(1)} • ${params.title}`;
  btn.style.cssText = `
    border: none;
    background: transparent;
    padding: 0;
    cursor: pointer;
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    overflow: visible;
  `;

  const pulseHtml = params.reducedMotion
    ? ""
    : `<span class="volcano-pulse" style="position:absolute;inset:-4px;border-radius:9999px;background:${ringColor};pointer-events:none;"></span>`;

  const plateShiftAnimLeft = params.reducedMotion
    ? ""
    : `<animateTransform attributeName="transform" type="translate" values="0 0;-1.5 1.5;0 0" dur="1.8s" repeatCount="indefinite" />`;

  const plateShiftAnimRight = params.reducedMotion
    ? ""
    : `<animateTransform attributeName="transform" type="translate" values="0 0;1.5 -1.5;0 0" dur="1.8s" repeatCount="indefinite" />`;

  btn.innerHTML = `
    <span style="position:relative;width:36px;height:36px;display:grid;place-items:center;">
      ${pulseHtml}
      <svg width="34" height="34" viewBox="0 0 48 48" fill="none" aria-hidden="true" style="position:relative;z-index:2;filter:drop-shadow(0 3px 6px rgba(15,23,42,0.45));">
        <circle cx="24" cy="24" r="20" fill="#141920" stroke="${badgeBorder}" stroke-width="2.4" />
        <g>
          ${plateShiftAnimLeft}
          <path d="M11 26L21 18V33H11V26Z" fill="${leftPlate}" stroke="#ffffff" stroke-width="1.4" stroke-linejoin="round" />
        </g>
        <g>
          ${plateShiftAnimRight}
          <path d="M25 15L37 15V29L25 34V15Z" fill="${rightPlate}" stroke="#ffffff" stroke-width="1.4" stroke-linejoin="round" />
        </g>
        <path d="M23 12L21 24L25 27L22 36" stroke="#facc15" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </span>
    <span style="padding:1px 7px;border-radius:9999px;background:${badgeBg};color:#ffffff;border:1.5px solid ${badgeBorder};box-shadow:0 2px 6px rgba(15,23,42,0.4);font-family:ui-monospace,monospace;font-size:11px;font-weight:800;line-height:1.25;white-space:nowrap;">
      ${isBmkg ? `BMKG M${params.magnitude.toFixed(1)}` : `M${params.magnitude.toFixed(1)}`}
    </span>
  `;

  return btn;
}
