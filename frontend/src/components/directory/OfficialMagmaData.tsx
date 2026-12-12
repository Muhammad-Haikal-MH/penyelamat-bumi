"use client";

import {
  useMagmaAviationQuery,
  useMagmaEarthquakesQuery,
  useMagmaEruptionsQuery,
  useMagmaReportsQuery,
  useMagmaStatusLevelsQuery,
  useMagmaVolcanoesQuery,
} from "@/hooks/useDisasterQueries";
import type { MagmaEnvelope } from "@/services/magma";

type Section = "updates" | "volcanoes" | "earthquakes";

function timeWib(value?: string | null) {
  if (!value || Number.isNaN(Date.parse(value))) return "waktu tidak tersedia";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

function SourceLine({ result }: { result: MagmaEnvelope<unknown> }) {
  return (
    <p className="text-xs text-slate-600">
      {result.source} • Diambil {timeWib(result.fetched_at)} • {result.stale ? "Cache lama, bukan data terkini" : "Cache aktif"} • {result.disclaimer}
    </p>
  );
}

export default function OfficialMagmaData({ section }: { section: Section }) {
  const volcanoes = useMagmaVolcanoesQuery(section === "volcanoes");
  const statusLevels = useMagmaStatusLevelsQuery(section === "volcanoes");
  const reports = useMagmaReportsQuery(section === "volcanoes");
  const eruptions = useMagmaEruptionsQuery(section === "updates");
  const aviation = useMagmaAviationQuery(section === "updates");
  const earthquakes = useMagmaEarthquakesQuery(section === "earthquakes");

  const hasData = section === "volcanoes"
    ? Boolean(volcanoes.data || reports.data || statusLevels.data)
    : section === "earthquakes"
      ? Boolean(earthquakes.data)
      : Boolean(eruptions.data || aviation.data);
  const loading = section === "volcanoes"
    ? volcanoes.isPending || reports.isPending || statusLevels.isPending
    : section === "earthquakes"
      ? earthquakes.isPending
      : eruptions.isPending || aviation.isPending;

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
      <h2 className="text-sm font-extrabold text-[#141920]">Data resmi MAGMA Indonesia, PVMBG</h2>
      {!hasData && (
        <p className="text-sm text-slate-600">
          {loading ? "Memuat laporan resmi…" : "Laporan resmi belum tersedia. Data demo di bawah bukan laporan MAGMA terkini."}
        </p>
      )}

      {section === "volcanoes" && statusLevels.data && Array.isArray(statusLevels.data.data.latest) && (
        <div className="space-y-2">
          <SourceLine result={statusLevels.data} />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {statusLevels.data.data.latest.map((item) => (
              <div key={item.level} className="rounded-xl bg-[#f4f6f8] p-3 text-xs">
                <p className="font-extrabold">{item.status}</p>
                <p>{item.jumlah} gunung api</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === "volcanoes" && volcanoes.data && Array.isArray(volcanoes.data.data) && (
        <div className="space-y-2">
          <SourceLine result={volcanoes.data} />
          <p className="text-xs font-bold text-slate-700">{volcanoes.data.data.length} gunung api dalam daftar resmi. Menampilkan 8 level tertinggi.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[...volcanoes.data.data].sort((a, b) => b.ga_status - a.ga_status).slice(0, 8).map((v) => {
              const report = reports.data?.data.find((r) => r.gunung_api.code === v.ga_code);
              return (
                <div key={v.ga_code} className="rounded-xl bg-[#f4f6f8] p-3 text-xs space-y-1">
                  <p className="font-extrabold">{v.ga_nama_gapi} • Level {v.ga_status}</p>
                  <p>{v.ga_prov_gapi} • {v.ga_lat_gapi}, {v.ga_lon_gapi}</p>
                  <p>Level berlaku sejak: {v.since?.date ?? "tidak tersedia"}</p>
                  {report?.laporan_terakhir.rekomendasi && (
                    <details><summary className="font-bold cursor-pointer">Rekomendasi resmi ({report.laporan_terakhir.tanggal ?? "tanpa tanggal"})</summary><p className="mt-1 whitespace-pre-line">{report.laporan_terakhir.rekomendasi}</p></details>
                  )}
                  {Array.isArray(report?.laporan_terakhir.gempa?.deskripsi) && report.laporan_terakhir.gempa.deskripsi.length > 0 && (
                    <details><summary className="font-bold cursor-pointer">Aktivitas kegempaan vulkanik ({report.laporan_terakhir.tanggal ?? "tanpa tanggal"})</summary><ul className="mt-1 list-disc pl-4">{report.laporan_terakhir.gempa.deskripsi.map((line, index) => <li key={index}>{line}</li>)}</ul></details>
                  )}
                </div>
              );
            })}
          </div>
          {reports.data && <SourceLine result={reports.data} />}
        </div>
      )}

      {section === "earthquakes" && earthquakes.data && Array.isArray(earthquakes.data.data.data) && (
        <div className="space-y-2">
          <SourceLine result={earthquakes.data} />
          <p className="text-xs text-slate-600">Kajian gempa yang diterbitkan PVMBG; bukan katalog semua kejadian gempa.</p>
          {earthquakes.data.data.data.slice(0, 5).map((q) => (
            <div key={q.id} className="rounded-xl bg-[#f4f6f8] p-3 text-xs">
              <p className="font-extrabold">{q.judul}</p>
              <p>{q.local_datetime ? `${q.local_datetime} WIB` : "Waktu tidak tersedia"} • M {q.magnitude ?? "—"} • Kedalaman {q.kedalaman ?? "—"} km</p>
              <p>Koordinat: {q.latitude ?? "—"}, {q.longitude ?? "—"} • Potensi tsunami: {q.berpotensi_tsunami ? "Ya" : "Tidak dilaporkan"}</p>
            </div>
          ))}
        </div>
      )}

      {section === "updates" && eruptions.data && Array.isArray(eruptions.data.data.data) && (
        <div className="space-y-2">
          <h3 className="text-xs font-extrabold">Laporan erupsi terbaru</h3>
          <SourceLine result={eruptions.data} />
          {eruptions.data.data.data.slice(0, 3).map((e) => (
            <div key={e.id} className="rounded-xl bg-[#f4f6f8] p-3 text-xs">
              <p className="font-extrabold">{e.nama_gunung_api} • {e.tingkat_aktivitas ?? "Level tidak tersedia"}</p>
              <p>{timeWib(e.iso_datetime)}</p>
              {e.rekomendasi && <p className="mt-1 whitespace-pre-line">Rekomendasi resmi: {e.rekomendasi}</p>}
            </div>
          ))}
        </div>
      )}

      {section === "updates" && aviation.data && Array.isArray(aviation.data.data.data) && (
        <div className="space-y-2">
          <h3 className="text-xs font-extrabold">VONA penerbangan terbaru</h3>
          <SourceLine result={aviation.data} />
          {aviation.data.data.data.slice(0, 3).map((v) => (
            <div key={v.uuid} className="rounded-xl bg-[#f4f6f8] p-3 text-xs">
              <p className="font-extrabold">{v.volcano} • Kode penerbangan {v.cu_code ?? "tidak tersedia"}</p>
              <p>{timeWib(v.issued_utc)} • Kolom abu {v.vch_summit ?? "—"} m di atas puncak / {v.vch_asl ?? "—"} m dpl</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
