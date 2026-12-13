"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarClock } from "lucide-react";
import { dailyHabitNote, friendlyForecastError, HOW_TO_READ_PROBABILITY, OUTLOOK_GLOSSARY, percentText, probabilityWord, type OutlookKind } from "@/lib/forecastExplain";
import { getEruptionOutlook, type EruptionTarget } from "@/services/simulations";

function formatDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long" });
}

function Target({ kind, target }: { kind: OutlookKind; target: EruptionTarget }) {
  const info = OUTLOOK_GLOSSARY[kind];
  if (!target.covered) {
    return (
      <div className="rounded-lg bg-slate-50 p-2.5 space-y-0.5">
        <p className="text-xs font-bold text-slate-800">{info.title}</p>
        <p className="text-[11px] text-slate-600">Perkiraan belum dihitung untuk gunung api ini karena catatan kejadian yang dimiliki terlalu sedikit untuk dipelajari model.</p>
      </div>
    );
  }
  const rows = target.horizons ?? [];
  const habit = dailyHabitNote(kind, target.historical_rate_per_day);
  return (
    <div className="rounded-lg bg-slate-50 p-2.5 space-y-2">
      <div>
        <p className="text-xs font-bold text-slate-800">{info.title}</p>
        <p className="text-[11px] text-slate-600">{info.meaning}</p>
      </div>
      <ul className="space-y-1.5" aria-label={`Peluang ${info.title}`}>
        {rows.map((row) => {
          const word = row.probability === null ? null : probabilityWord(row.probability);
          return (
            <li key={row.days} className="text-[11px] text-slate-700">
              <div className="flex items-baseline justify-between gap-2">
                <span>Dalam <strong>{row.days} hari</strong> <span className="text-slate-500">(sampai {formatDate(row.until)})</span></span>
                {word && row.probability !== null ? (
                  <span className="font-extrabold text-[#141920] text-right">{word.label} · {percentText(row.probability)}</span>
                ) : (
                  <span className="font-semibold text-slate-500 text-right">tidak ditampilkan</span>
                )}
              </div>
              {word && row.probability !== null ? (
                <>
                  <div className="mt-1 h-2 rounded-full bg-slate-200 overflow-hidden" role="img" aria-label={`${word.outOfTen} kemungkinan`}>
                    <div className="h-full rounded-full bg-slate-700" style={{ width: `${Math.max(2, row.probability * 100)}%` }} />
                  </div>
                  <p className="mt-0.5 text-slate-500">{word.outOfTen} kemungkinan</p>
                </>
              ) : (
                <p className="mt-0.5 text-slate-500">Model belum cukup andal untuk rentang waktu ini, jadi angkanya tidak ditampilkan.</p>
              )}
            </li>
          );
        })}
      </ul>
      {target.window50 ? (
        target.window50.from_date === target.window50.to_date ? (
          <p className="text-[11px] text-slate-700">
            Kemungkinannya sudah lebih dari separuh sejak hari pertama perkiraan (<strong>{formatDate(target.window50.from_date)}</strong>).
          </p>
        ) : (
          <p className="text-[11px] text-slate-700">
            Kemungkinannya baru melewati separuh sekitar <strong>{formatDate(target.window50.from_date)}</strong> sampai <strong>{formatDate(target.window50.to_date)}</strong>. Ini rentang waktu, bukan tanggal pasti.
          </p>
        )
      ) : (
        <p className="text-[11px] text-slate-700">Dalam jangka yang bisa dinilai model, kemungkinannya belum mencapai separuh.</p>
      )}
      {habit && <p className="text-[11px] text-slate-700 bg-white rounded-md p-2 border border-slate-200">{habit}</p>}
    </div>
  );
}

export default function EruptionOutlookCard({ code }: { code: string }) {
  const { data, error, isLoading } = useQuery({
    queryKey: ["suarabumi", "eruption-outlook", code],
    queryFn: () => getEruptionOutlook(code),
    networkMode: "always",
    staleTime: 10 * 60 * 1000,
    refetchOnReconnect: "always",
    retry: false,
  });

  return (
    <section data-testid="eruption-outlook-card" className="bg-white rounded-xl p-3.5 space-y-2.5 border border-slate-200">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#141920]">
          <CalendarClock className="w-3.5 h-3.5 text-[#c2410c]" aria-hidden />
          Seberapa Mungkin Terjadi Letusan?
        </span>
        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">Eksperimen</span>
      </div>
      <p className="text-[11px] text-slate-600 leading-relaxed">
        Perkiraan statistik dari pola gempa gunung ini beberapa hari terakhir dibandingkan kejadian di masa lalu. Bukan tanggal pasti dan bukan peringatan resmi.
      </p>
      {isLoading && <p className="text-xs text-slate-600">Menghitung dari arsip laporan harian MAGMA…</p>}
      {error && (
        <p role="status" className="text-xs text-amber-900 bg-amber-50 rounded-lg p-2.5">
          {friendlyForecastError((error as Error).message)} Data resmi MAGMA tetap berlaku.
        </p>
      )}
      {data && (
        <>
          <Target kind="erupsi" target={data.targets.erupsi} />
          <Target kind="awan_panas" target={data.targets.awan_panas} />
          <div className="rounded-lg bg-slate-50 p-2.5 space-y-0.5">
            <p className="text-xs font-bold text-slate-800">Lahar (banjir lumpur dan batu dari gunung)</p>
            <p className="text-[11px] text-slate-600">
              {data.lahar.material_available
                ? `Dalam 30 hari terakhir tercatat ${data.lahar.eruptive_days_30} hari erupsi atau awan panas dan ${data.lahar.avalanche_days_30} hari guguran. Material lepas itu bisa terbawa lahar saat hujan deras, jadi waspadai sungai yang berhulu di gunung ini.`
                : "Dalam 30 hari terakhir tidak tercatat erupsi, awan panas, atau guguran. Lahar tetap perlu diwaspadai bila ada endapan lama dan hujan deras."}{" "}
              Ini peringatan umum, bukan perkiraan waktu.
            </p>
          </div>
          <details className="text-xs text-slate-700">
            <summary className="cursor-pointer font-bold">Cara membaca angka ini</summary>
            <ul className="mt-1.5 list-disc pl-4 space-y-1 leading-relaxed">
              <li>{HOW_TO_READ_PROBABILITY}</li>
              {data.notes.map((note) => <li key={note}>{note}</li>)}
              <li>Angka hanya ditampilkan untuk rentang waktu yang pada pengujian terbukti lebih baik daripada sekadar melihat seberapa sering gunung ini biasanya meletus.</li>
            </ul>
          </details>
          <p className="text-[11px] text-amber-900 bg-amber-50 rounded-lg p-2 leading-relaxed">
            Ini perkiraan eksperimen, bukan status atau peringatan resmi. Status resmi hanya dari MAGMA Indonesia, PVMBG.
          </p>
          <p className="text-[11px] text-slate-500">{data.source}. Data per {data.as_of_day}. {data.disclaimer}</p>
        </>
      )}
    </section>
  );
}
