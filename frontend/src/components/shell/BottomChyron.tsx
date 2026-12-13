"use client";

import { Radio } from "lucide-react";
import { useMagmaCapFeedQuery } from "@/hooks/useDisasterQueries";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";

export default function BottomChyron() {
  const { data: magmaFeed } = useMagmaCapFeedQuery();
  const activeSimulation = useSuaraBumiStore((s) => s.activeSimulation);
  const latestMagmaEntry = magmaFeed?.data.entries[0];
  const magmaTimestamp = latestMagmaEntry?.updated_at ?? magmaFeed?.data.updated_at;
  const magmaTimeWib = magmaTimestamp
    ? new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Jakarta",
      }).format(new Date(magmaTimestamp))
    : null;

  return (
    <footer
      aria-label="Buletin informasi bencana SuaraBumi"
      className="h-[52px] shrink-0 bg-[#141920] text-[#f4f6f8] border-t-2 border-[#c2410c] px-3 sm:px-5 flex items-center justify-between gap-3 z-30"
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#dc2626] text-white text-xs font-extrabold tracking-wide uppercase shrink-0">
          <Radio className="w-3.5 h-3.5" />
          {activeSimulation ? "SIMULASI AKTIF" : magmaFeed?.stale ? "DATA LAMA" : latestMagmaEntry ? "FEED MAGMA" : "MAGMA OFFLINE"}
        </span>
        <p className="text-xs text-slate-100 truncate font-medium">
          {activeSimulation?.kind === "earthquake" ? (
            <>
              <strong className="font-mono-tabular text-orange-300 mr-1.5">
                Simulasi Guncangan & inaRISK:
              </strong>
              Klik wilayah berwarna (Merah / Oranye / Kuning / Hijau) di peta untuk melihat detail dampak kabupaten.
            </>
          ) : latestMagmaEntry ? (
            <>
              <strong className="font-mono-tabular text-orange-300 mr-1.5">
                {magmaFeed.stale ? "Arsip MAGMA Indonesia, PVMBG" : "MAGMA Indonesia, PVMBG"} {magmaTimeWib ? `• ${magmaTimeWib}` : ""}:
              </strong>
              {latestMagmaEntry.title} • {magmaFeed.disclaimer}
            </>
          ) : (
            <>
              <strong className="font-mono-tabular text-orange-300 mr-1.5">
                MAGMA Indonesia, PVMBG:
              </strong>
              Feed laporan resmi belum tersedia saat ini.
            </>
          )}
        </p>
      </div>

      <span className="hidden sm:inline text-[10px] text-slate-400">Data rekomendasi saja • bukan kanal peringatan resmi</span>
    </footer>
  );
}
