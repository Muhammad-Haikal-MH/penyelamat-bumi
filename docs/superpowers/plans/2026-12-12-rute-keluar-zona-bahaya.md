# Rute Keluar Zona Bahaya Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menyediakan panduan jalan kaki dari lokasi pengguna ke titik keluar dari zona erupsi resmi yang terpetakan, dan menyiapkan mesin yang sama untuk ancaman tsunami terpetakan.

**Architecture:** FastAPI menyimpan katalog zona bahaya resmi dan graf jalan OSM per wilayah. Mesin pencari rute mencari simpul jalan pertama di luar zona dengan meminimalkan panjang lintasan terpapar, kemudian waktu/jarak. Frontend memisahkan rute live dari simulasi dan hanya menampilkan rute bila sumber serta cakupan data memenuhi syarat.

**Tech Stack:** Python/FastAPI/HTTPX, geometri spasial Python, graf jalan OSM, Next.js/TypeScript, TanStack Query, Zustand, MapLibre GL JS.

**Spec:** `docs/superpowers/specs/2026-12-12-rute-keluar-zona-bahaya-design.md`

## Global Constraints

- Label rute live: **Jalur keluar zona bahaya terpetakan**; label tujuan: **Titik keluar zona terpetakan**. Jangan memakai **Rute Aman** atau **Posko Aman** pada hasil live.
- Rute live tidak memakai `frontend/src/data/mockGeohazard.ts` ataupun `buildScenarioFromCoords` sebagai sumber bahaya, tujuan, atau geometri jalan.
- Mode awal adalah jalan kaki; sumber dan waktu pembaruan zona serta graf jalan selalu ditampilkan.
- Gempa tanpa ancaman lanjutan terpetakan tidak menghasilkan rute keluar radius episentrum/ShakeMap.
- Saat data kurang, kedaluwarsa, atau tak ada jalur, respons dan UI gagal tertutup: jelaskan alasan, jangan menggambar rute live.
- Koordinat GPS dikirim dalam body `POST` ke backend sendiri; jangan simpan dalam log aplikasi atau cache rute.

## Review Focus

1. Koordinat GPS di laut atau jauh dari jalan: jangan paksa snap ke jalan yang tidak masuk akal; kembalikan `location_unreachable`.
2. Pengguna sudah di luar zona: kembalikan `outside_zone`, tanpa rute evakuasi.
3. Poligon berlubang atau MultiPolygon: pengujian inside/outside dan ruas yang melintasi batas tetap benar.
4. Graf jalan terputus atau semua jalan keluar tertutup: kembalikan `no_route`, bukan jalur lurus.
5. Zona/graf stale atau laporan ancaman tidak aktif: kembalikan `data_unavailable`, jangan menampilkan hasil lama sebagai rute saat ini.

---

### Task 1: Katalog zona bahaya yang dapat diaudit

**Files:**
- Create: `backend/routing/hazards.py`
- Create: `backend/routing/models.py`
- Create: `backend/data/routing/README.md`
- Test: `backend/tests/test_routing_hazards.py`

**Interfaces:**
- Produces: `HazardZone` (id, kind, volcano_code/incident_id, geometry, source, source_url, valid_from, valid_until, reviewed_at, clearance_m), `load_hazard_zone(zone_id: str, now: datetime) -> HazardZone | None`, dan `hazard_status(zone: HazardZone, now: datetime) -> str`.
- Paket data resmi disimpan sebagai GeoJSON + metadata versi di `backend/data/routing/`; loader menolak geometri selain Polygon/MultiPolygon dan metadata sumber yang kosong. Pilih wilayah percontohan hanya setelah poligon resmi terbaru diverifikasi; dokumenkan sumber dan tanggalnya di README data.

