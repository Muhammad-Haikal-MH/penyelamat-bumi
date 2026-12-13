# Kepatuhan MAGMA API Hackathon 2026

Catatan ini merujuk `Peraturan_MAGMA_API_Hack_2026.pdf` yang diberikan tim, terutama lampiran halaman 6–9, dan jawaban panitia yang disampaikan tim tentang layanan proprietary. Masa pengembangan pada PDF adalah 10–13 Desember 2026; hasil dikumpulkan **sebelum 14 Desember 2026**.

## Keputusan penyimpanan token dan cache

Backend memakai SQLite dalam `backend/.state` untuk token terenkripsi, cache, dan penghitung request yang atomik. Semua worker pada **satu host dengan volume persisten yang sama** memakai file yang sama. Ini memenuhi kebutuhan prototipe tanpa layanan hosted proprietary. [SQLite adalah public domain menurut proyeknya](https://www.sqlite.org/copyright.html). Bila aplikasi perlu beberapa host, alternatif open source yang relevan adalah [Valkey (BSD-3-Clause)](https://www.linuxfoundation.org/press/linux-foundation-launches-open-source-valkey-community); perpindahan perlu implementasi store transaksional baru, bukan sekadar mengganti URL. Upstash tidak dipakai. Panitia telah menjawab bahwa Upstash boleh dipakai bila alternatif open source dan alasan pemilihannya dicantumkan; simpan jawaban tertulis itu bersama dokumen pengumpulan bila tim beralih ke Upstash. Semakin banyak komponen proprietary, semakin rendah aspek keberlanjutan menurut jawaban panitia.

## Pemeriksaan aturan utama

| Aturan | Implementasi saat ini | Batas |
| --- | --- | --- |
| Satu App ID/Secret Key, backend saja | `backend/.env`, `magma_auth.py`; tidak ada variabel `NEXT_PUBLIC_` untuk MAGMA | Nilai asli hanya lokal |
| Bearer token tetap digunakan | Token tim yang sudah ada dipindahkan ke state terenkripsi; salinan polos di `.env` dihapus; tanggal `expired_at` diperiksa; login tidak dijadwalkan per jam | Login baru belum teruji langsung; dua percobaan sebelumnya gagal |
| Maksimal satu login/jam | Reservasi atomik 3600 detik sebelum request login; kegagalan tetap dihitung | Percobaan terakhir harus ditunggu 3600 detik |
| Cache dan kuota | PostgreSQL bersama (`DATABASE_URL`); rolling minute, hari UTC; anggaran internal 50/menit dan 4.000/hari | Batas resmi 60/menit dan 5.000/hari; penggunaan tim lain tidak terlihat oleh aplikasi |
| Polling | Frontend CAP 5 menit; endpoint lain 10 menit | Lebih lambat dari minimum 3 detik |
| Endpoint resmi | Allowlist path dan parameter dari Collection; UUID CAP divalidasi | Tidak ada scanning/fuzzing/load test |
| Akurasi | Data resmi ditampilkan pada blok terpisah dengan sumber, waktu, `stale`/`active`, disclaimer; marker resmi menggantikan marker demo bila respons fresh | Enam endpoint `/api/v2` dan respons API internal sudah teruji aktual; prediksi dan simulasi tetap berlabel demo |
| Demo daring | Konfigurasi lokal HTTP untuk pengembangan | URL demo publik **wajib HTTPS** |

## Komponen dan lisensi langsung

Versi berikut berasal dari instalasi/lockfile lokal pada 12 Desember 2026. Komponen transitive mengikuti lockfile frontend dan resolver `requirements.txt` backend.

| Komponen | Versi terpasang | Sumber | Lisensi/izin |
| --- | --- | --- | --- |
| FastAPI | 0.115.0 | [fastapi](https://github.com/fastapi/fastapi) | MIT |
| Uvicorn | 0.30.6 | [uvicorn](https://github.com/encode/uvicorn) | BSD-3-Clause |
| HTTPX | 0.28.1 | [httpx](https://github.com/encode/httpx) | BSD-3-Clause |
| cryptography | 50.0.2 | [pyca](https://github.com/pyca/cryptography) | Apache-2.0 OR BSD-3-Clause |
| python-dotenv | 1.2.3 | [python-dotenv](https://github.com/theskumar/python-dotenv) | BSD-3-Clause |
| Shapely | 2.2.0 | [shapely](https://github.com/shapely/shapely) | BSD-3-Clause |
| psycopg (binary) | 3.3.10 | [psycopg](https://github.com/psycopg/psycopg) | LGPL-3.0 |
| PostgreSQL | 17 | [postgresql.org](https://www.postgresql.org/) | PostgreSQL License |
| pgvector | 1.0.0 (ekstensi) | [pgvector](https://github.com/pgvector/pgvector) | PostgreSQL License |
| Next.js | 15.5.29 | [next.js](https://github.com/vercel/next.js) | MIT |
| React / React DOM | 19.3.1 | [react](https://github.com/facebook/react) | MIT |
| TanStack Query | 5.108.7 | [tanstack](https://github.com/TanStack/query) | MIT |
| MapLibre GL JS | 5.24.1 | [maplibre](https://github.com/maplibre/maplibre-gl-js) | BSD-3-Clause |
| Three.js | 0.176.0 | [three.js](https://github.com/mrdoob/three.js) | MIT |
| Motion | 15.0.2 | [motion](https://github.com/motiondivision/motion) | MIT |
| Recharts | 3.11.3 | [recharts](https://github.com/recharts/recharts) | MIT |
| Zustand | 5.1.0 | [zustand](https://github.com/pmndrs/zustand) | MIT |
| Lucide React | 0.511.0 | [lucide](https://github.com/lucide-icons/lucide) | ISC |
| MAGMA API/data | Sesuai akses kompetisi | PVMBG | Hak akses dan aturan kompetisi, bukan hak milik tim |
| Open-Meteo Forecast API | Layanan publik | [open-meteo.com](https://open-meteo.com/en/docs) | Atribusi Open-Meteo; dokumentasikan sumber/prakiraan saat ditampilkan |
| NumPy | 2.5.5 | [numpy](https://github.com/numpy/numpy) | BSD-3-Clause |
| PyTorch (CPU, hanya untuk pelatihan di `ai/`) | 2.15.0 | [pytorch](https://github.com/pytorch/pytorch) | BSD-3-Clause |
| PostGIS (ekstensi basis data, paket Debian) | 3.7 | [postgis.net](https://postgis.net/) | GPL-2.0-or-later; berjalan sebagai ekstensi server PostgreSQL di Docker, tidak ditautkan ke kode aplikasi |
| Image Docker `pgvector/pgvector` (dasar image basis data) | pg17 | [pgvector](https://github.com/pgvector/pgvector) | PostgreSQL License |
| USGS ShakeMap / ComCat | Layanan publik | [earthquake.usgs.gov](https://earthquake.usgs.gov/) | Data pemerintah AS, domain publik; sebut USGS sebagai sumber |
| OpenStreetMap (jaringan jalan Cianjur) | Unduhan Overpass 13 Des 2026 | [openstreetmap.org](https://www.openstreetmap.org/copyright) | ODbL 1.0, wajib atribusi "OpenStreetMap contributors" |
| BMKG Open Data | Layanan publik | [data.bmkg.go.id](https://data.bmkg.go.id/) | Ketentuan BMKG; sebut BMKG sebagai sumber |
| Piper TTS (`piper-tts`, hanya layanan suara lokal di `tts/`) | 1.9.1 | [piper1-gpl](https://github.com/OHF-Voice/piper1-gpl) | GPL-3.0; proses terpisah lewat HTTP, tidak ditautkan ke aplikasi |
| Model suara Piper `id_ID-news_tts-medium` | 1.0 | [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices) | Tag Hugging Face: MIT. **Data latih: CC BY-NC-SA 4.0 (non-komersial)** per kartu model; hanya untuk keperluan lomba/non-komersial |
| ONNX Runtime | 1.32.0 | [onnxruntime](https://github.com/microsoft/onnxruntime) | MIT |

Basis peta menggunakan [OpenFreeMap](https://openfreemap.org/) dengan kode sumber terbuka dan opsi self-host; data peta berasal dari OpenStreetMap (ODbL). Geocoding menggunakan server publik [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) yang memiliki batas penggunaan sendiri; bila skala pengguna naik, pindahkan geocoding ke proxy/cache atau host sendiri. Google Fonts CDN dipakai untuk font tampilan; alternatifnya menyimpan berkas font berlisensi terbuka di frontend. Model `frontend/public/models/presenter.glb` memiliki metadata **Ready Player Me**; sesuai arahan tim, avatar ini aset dummy yang akan diganti Voice Studio, sehingga jangan sertakan model tersebut dalam arsip submission kecuali tim memiliki izin redistribusi yang jelas. Tidak ada Upstash dalam aplikasi.

## Fitur simulasi dan prediksi (AGENTS.md bagian 4)

| Fitur | Pemisahan dari data resmi | Label di antarmuka |
| --- | --- | --- |
| Prakiraan LSTM 24 jam (`/api/forecast/*`) | Kartu terpisah di bawah blok data resmi MAGMA; tidak mengubah status/tingkat aktivitas gunung api | "Eksperimen", label prakiraan model, metrik uji dan pembanding ditampilkan |
| Rute pascagempa berbasis risiko (`/api/routing/risk-demo`) | Dihitung dari ShakeMap gempa historis dan OSM, bukan dari kejadian aktif; panel dan tab terpisah dari rute zona resmi yang tetap fail-closed | "SIMULASI" di tab, panel, dan respons API (`simulation: true`) |
| Profil angin Open-Meteo | Bukan model dispersi abu | Disclaimer di respons |
| Latar grafis dan gestur presenter ([presenter-animasi.md](presenter-animasi.md)) | Digambar dari angka pada laporan resmi yang sama; level tidak dihitung ulang | Label "ILUSTRASI GRAFIS" di setiap adegan |
| Narasi presenter (Voice Studio lokal) | Backend hanya menerima alamat lokal/privat; suara hanya membacakan teks yang sudah tampil | Lencana mode suara (`VOICESTUDIO`/`TTS ID`/`SUBTITLE`) |

Data pelatihan LSTM berasal dari laporan VAR harian MAGMA yang diambil lewat backend (allowlist, cache, dan kuota berlaku; maksimal sekitar 30 permintaan per menit saat pengumpulan). Tabel `seismic_daily` hanya berisi hitungan yang diekstrak dari teks laporan resmi; kode ekstraksinya ada di `backend/seismic.py`.

## Penggunaan asisten AI (untuk dokumentasi pengumpulan final)

Asisten AI yang dipakai: **Claude Code** (Anthropic). Kegunaannya dalam proyek ini:

- Mengklon dan menyiapkan lingkungan (Python venv, npm, Docker PostgreSQL).
- Memigrasikan penyimpanan token, cache, dan kuota dari SQLite ke PostgreSQL.
- Memperbaiki bug (kegagalan 500 saat kredensial kosong, CORS, node ujung jalan satu arah).
- Menulis dan menguji modul rute berbasis risiko, pipeline data dan model LSTM, endpoint prakiraan, serta panel antarmuka terkait.
- Meriset dan mendokumentasikan sumber data dan literatur ([docs/sumber-data-dan-referensi.md](sumber-data-dan-referensi.md)); setiap tautan dan DOI di sana wajib diperiksa ulang oleh tim.

Seluruh keluaran AI ditinjau tim sebelum dipakai. Angka evaluasi pada dokumen berasal dari skrip di repositori dan dapat dijalankan ulang.

## Kalimat keterangan di antarmuka dan API

Kalimat keterangan produk adalah: "SuaraBumi merupakan data rekomendasi saja, bukan kanal peringatan resmi PVMBG" (atau BMKG, sesuai sumbernya). Bagian "bukan kanal peringatan resmi" dipertahankan karena `AGENTS.md` bagian 4 mewajibkan keterangan bahwa aplikasi bukan kanal peringatan resmi PVMBG. Kalimat ini ada di respons API (`disclaimer`), panel dan footer antarmuka, serta narasi yang dibacakan presenter.

## Hasil pemindaian dependensi

Pada 12 Desember 2026, `npm audit` terhadap lockfile frontend menghasilkan **0 temuan** setelah PostCSS transitive dinaikkan ke 8.5.34 melalui override. Next.js tetap 15.x. Audit ulang requirements backend setelah Shapely ditambahkan, dengan `python -m pip_audit -r requirements.txt --progress-spinner off` dari direktori `backend/`, selesai dengan exit 0 dan keluaran **`No known vulnerabilities found`**. `pip-audit` 2.10.1 dijalankan dari alat audit lokal di `backend/.local/audit-deps`; direktori itu diabaikan Git. Jalankan ulang kedua audit dan lampirkan hasilnya saat pengumpulan karena basis advisory dapat berubah.

Pembaruan 13 Desember 2026: `pip-audit -r backend/requirements.txt` menghasilkan **tidak ada kerentanan yang diketahui** dan `npm audit --omit=dev` menghasilkan **0 temuan** setelah penambahan psycopg, NumPy, dan komponen frontend baru. Lingkungan pelatihan `ai/` (PyTorch) tidak ikut dikirim ke produksi; versinya dicatat di `ai/requirements.txt`.

## Sebelum pengumpulan

Jalankan `python backend/check_submission.py` untuk memeriksa folder kerja, atau `python backend/check_submission.py --archive <berkas-submission.zip>` untuk memeriksa ZIP yang benar-benar akan dikirim. Saat ini pemeriksaan folder kerja sengaja **gagal** karena `.env`, Collection JSON, dan SQLite token/cache masih ada. Keluarkan ketiganya dari **paket pengumpulan**; database yang masih diperlukan backend untuk demo boleh tetap berada di folder kerja lokal. Jangan masukkan log sensitif. Catat penggunaan asisten AI dalam dokumentasi final sesuai halaman 8 PDF.
