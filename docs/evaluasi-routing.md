# Evaluasi Rute Pascagempa Berbasis Risiko (Simulasi)

Fitur ini adalah **simulasi**. Ia bukan rute resmi dan tidak menjamin keselamatan. Antarmuka dan API selalu memberi label "SIMULASI" sesuai `AGENTS.md` bagian 4.

## Apa yang dihitung

Graf jalan OpenStreetMap (area Cianjur, 215.889 ruas, ODbL) disimpan di PostGIS. Setiap ruas diberi nilai MMI dari ShakeMap USGS gempa Cianjur 21 November 2022 (event `us7000ir9t`, M 5,6) dengan mencari titik grid terdekat dari titik tengah ruas (pencarian KNN PostGIS).

Biaya satu ruas pada algoritma Dijkstra:

```
biaya = panjang_m × faktor_jalan × (1 + β × kerawanan)
kerawanan = clamp((MMI − 6) / (9 − 6), 0, 1)
```

- **Panjang**: jarak tempuh ruas.
- **Faktor jalan**: 0,8 (jalan utama) sampai 1,8 (jalan setapak/track), dikali 1,3 untuk jembatan atau terowongan karena sensitif terhadap guncangan kuat.
- **Kerawanan**: MMI VI adalah awal kerusakan ringan pada skala MMI, sehingga ruas dengan MMI di bawahnya dianggap tanpa kerawanan. MMI IX adalah batas atas.
- **β**: bobot penghindaran risiko. β = 0 sama dengan rute terpendek memakai faktor jalan saja.

Pembanding adalah **Shortest Path**: Dijkstra dengan biaya = panjang saja, di graf yang sama. Kode: `backend/routing/risk.py`, penyimpanan PostGIS: `backend/routing/risk_store.py`, evaluasi: `backend/routing/evaluate_risk.py`.

## Metode evaluasi

- 120 pasangan asal-tujuan acak (seed 2026), jarak lurus 5–25 km, dengan 116 pasangan terhubung di graf kendaraan.
- Untuk tiap pasangan dihitung rute terpendek dan rute berbasis risiko pada β = 5, 15, 30, 60.
- **Indeks paparan** = Σ(panjang ruas × kerawanan) / panjang rute, dengan rentang 0 sampai 1. Pengurangan paparan dihitung relatif terhadap rute terpendek.

## Hasil (Cianjur, USGS ShakeMap us7000ir9t)

| β | Median pengurangan paparan | Rata-rata pengurangan paparan | Pasangan yang membaik | Median tambahan jarak | Rata-rata km di MMI ≥ VII yang berkurang |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 5 | 4,8% | 30,9% | 58% | 2,8% | 3,6 km |
| **15 (bawaan)** | **58,9%** | **44,1%** | **69%** | **14,3%** | **5,4 km** |
| 30 | 68,9% | 51,0% | 76% | 39,3% | 5,8 km |
| 60 | 71,2% | 55,0% | 81% | 52,5% | 6,0 km |

Data mentah: `ai/artifacts/routing_eval.json`.

Bacaan hasilnya: dengan β = 15, rute berbasis risiko menurunkan paparan kerawanan sekitar setengahnya pada median, dengan tambahan jarak sekitar 14%. Menaikkan β memberi keuntungan yang makin kecil dengan harga jarak yang makin besar.

## Keterbatasan yang perlu disebut saat demo

1. **Pengukuran memakai peta MMI yang sama dengan yang dioptimalkan.** Ini perbandingan antar-metode, bukan validasi independen terhadap kerusakan jalan yang sesungguhnya. Belum ada data kerusakan jalan Cianjur 2022 yang dipakai.
2. **Pada 31% pasangan titik rute tidak membaik**, umumnya karena hanya ada satu jalan di antara kedua titik (daerah pegunungan).
3. **Jumlah jembatan dan terowongan rata-rata bertambah** (sekitar 1,3 per rute pada β = 15), karena jalan memutar sering memakai jembatan. Penalti struktur 1,3× dalam biaya tidak cukup untuk mencegahnya. Ini perlu diperbaiki jika jembatan dianggap berisiko tinggi.
4. **Faktor jalan saja tidak mengurangi paparan.** Pada β = 0 (hanya faktor jalan, 77 pasangan) median pengurangan paparan 0% dan rata-rata justru −17,7%, artinya paparan naik karena rute memilih jalan utama yang kebetulan berada di zona guncangan kuat. Penurunan paparan pada tabel di atas berasal dari bobot kerawanan β.
5. Faktor jalan, penalti struktur, serta batas MMI VI–IX adalah asumsi rekayasa, belum dikalibrasi terhadap data lapangan.
6. Kondisi jalan sesudah gempa (longsor, jalan putus, kemacetan) tidak dipantau. Rute dibuat dari data historis, bukan dari kejadian saat ini.
7. Data jalan OSM bisa tidak lengkap atau usang. Snap titik ke jaringan dibatasi 400 m.

## Cara menjalankan ulang

```bash
cd backend
./.venv/Scripts/python -m routing.risk_store import-area  --area cianjur --osm ../data/datasets/osm-cianjur/osm_cianjur_highways.osm --version "OpenStreetMap via Overpass API, <tanggal> (ODbL)"
./.venv/Scripts/python -m routing.risk_store import-event --event us7000ir9t --grid ../data/datasets/usgs-shakemap-cianjur-2022/grid.xml --source-url https://earthquake.usgs.gov/earthquakes/eventpage/us7000ir9t
./.venv/Scripts/python -m routing.risk_store hazard       --area cianjur --event us7000ir9t
./.venv/Scripts/python -m routing.evaluate_risk           --area cianjur --event us7000ir9t --pairs 120
```

API: `GET /api/routing/risk-demo/scenarios` dan `POST /api/routing/risk-demo`. Antarmuka: tab "Rute Simulasi".

### Mode keluar zona (simulasi)

`POST /api/routing/risk-demo` dengan `route_kind: "exit"` (tanpa `destination`) mencari jalan terpendek dari titik asal di zona guncangan kuat (MMI >= `hazard_threshold_mmi`, bawaan 7) ke batas pertama zona berintensitas lebih rendah. Hanya ruas dengan MMI terklasifikasi yang dipakai; jika asal tidak berada di dalam zona atau tidak ada jalan terklasifikasi, hasilnya kosong. Titik batas dapat dibuka di OpenStreetMap (gratis, tanpa kunci API). Hasil ini **SIMULASI** berdasarkan skenario gempa Cianjur 2022 dan bukan rute evakuasi resmi atau jaminan aman.

Sumber data: OpenStreetMap contributors (ODbL 1.0) dan USGS ShakeMap. Rincian unduhan: [data/datasets/MANIFEST.md](../data/datasets/MANIFEST.md).