- [ ] **Step 1: Tulis tes gagal** untuk poligon valid, MultiPolygon, metadata kosong, waktu kedaluwarsa, dan koordinat yang berada di lubang poligon. Tes menegaskan data demo tidak lolos sebagai sumber resmi.
- [ ] **Step 2: Jalankan** `python -m unittest discover -s tests -p test_routing_hazards.py -v` dari `backend/`; pastikan gagal karena modul belum ada.
- [ ] **Step 3: Implementasikan model dan loader poligon resmi**; radius tetap tidak didukung pada rilis pertama. Tambahkan dependensi geometri yang diperlukan ke `backend/requirements.txt` bersama perubahan ini.
- [ ] **Step 4: Jalankan tes yang sama** sampai lulus. Periksa satu paket data percontohan secara manual terhadap sumber asli, termasuk koordinat, kelas bahaya, lisensi, dan waktu berlaku. Bila paket resmi belum dapat divalidasi, catat blocker dan jangan aktifkan rute live.
- [ ] **Step 5: Commit** file model, loader, tes, dan dokumentasi sumber data.

### Task 2: Graf jalan pejalan kaki per wilayah

**Files:**
- Create: `backend/routing/network.py`
- Create: `backend/routing/build_network.py`
- Modify: `backend/requirements.txt`
- Modify: `backend/data/routing/README.md`
- Test: `backend/tests/test_routing_network.py`

**Interfaces:**
- Consumes: `HazardZone` dari Task 1.
- Produces: `RoadNetwork` (graf berarah, geometri ruas, panjang, nama jalan, updated_at, area_id), `load_network(area_id: str) -> RoadNetwork | None`, dan `snap_origin(network: RoadNetwork, lng: float, lat: float) -> int | None`.
- Job pembangunan graf mengambil data OSM untuk batas wilayah yang disetujui, menyimpan artefak ke `backend/.state/routing/`, dan mencatat versi/tanggal. Permintaan rute tidak menghubungi pengunduh OSM.

- [ ] **Step 1: Tulis tes gagal** dengan graf kecil: satu jalan dapat dilalui, satu jalan kaki terlarang, graf terputus, dan titik asal jauh dari jalan. Tegaskan `snap_origin` menolak titik yang tidak terjangkau.
- [ ] **Step 2: Jalankan** `python -m unittest discover -s tests -p test_routing_network.py -v` dari `backend/`; pastikan gagal.
- [ ] **Step 3: Implementasikan pembangun dan loader graf** dengan akses jalan kaki dan arah jalan sesuai tag OSM; simpan metadata versi. Batasi cakupan wilayah serta ukuran unduhan lewat konfigurasi.
- [ ] **Step 4: Jalankan tes sampai lulus** dan inspeksi beberapa ruas nyata terhadap peta jalan pada wilayah percontohan.
- [ ] **Step 5: Commit** kode, tes, dan petunjuk pembaruan graf. Artefak graf lokal tidak masuk Git.

### Task 3: Pencarian titik keluar dan validasi jalur

**Files:**
- Create: `backend/routing/engine.py`
- Test: `backend/tests/test_routing_engine.py`

**Interfaces:**
- Consumes: `HazardZone`, `RoadNetwork`, `snap_origin`.
- Produces: `find_exit_route(network: RoadNetwork, zone: HazardZone, origin_node: int) -> ExitRouteResult`, berisi status, titik keluar, ruas jalan, geometri GeoJSON, jarak/waktu perkiraan, dan panjang lintasan di dalam zona.
- Tujuan adalah simpul jalan pertama yang memenuhi batas luar zona dan `clearance_m` resmi pada paket data. Biaya jalur diurutkan secara leksikografis: panjang di dalam zona, lalu waktu/jarak. Hasil harus berhenti di luar zona dan tidak masuk lagi.

- [ ] **Step 1: Tulis tes gagal** untuk dua jalur (jalur pendek dengan paparan lebih besar versus jalan keluar dengan paparan lebih kecil), simpul sudah di luar zona, MultiPolygon, tidak ada jalur, serta ruas yang memotong tepi zona.
- [ ] **Step 2: Jalankan** `python -m unittest discover -s tests -p test_routing_engine.py -v` dari `backend/`; pastikan gagal.
- [ ] **Step 3: Implementasikan pencarian graf** dan perhitungan panjang ruas di dalam geometri zona dalam satuan meter. Kembalikan `no_route` bila tidak ada simpul luar yang dapat dicapai; jangan menggambar garis dari origin ke batas secara geometris.
- [ ] **Step 4: Jalankan tes sampai lulus**; tinjau hasil pada peta wilayah percontohan untuk memastikan garis mengikuti jalan dan keluar dari zona yang benar.
- [ ] **Step 5: Commit** mesin dan tes.

