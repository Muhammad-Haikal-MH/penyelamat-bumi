import type { EarthquakeScene, InfoScene, NewsScene, RouteScene, VolcanoScene, WeatherKind } from "@/lib/presenterScene";

export const BACKDROP_WIDTH = 640;
export const BACKDROP_HEIGHT = 400;

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

interface Particle {
  x: number;
  y: number;
  age: number;
  life: number;
  size: number;
  drift: number;
  tone: number;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(out + "…").width > maxWidth) out = out.slice(0, -1);
  return out + "…";
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function chip(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, bg: string, fg: string, size = 11) {
  ctx.font = `700 ${size}px ${FONT}`;
  const width = ctx.measureText(text).width + 14;
  roundRect(ctx, x, y, width, size + 9, (size + 9) / 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + 7, y + (size + 9) / 2 + 0.5);
  return width;
}

const SKY: Record<WeatherKind | "none", [string, string, string]> = {
  clear: ["#0c2d5b", "#2563a8", "#f4a259"],
  cloudy: ["#1e293b", "#475569", "#94a3b8"],
  fog: ["#475569", "#94a3b8", "#cbd5e1"],
  rain: ["#0b1220", "#1e293b", "#475569"],
  none: ["#111827", "#1e293b", "#334155"],
};

const WEATHER_LABEL: Record<WeatherKind, string> = {
  clear: "Cerah",
  cloudy: "Berawan",
  fog: "Berkabut",
  rain: "Hujan",
};

