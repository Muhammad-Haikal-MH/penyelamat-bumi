---
version: 1
slug: "frontend-src-app-page-tsx"
primary_target: "frontend/src/app/page.tsx"
related_targets: []
---

# SuaraBumi Main Spatial Cockpit

Mode: operate
Audience: Warga terdampak & masyarakat umum (Mode Warga Sederhana sebagai default), serta analis/petugas/juri lomba (Toggle Mode Analis / Juri).
Job: Memahami status keselamatan lokasi saat ini, memantau sebaran 3D gempa & abu vulkanik, mengevaluasi prediksi 24 jam & rute evakuasi aman, dan menerima siaran berita audiovisual Virtual News Presenter 3D beserta rekomendasi mitigasi & widget aksesibilitas.

## Direction contract

THESIS: Satu kokpit peta 3D bergaya Buletin Survei Geologi di mana peta spasial, status resmi MAGMA Level I–IV, rute evakuasi, dan siaran berita presenter virtual 3D berpadu tanpa memecah alur ke halaman terpisah, menolak tampilan portal GIS kaku penuh tabel yang membingungkan warga awam.

OWN-WORLD: Shell atas dan bilah siaran bawah berwarna basalt vulkanik gelap (#141920), panel informasi mineral alabaster (#f4f6f8) berbatasan tipis tegas tanpa bayangan berlebih, tipografi Public Sans dengan angka tabular JetBrains Mono, serta warna status resmi MAGMA (#16a34a Normal, #eab308 Waspada, #ea580c Siaga, #dc2626 Awas) yang hanya dipakai untuk status bahaya—dengan signature move pita siaran lower-third tersinkron ke ucapan presenter 3D dan time-slider abu vulkanik.

STORY: Pengunjung memahami posisi keamanannya dalam 3 detik pertama lewat kartu status lokasi, melihat dampak spasial nyata di peta 3D MapLibre + Three.js (kasus Anak Krakatau Sept 2026: 15 kecamatan, 8 bandara, ShakeMap, LSTM 24 jam, rute Dijkstra), lalu memutar siaran berita presenter 3D lengkap dengan subtitle sinkron dan mengikuti rekomendasi mitigasi atau rute evakuasi aman.

FIRST VIEWPORT: Header basalt 56px berisi merek SuaraBumi, strip ringkas 4 level status MAGMA, pemilih wilayah simulasi, toggle Mode Warga vs Mode Analis/Juri, dan tombol Aksesibilitas; kanvas peta 3D penuh di tengah dengan kontur terrain, kolom abu & plume partikel Three.js, serta cincin episenter; kartu situasi lokasi & kontrol 4 layer di sisi kiri; studio Virtual News Presenter 3D (.glb lip-sync + subtitle sinkron) di kanan bawah; dan pita buletin + timeline T+00..T+24 jam di tepi bawah.

FORM: Civic Seismic Bulletin, kandidat urutan ke-3 dari daftar grounded (assigned), seed:42ca1824a9c210a9.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