### Task 4: API rute dan gerbang ketersediaan

**Files:**
- Create: `backend/routing/service.py`
- Modify: `backend/main.py`
- Test: `backend/tests/test_routing_api.py`

**Interfaces:**
- Consumes: `load_hazard_zone`, `hazard_status`, `load_network`, `snap_origin`, `find_exit_route`.
- Produces: `GET /api/routing/zones` yang hanya mendaftarkan zona yang memiliki data resmi aktif dan cakupan graf, serta `POST /api/routing/exit` dengan body `{ "lat": number, "lng": number, "zone_id": string }` dan respons `status` (`route`, `outside_zone`, `location_unreachable`, `no_route`, `data_unavailable`), geometri dan instruksi jalan hanya untuk `route`, serta metadata sumber/waktu/cakupan untuk semua status.

- [ ] **Step 1: Tulis tes gagal FastAPI** untuk daftar zona kosong/tidak aktif, koordinat tidak valid (422), zona tidak aktif, laporan MAGMA terkait tidak aktif/tidak tersedia, data stale, lokasi di luar cakupan, origin jauh dari jalan, sudah di luar zona, graf putus, dan rute valid. Rute valid harus memuat titik akhir luar zona dan sumber data.
- [ ] **Step 2: Jalankan** `python -m unittest discover -s tests -p test_routing_api.py -v` dari `backend/`; pastikan gagal.
- [ ] **Step 3: Implementasikan service dan endpoint**; ubah CORS di `backend/main.py` untuk `POST` dari origin frontend yang dikonfigurasi. Untuk erupsi, cocokkan `volcano_code` paket zona dengan laporan/rekomendasi aktif MAGMA melalui service cache yang sudah ada. Batasi permintaan dan waktu komputasi, jangan catat koordinat ke log, dan jangan menerima GeoJSON bahaya kiriman browser sebagai sumber resmi. Buat instruksi ruas jalan dari lintasan graf; bila nama/manuver tidak dapat dipastikan, tampilkan langkah jarak tanpa mengarang nama jalan.
- [ ] **Step 4: Jalankan tes sampai lulus** dan `python -m unittest discover -s tests -v` dari `backend/`.
- [ ] **Step 5: Commit** API dan tes.

### Task 5: Antarmuka rute live yang terpisah dari demo

**Files:**
- Create: `frontend/src/services/exitRoute.ts`
- Create: `frontend/src/hooks/useExitRouteQuery.ts`
- Create: `frontend/src/components/panels/LiveExitRoutePanel.tsx`
- Modify: `frontend/src/types/disaster.ts`
- Modify: `frontend/src/store/useSuaraBumiStore.ts`
- Modify: `frontend/src/components/panels/UnifiedSidePanel.tsx`
- Modify: `frontend/src/components/map/SuaraBumiMap.tsx`
- Modify: `frontend/src/components/shell/FloatingPillNavbar.tsx`
- Test: `frontend/src/components/panels/LiveExitRoutePanel.test.tsx`

**Interfaces:**
- Consumes: daftar `/api/routing/zones`, respons `/api/routing/exit` dari Task 4, dan koordinat pengguna yang sudah tersedia dalam store.
- Produces: pilihan ancaman resmi yang tersedia, tombol **Cari jalur keluar zona**, peta jalur yang mengikuti respons GeoJSON, instruksi ruas jalan, metadata sumber, dan pesan spesifik untuk setiap status tanpa jalur.

