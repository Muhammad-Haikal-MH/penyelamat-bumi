"use client";
import { useEffect, useState } from "react";
import { getExitZones, requestExitRoute, type ExitResult, type ExitZone } from "@/services/exitRoute";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";

export default function LiveExitRoutePanel() {
  const [zones,setZones]=useState<ExitZone[]>([]);
  const [result,setResult]=useState<ExitResult|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const setLiveExitRoute=useSuaraBumiStore((s)=>s.setLiveExitRoute);
  useEffect(()=>()=>setLiveExitRoute(null),[setLiveExitRoute]);
  useEffect(()=>{let live=true; getExitZones().then((z)=>live&&setZones(z)).catch(()=>live&&setError("Data zona resmi belum tersedia.")); return ()=>{live=false};},[]);
  async function findRoute(zoneId:string) {
    setBusy(true); setError(""); setResult(null);
    if (!navigator.geolocation) {setError("Perangkat ini tidak menyediakan lokasi GPS.");setBusy(false);return;}
    navigator.geolocation.getCurrentPosition(async (position)=>{
      try {const route=await requestExitRoute(position.coords.latitude,position.coords.longitude,zoneId);setResult(route);setLiveExitRoute(route);}
      catch {setError("Permintaan jalur gagal. Coba lagi saat koneksi tersedia.");}
      finally {setBusy(false);}
    },()=>{setError("Izin atau sinyal GPS belum tersedia.");setBusy(false);},{enableHighAccuracy:true,timeout:15000,maximumAge:0});
  }
  return <section data-testid="live-exit-route-panel" className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
    <h3 className="text-sm font-extrabold">Jalur keluar zona bahaya terpetakan</h3>
    <p className="text-xs text-slate-600">Panduan jalan kaki menuju batas luar zona terpetakan. Titik keluar zona terpetakan bukan tempat berhenti atau jaminan aman.</p>
    {!zones.length ? <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">Belum ada cakupan zona resmi aktif untuk rute live.</p> : zones.map((zone)=><button key={zone.id} disabled={busy} onClick={()=>findRoute(zone.id)} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white">{busy?"Mencari jalur…":"Cari jalur keluar zona"} · {zone.label}</button>)}
    {error&&<p role="status" className="text-xs text-amber-800">{error}</p>}
    {result&&<div role="status" className="space-y-1 text-xs"><p>{result.status==="route"?"Jalur keluar tersedia.":result.status==="outside_zone"?"Lokasi sudah di luar zona terpetakan.":"Jalur live belum tersedia untuk data ini."}</p><p>{result.source} · {result.official_information_at??"waktu informasi tidak tersedia"}</p><p>{result.disclaimer}</p></div>}
  </section>;
}