function lowerThird(
  ctx: CanvasRenderingContext2D,
  opts: { badge: string; badgeBg: string; badgeFg: string; title: string; subtitle: string; foot: string },
) {
  const x = 14;
  const y = BACKDROP_HEIGHT - 70;
  const w = 262;
  const h = 56;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = "rgba(8,13,24,0.86)";
  ctx.fill();
  roundRect(ctx, x, y, 58, h, 10);
  ctx.fillStyle = opts.badgeBg;
  ctx.fill();
  ctx.fillStyle = opts.badgeFg;
  ctx.font = `800 15px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(opts.badge, x + 29, y + h / 2);
  ctx.textAlign = "left";
  ctx.fillStyle = "#f8fafc";
  ctx.font = `800 17px ${FONT}`;
  ctx.fillText(ellipsize(ctx, opts.title, w - 76), x + 68, y + 17);
  ctx.fillStyle = "#cbd5e1";
  ctx.font = `600 11.5px ${FONT}`;
  ctx.fillText(ellipsize(ctx, opts.subtitle, w - 76), x + 68, y + 34);
  ctx.fillStyle = "#64748b";
  ctx.font = `500 9.5px ${FONT}`;
  ctx.fillText(ellipsize(ctx, opts.foot, w - 76), x + 68, y + 47);
}

function illustrationTag(ctx: CanvasRenderingContext2D) {
  chip(ctx, "ILUSTRASI GRAFIS", 14, 12, "rgba(15,23,42,0.75)", "#fbbf24", 9.5);
}

export interface Backdrop {
  draw: (ctx: CanvasRenderingContext2D, scene: NewsScene | null, t: number, speaking: boolean) => void;
}

export function createBackdrop(): Backdrop {
  const rand = mulberry32(2026);
  const particles: Particle[] = [];
  const clouds = Array.from({ length: 6 }, (_, i) => ({ x: rand() * 420, y: 24 + rand() * 90, s: 0.6 + rand() * 0.9, v: 4 + rand() * 6, i }));
  const rain = Array.from({ length: 70 }, () => ({ x: rand() * 420, y: rand() * BACKDROP_HEIGHT, v: 260 + rand() * 120 }));
  let lastT = 0;
  let emitCarry = 0;

  function drawVolcano(ctx: CanvasRenderingContext2D, s: VolcanoScene, t: number, dt: number, speaking: boolean) {
    const [top, mid, low] = SKY[s.weather ?? "none"];
    const sky = ctx.createLinearGradient(0, 0, 0, BACKDROP_HEIGHT * 0.78);
    sky.addColorStop(0, top);
    sky.addColorStop(0.55, mid);
    sky.addColorStop(1, low);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, BACKDROP_WIDTH, BACKDROP_HEIGHT);

    if (s.weather === "cloudy" || s.weather === "rain" || s.weather === "fog") {
      for (const c of clouds) {
        const x = ((c.x + t * c.v) % 520) - 60;
        ctx.fillStyle = s.weather === "rain" ? "rgba(30,41,59,0.8)" : "rgba(226,232,240,0.28)";
        for (let k = 0; k < 4; k++) {
          ctx.beginPath();
          ctx.ellipse(x + k * 26 * c.s, c.y + Math.sin(k) * 5, 38 * c.s, 15 * c.s, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    const horizon = BACKDROP_HEIGHT * 0.74;
    ctx.fillStyle = "#0e1a2b";
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    for (let x = 0; x <= BACKDROP_WIDTH; x += 20) {
      ctx.lineTo(x, horizon - 18 - Math.sin(x * 0.021) * 10 - Math.cos(x * 0.047) * 6);
    }
    ctx.lineTo(BACKDROP_WIDTH, BACKDROP_HEIGHT);
    ctx.lineTo(0, BACKDROP_HEIGHT);
    ctx.closePath();
    ctx.fill();

    const cx = 196;
    const peakY = BACKDROP_HEIGHT * 0.4;
    const half = 168;
    const cone = ctx.createLinearGradient(cx, peakY, cx, horizon);
    cone.addColorStop(0, "#334155");
    cone.addColorStop(1, "#0b1220");
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(cx - half, horizon + 6);
    ctx.bezierCurveTo(cx - half * 0.55, horizon - 30, cx - 52, peakY + 40, cx - 16, peakY);
    ctx.lineTo(cx + 16, peakY);
    ctx.bezierCurveTo(cx + 52, peakY + 40, cx + half * 0.55, horizon - 30, cx + half, horizon + 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(148,163,184,0.18)";
    ctx.lineWidth = 1;
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      ctx.moveTo(cx + k * 10, peakY + 6);
      ctx.quadraticCurveTo(cx + k * 38, peakY + 70, cx + k * 66, horizon - 4);
      ctx.stroke();
    }

    const pulse = 0.6 + 0.4 * Math.sin(t * 2.2);
    const glowAlpha = (0.1 + s.level * 0.07) * (0.7 + 0.3 * pulse);
    const glow = ctx.createRadialGradient(cx, peakY - 2, 2, cx, peakY - 2, 60 + s.level * 14);
    glow.addColorStop(0, s.color + "cc");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = glowAlpha * 2.2;
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 120, peakY - 120, 240, 200);
    ctx.globalAlpha = 1;

    const windX = s.windToward ? Math.sin((s.windToward.bearing * Math.PI) / 180) : 0.15;
    const plumePx = s.plume ? Math.min(150, 55 * Math.log10(1 + s.plume.maxM / 30)) : 0;
    if (plumePx > 0) {
      const life = 3.4;
      emitCarry += dt * (14 + Math.min(18, plumePx / 6));
      while (emitCarry >= 1) {
        emitCarry -= 1;
        particles.push({ x: cx + (rand() - 0.5) * 14, y: peakY - 2, age: 0, life: life * (0.8 + rand() * 0.4), size: 5 + rand() * 4, drift: windX * (14 + rand() * 12), tone: rand() });
      }
    }
    const ash = s.level >= 3 ? 150 : 205;
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life || plumePx === 0) {
        if (p.age >= p.life) particles.splice(i, 1);
        else p.age += dt * 1.5;
        continue;
      }
      const k = p.age / p.life;
      p.y -= (plumePx / 3.4) * dt * (1 - k * 0.45);
      p.x += p.drift * dt * (0.4 + k * 1.2);
      const radius = p.size + k * 18;
      const shade = Math.round(ash + p.tone * 30);
      ctx.fillStyle = `rgba(${shade},${shade + 4},${shade + 10},${(1 - k) * 0.55})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    if (plumePx === 0) particles.length = Math.min(particles.length, 40);

    if (s.plume) {
      const rx = cx + 62;
      ctx.strokeStyle = "rgba(248,250,252,0.7)";
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(rx, peakY);
      ctx.lineTo(rx, peakY - plumePx);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#f8fafc";
      ctx.font = `700 10.5px ${FONT}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const range = s.plume.minM === s.plume.maxM ? `${Math.round(s.plume.maxM)} m` : `${Math.round(s.plume.minM)}–${Math.round(s.plume.maxM)} m`;
      ctx.fillText(`asap ${range} dari puncak`, rx + 6, peakY - plumePx / 2);
    } else if (s.plumeNotSeen) {
      ctx.fillStyle = "rgba(226,232,240,0.9)";
      ctx.font = `600 10.5px ${FONT}`;
      ctx.textAlign = "center";
      ctx.fillText("Asap kawah tidak teramati", cx, peakY - 14);
    }

    if (s.weather === "rain") {
      ctx.strokeStyle = "rgba(186,230,253,0.5)";
      ctx.lineWidth = 1;
      for (const r of rain) {
        const y = (r.y + t * r.v) % BACKDROP_HEIGHT;
        ctx.beginPath();
        ctx.moveTo(r.x, y);
        ctx.lineTo(r.x - 4, y + 11);
        ctx.stroke();
      }
    }
    if (s.weather === "fog") {
      for (let b = 0; b < 3; b++) {
        const g = ctx.createLinearGradient(0, 0, BACKDROP_WIDTH, 0);
        const shift = (Math.sin(t * 0.2 + b) + 1) / 2;
        g.addColorStop(0, "rgba(226,232,240,0)");
        g.addColorStop(0.3 + shift * 0.2, "rgba(226,232,240,0.30)");
        g.addColorStop(1, "rgba(226,232,240,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, horizon - 90 + b * 28, 420, 34);
      }
    }

    if (s.windToward) {
      const wx = 296;
      const wy = 74;
      ctx.fillStyle = "rgba(8,13,24,0.7)";
      ctx.beginPath();
      ctx.arc(wx, wy, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(148,163,184,0.6)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#94a3b8";
      ctx.font = `700 8px ${FONT}`;
      ctx.textAlign = "center";
      ctx.fillText("U", wx, wy - 14);
      const angle = (s.windToward.bearing * Math.PI) / 180;
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(angle);
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(5.5, 3);
      ctx.lineTo(0, 0);
      ctx.lineTo(-5.5, 3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = "#e2e8f0";
      ctx.font = `600 9.5px ${FONT}`;
      ctx.fillText(`angin ke ${s.windToward.label}`, wx, wy + 33);
    }

    if (s.weather) {
      chip(ctx, WEATHER_LABEL[s.weather], 112, 12, "rgba(15,23,42,0.75)", "#e2e8f0", 9.5);
    }

    if (s.seismic) {
      const sx = 14;
      const sw = 262;
      const sy = BACKDROP_HEIGHT - 124;
      roundRect(ctx, sx, sy, sw, 40, 8);
      ctx.fillStyle = "rgba(8,13,24,0.72)";
      ctx.fill();
      const amp = s.seismic.total === 0 ? 0.8 : Math.min(15, 3.5 + 6 * Math.log10(1 + s.seismic.total));
      const burstRate = Math.min(6, s.seismic.total / 14);
      ctx.strokeStyle = s.seismic.total === 0 ? "#64748b" : "#4ade80";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      const scroll = t * (speaking ? 46 : 22);
      for (let x = 0; x <= sw - 120; x += 2) {
        const u = x + scroll;
        const burst = Math.max(0, Math.sin(u * 0.045 + Math.floor(u / 90) * 5)) ** 6 * burstRate * 2.2;
        const noise = Math.sin(u * 0.9) * 0.45 + Math.sin(u * 0.31 + 1.7) * 0.35 + Math.sin(u * 2.3) * 0.2;
        const y = sy + 20 + noise * amp * 0.35 + Math.sin(u * 0.6) * burst * amp * 0.6;
        if (x === 0) ctx.moveTo(sx + 8 + x, y);
        else ctx.lineTo(sx + 8 + x, y);
      }
      ctx.stroke();
      ctx.fillStyle = "#e2e8f0";
      ctx.font = `700 10.5px ${FONT}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const heading = s.seismic.total === 0 ? "Kegempaan vulkanik: nihil" : `${s.seismic.total} gempa vulkanik`;
      ctx.fillText(heading, sx + sw - 108, sy + 14);
      ctx.fillStyle = "#94a3b8";
      ctx.font = `500 9px ${FONT}`;
      const top1 = s.seismic.kinds[0];
      ctx.fillText(top1 ? ellipsize(ctx, `terbanyak: ${top1.label}`, 100) : "laporan terakhir", sx + sw - 108, sy + 28);
    }

    lowerThird(ctx, {
      badge: `LV ${s.level}`,
      badgeBg: s.color,
      badgeFg: s.level === 2 ? "#141920" : "#ffffff",
      title: s.title,
      subtitle: `${s.levelLabel} • ${s.place}`,
      foot: `MAGMA Indonesia, PVMBG${s.reportDate ? ` • laporan ${s.reportDate}` : ""}`,
    });
  }

  function drawQuake(ctx: CanvasRenderingContext2D, s: EarthquakeScene, t: number) {
    const bg = ctx.createLinearGradient(0, 0, 0, BACKDROP_HEIGHT);
    bg.addColorStop(0, "#0b1220");
    bg.addColorStop(1, "#16233a");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, BACKDROP_WIDTH, BACKDROP_HEIGHT);
    ctx.strokeStyle = "rgba(100,116,139,0.18)";
    ctx.lineWidth = 1;
    for (let x = 0; x < 420; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, BACKDROP_HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y < BACKDROP_HEIGHT; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(420, y);
      ctx.stroke();
    }

    const mag = s.magnitude ?? 4;
    const hue = mag >= 6 ? "#ef4444" : mag >= 5 ? "#f97316" : mag >= 4 ? "#facc15" : "#38bdf8";
    const ex = 150;
    const ey = 172;
    const speed = 38 + mag * 9;
    const maxR = 40 + mag * 14;
    for (let i = 0; i < 4; i++) {
      const phase = ((t * speed + (i * maxR) / 4) % maxR) / maxR;
      ctx.strokeStyle = hue;
      ctx.globalAlpha = (1 - phase) * 0.8;
      ctx.lineWidth = 2.4 * (1 - phase) + 0.6;
      ctx.beginPath();
      ctx.arc(ex, ey, 8 + phase * maxR, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(ex, ey, 6 + Math.sin(t * 6) * 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hue;
    ctx.beginPath();
    ctx.arc(ex, ey, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#cbd5e1";
    ctx.font = `600 9.5px ${FONT}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("episentrum", ex + 12, ey + 13);

    ctx.fillStyle = "#f8fafc";
    ctx.font = `800 46px ${FONT}`;
    ctx.fillText(s.magnitude === null ? "M ?" : `M ${s.magnitude.toFixed(1)}`, 18, 70);
    ctx.fillStyle = "#94a3b8";
    ctx.font = `600 11px ${FONT}`;
    ctx.fillText("MAGNITUDO", 20, 102);

    const dx = 372;
    const top = 52;
    const bottom = 262;
    ctx.strokeStyle = "rgba(148,163,184,0.6)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(dx, top);
    ctx.lineTo(dx, bottom);
    ctx.stroke();
    ctx.fillStyle = "#94a3b8";
    ctx.font = `500 9px ${FONT}`;
    ctx.textAlign = "right";
    ctx.fillText("permukaan", dx - 8, top);
    ctx.fillText("100 km", dx - 8, bottom);
    if (s.depthKm !== null) {
      const depthY = top + (Math.min(100, s.depthKm) / 100) * (bottom - top);
      ctx.fillStyle = hue;
      ctx.beginPath();
      ctx.arc(dx, depthY, 6 + Math.sin(t * 5) * 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.font = `700 11px ${FONT}`;
      ctx.fillText(`${s.depthKm} km`, dx - 12, depthY + 1);
    }
    ctx.textAlign = "left";

    if (s.tsunami !== null) {
      chip(ctx, s.tsunami ? "Berpotensi tsunami" : "Tidak berpotensi tsunami", 18, 120, s.tsunami ? "#dc2626" : "rgba(21,128,61,0.85)", "#ffffff", 10);
    }

    lowerThird(ctx, {
      badge: "GEMPA",
      badgeBg: hue,
      badgeFg: "#141920",
      title: s.title,
      subtitle: s.place || "Lokasi belum tercantum",
      foot: `${s.when ? s.when + " WIB • " : ""}Sumber: MAGMA/BMKG`,
    });
  }

  function drawRoute(ctx: CanvasRenderingContext2D, s: RouteScene, t: number) {
    const bg = ctx.createLinearGradient(0, 0, 420, BACKDROP_HEIGHT);
    bg.addColorStop(0, "#0f1f33");
    bg.addColorStop(1, "#13202d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, BACKDROP_WIDTH, BACKDROP_HEIGHT);
    ctx.strokeStyle = "rgba(100,116,139,0.2)";
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 40 + i * 30);
      ctx.bezierCurveTo(120, 20 + i * 34, 260, 80 + i * 22, 420, 30 + i * 30);
      ctx.stroke();
    }
    const pts: [number, number][] = [[40, 190], [110, 150], [190, 170], [260, 110], [340, 90]];
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#16a34a";
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    ctx.setLineDash([2, 10]);
    ctx.lineWidth = 3;
    ctx.lineDashOffset = -t * 30;
    ctx.strokeStyle = "#bbf7d0";
    ctx.stroke();
    ctx.setLineDash([]);
    const seg = (t * 0.25) % 1;
    const idx = Math.min(pts.length - 2, Math.floor(seg * (pts.length - 1)));
    const local = seg * (pts.length - 1) - idx;
    const mx = pts[idx][0] + (pts[idx + 1][0] - pts[idx][0]) * local;
    const my = pts[idx][1] + (pts[idx + 1][1] - pts[idx][1]) * local;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(mx, my, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(pts[0][0], pts[0][1], 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#15803d";
    ctx.beginPath();
    ctx.arc(pts[pts.length - 1][0], pts[pts.length - 1][1], 8, 0, Math.PI * 2);
    ctx.fill();
    chip(ctx, "SIMULASI RUTE", 14, 38, "#15803d", "#ffffff", 10);
    lowerThird(ctx, {
      badge: s.minutes !== null ? `${s.minutes}'` : "RUTE",
      badgeBg: "#15803d",
      badgeFg: "#ffffff",
      title: s.title,
      subtitle: `${s.from} → ${s.to}${s.distanceKm !== null ? ` • ${s.distanceKm} km` : ""}`,
      foot: "Simulasi, bukan rute resmi",
    });
  }

  function drawInfo(ctx: CanvasRenderingContext2D, s: InfoScene, t: number) {
    const bg = ctx.createLinearGradient(0, 0, 0, BACKDROP_HEIGHT);
    bg.addColorStop(0, "#111827");
    bg.addColorStop(1, "#1e293b");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, BACKDROP_WIDTH, BACKDROP_HEIGHT);
    ctx.strokeStyle = "rgba(56,189,248,0.55)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let x = 0; x <= 420; x += 3) {
      const y = 150 + Math.sin(x * 0.04 + t * 2) * 18 * Math.sin(x * 0.01 + t * 0.4);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    lowerThird(ctx, {
      badge: "INFO",
      badgeBg: "#1d4ed8",
      badgeFg: "#ffffff",
      title: s.title,
      subtitle: s.place,
      foot: "SuaraBumi merupakan data rekomendasi saja",
    });
  }

  return {
    draw(ctx, scene, t, speaking) {
      const dt = Math.min(0.1, Math.max(0, t - lastT));
      lastT = t;
      ctx.save();
      ctx.clearRect(0, 0, BACKDROP_WIDTH, BACKDROP_HEIGHT);
      ctx.textBaseline = "middle";
      if (!scene) {
        drawInfo(ctx, { kind: "info", mood: "calm", title: "SuaraBumi", place: "Siaran berita kebencanaan" }, t);
      } else if (scene.kind === "volcano") {
        drawVolcano(ctx, scene, t, dt, speaking);
      } else if (scene.kind === "earthquake") {
        drawQuake(ctx, scene, t);
      } else if (scene.kind === "route") {
        drawRoute(ctx, scene, t);
      } else {
        drawInfo(ctx, scene, t);
      }
      illustrationTag(ctx);
      const vignette = ctx.createLinearGradient(330, 0, BACKDROP_WIDTH, 0);
      vignette.addColorStop(0, "rgba(10,15,26,0)");
      vignette.addColorStop(0.5, "rgba(10,15,26,0.55)");
      vignette.addColorStop(1, "rgba(10,15,26,0.9)");
      ctx.fillStyle = vignette;
      ctx.fillRect(330, 0, BACKDROP_WIDTH - 330, BACKDROP_HEIGHT);
      ctx.restore();
    },
  };
}