- [ ] **Step 1: Tambahkan Vitest, Testing Library, dan jsdom sebagai dev dependency** serta skrip `"test:route": "vitest run src/components/panels/LiveExitRoutePanel.test.tsx"` di `frontend/package.json`.
- [ ] **Step 2: Tulis tes komponen gagal** untuk `route`, `outside_zone`, `no_route`, dan `data_unavailable`. Tes memastikan label **Titik keluar zona terpetakan**, penjelasan bahwa titik itu bukan tempat berhenti, tidak ada **Posko Aman** pada mode live, dan garis tidak muncul untuk status gagal.
- [ ] **Step 3: Jalankan** `npm run test:route` dari `frontend/`; pastikan gagal sebelum implementasi.
- [ ] **Step 4: Implementasikan service, hook, store, panel, dan layer MapLibre**. Pertahankan F07 demo pada konteks simulasi; permintaan resmi memakai API backend. Narasi presenter menyebut sumber dan keterbatasan kondisi jalan.
- [ ] **Step 5: Jalankan** `npm run test:route`, `npx tsc --noEmit`, dan `npm run build` dari `frontend/`. Lakukan pemeriksaan manual pada peta desktop/mobile dengan data percontohan, termasuk mode tanpa GPS dan tanpa cakupan.
- [ ] **Step 6: Commit** integrasi frontend dan tes.

### Task 6: Perilaku gempa dan ekstensi ancaman tsunami

**Files:**
- Modify: `backend/routing/models.py`
- Modify: `backend/routing/service.py`
- Create: `backend/routing/tsunami_source.py`
- Modify: `frontend/src/components/panels/LiveExitRoutePanel.tsx`
- Modify: `frontend/src/components/panels/UnifiedSidePanel.tsx`
- Test: `backend/tests/test_routing_api.py`
- Test: `backend/tests/test_routing_tsunami_source.py`
- Test: `frontend/src/components/panels/LiveExitRoutePanel.test.tsx`

**Interfaces:**
- Consumes: katalog zona dari Task 1 dan API/komponen Task 4–5.
- Produces: ancaman tsunami dengan peringatan aktif + zona resmi dapat memakai mesin rute yang sama; gempa biasa hanya menampilkan panduan tindakan setempat dan data BMKG tanpa membuat radius aman.

- [ ] **Step 1: Tulis tes gagal**: gempa dengan ShakeMap saja tidak membuka rute; peringatan tsunami aktif dengan poligon valid membuka rute; peringatan berakhir mengembalikan `data_unavailable`.
- [ ] **Step 2: Jalankan** `python -m unittest discover -s tests -p 'test_routing*.py' -v` dari `backend/` dan `npm run test:route` dari `frontend/`; pastikan tes baru gagal.
- [ ] **Step 3: Implementasikan pemilihan perilaku per ancaman** dan audit sumber poligon tsunami. Aktifkan cakupan tsunami hanya setelah paket zona dan status peringatannya terverifikasi.
- [ ] **Step 4: Jalankan** `python -m unittest discover -s tests -v` dari `backend/` serta `npm run test:route`, `npx tsc --noEmit`, dan `npm run build` dari `frontend/`; periksa salinan UI agar tidak mengatakan gempa dapat diprediksi atau lokasi di luar ShakeMap pasti aman.
- [ ] **Step 5: Commit** ekstensi dan tes.

## Gerbang sebelum rute live ditampilkan kepada pengguna

1. Satu paket zona resmi terbaru dengan poligon yang dapat dihitung sudah dicatat sumbernya dan ditinjau; lapisan titik gunung api saja tidak cukup.
2. Graf jalan untuk area yang sama tersedia, diperbarui, dan rute contoh diperiksa pada persimpangan serta batas zona.
3. Semua status gagal menutup rute live; tidak ada jalur demo terselip sebagai fallback resmi.
4. Teks UI menunjukkan **keluar dari zona terpetakan**, sumber dan waktu data, serta bahwa kondisi jalan setelah bencana belum diverifikasi langsung.
5. Bila syarat data belum terpenuhi, fitur tetap tidak aktif untuk wilayah itu dan menampilkan alasan yang bisa dipahami pengguna.
