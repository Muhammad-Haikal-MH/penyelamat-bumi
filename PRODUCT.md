# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js (App Router) + TypeScript + Tailwind CSS + MapLibre GL JS + Three.js, dibangun di dalam direktori `frontend/` dengan data dummy terstruktur terlebih dahulu agar siap dihubungkan ke backend FastAPI + PostgreSQL/PostGIS dan API eksternal (MAGMA, BMKG, Open-Meteo, OpenStreetMap, VoiceStudio Local API).

## Users

- **Pengguna primer (Mode Default — Warga Sederhana):** Masyarakat umum, warga di wilayah terdampak/berisiko (termasuk lansia dan penyandang disabilitas) yang membutuhkan jawaban cepat tentang keamanan lokasi mereka, berita audiovisual yang mudah dicerna, langkah mitigasi praktis, dan rute evakuasi aman.
- **Pengguna sekunder (Toggle Mode Analis / Juri Lomba):** Peneliti, petugas kebencanaan, dan juri kompetisi yang membutuhkan visibilitas metrik ilmiah (forecasting LSTM 24 jam dengan MAE & Poisson Deviance, parameter ShakeMap MMI, pemodelan trajektori abu vulkanik, serta perbandingan jalur Dijkstra Risk-Aware vs Shortest Path).

## Product Purpose

SuaraBumi adalah sistem mitigasi bencana geologi (gempa bumi dan erupsi gunung api) berbasis web yang mengintegrasikan Geospatial Intelligence 3D dan Text-to-Speech (TTS) dengan Virtual News Presenter. Tujuannya meningkatkan pemahaman masyarakat terhadap jangkauan dampak bencana, menyediakan aksesibilitas informasi yang inklusif lintas usia/kemampuan, dan membantu pengambilan keputusan evakuasi darurat secara cepat dan tepat.

## Positioning

Berbeda dari portal kebencanaan teks/tabel konvensional yang teknis dan terpisah-pisah menunya, SuaraBumi menyatukan pemantauan spasial 3D real-time, prediksi 24 jam (LSTM), perutean evakuasi sadar-risiko (Dijkstra), dan siaran berita audiovisual presenter 3D berbahasa Indonesia lengkap dengan subtitle dan rekomendasi mitigasi berbasis lokasi dalam satu antarmuka terpadu.

## Operating Context

- Skenario demonstrasi utama mengangkat studi kasus erupsi Gunung Anak Krakatau September 2026 (dampak ke 15 kecamatan di tiga kabupaten di Lampung dan Banten, sebaran abu vulkanik hingga Bandung Raya, penutupan sementara 8 bandara, gangguan ~2.300 penerbangan dan 270.337 penumpang) serta skenario gempa bumi & pascagempa di Indonesia.
- Portal referensi tata letak peta & klasifikasi tingkat aktivitas gunung api resmi mengacu pada MAGMA Indonesia (`https://magma.esdm.go.id/`): Level I Normal (Hijau), Level II Waspada (Kuning), Level III Siaga (Oranye), Level IV Awas (Merah).
- Tahap saat ini berfokus pada pembangunan UI/UX lengkap di `frontend/` menggunakan data dummy realistis sebelum integrasi ke API FastAPI dan VoiceStudio Local API.
- Folder lain di repositori (`backend`, `ai`, `.impeccable`, `.agents`, dll.) tidak boleh dihapus atau diubah.

## Capabilities and Constraints

- **Geospatial Intelligence 3D:** Visualisasi peta Indonesia 3D (terrain, gunung api dengan status Level I–IV, episenter, kedalaman hiposentrum, magnitudo, dan ShakeMap intensitas MMI).
- **Atmospheric Trajectory Modeling:** Simulasi pergerakan sebaran abu vulkanik berdasarkan koordinat erupsi, tinggi kolom abu, serta arah & kecepatan angin lintas lapisan atmosfer (termasuk animasi timeline dan wilayah/bandara terdampak).
- **Time-Series Forecasting (LSTM 24 Jam):** Prediksi jumlah kejadian kegempaan vulkanik 24 jam ke depan beserta metrik evaluasi MAE dan Poisson Deviance (tampil mendalam di Mode Analis/Juri).
- **Risk-Aware Routing (Dijkstra):** Rekomendasi rute evakuasi darurat pascagempa yang mempertimbangkan jarak, kerawanan geologi, dan jaringan jalan, beserta perbandingan langsung terhadap metode Shortest Path.
- **Virtual News Presenter 3D:** Avatar 3D (`.glb`) dengan *lip-sync* dan gestur presenter di Three.js yang membacakan narasi berita kebencanaan berbahasa Indonesia menggunakan Web Speech API (TTS browser pada fase dummy) dan subtitle sinkron, siap disambungkan ke VoiceStudio Local API.
- **Rekomendasi Mitigasi Spasial & Accessibility Widget:** Rekomendasi mitigasi dinamis sesuai posisi pengguna dan bahaya aktif, serta widget aksesibilitas persisten (ukuran teks, kontras tinggi, mode ramah disleksia, pengurangan gerak, pembacaan audio).
- **Kendala yang masih terbuka:** Koneksi ke endpoint FastAPI dan VoiceStudio Local API dilakukan pada fase berikutnya setelah UI & data dummy disetujui.

## Product Principles

1. **Situasi pribadi dulu, data teknis kemudian:** Pengunjung harus langsung tahu apakah lokasi mereka aman dan apa yang harus dilakukan dalam hitungan detik.
2. **Satu kokpit peta, progresif tanpa membingungkan:** Semua layer analisis (gempa, abu vulkanik, prediksi LSTM, rute evakuasi) diakses langsung di kanvas peta tanpa memecah pengguna ke banyak halaman.
3. **Inklusif secara bawaan:** Informasi kritis selalu tersedia dalam bentuk visual 3D, teks sederhana, audio presenter virtual, subtitle, dan kontrol aksesibilitas.
4. **Siap diaudit secara ilmiah:** Mode Analis/Juri menyajikan bukti kuantitatif (MAE, Poisson Deviance, perbandingan skor risiko Dijkstra vs Shortest Path) secara transparan.

## Accessibility & Inclusion

Wajib menyediakan Accessibility Widget persisten untuk pengguna lintas usia dan penyandang disabilitas (penyesuaian ukuran teks, mode kontras tinggi, opsi font ramah disleksia, pengurangan animasi/reduced motion, serta dukungan audio narasi + subtitle sinkron).
