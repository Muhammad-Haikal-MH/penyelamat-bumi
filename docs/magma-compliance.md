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
| Cache dan kuota | SQLite bersama pada satu host; rolling minute, hari UTC; anggaran internal 50/menit dan 4.000/hari | Batas resmi 60/menit dan 5.000/hari; penggunaan tim lain tidak terlihat oleh aplikasi |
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
| SQLite | Python stdlib | [sqlite.org](https://www.sqlite.org/) | Public domain |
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

Basis peta menggunakan [OpenFreeMap](https://openfreemap.org/) dengan kode sumber terbuka dan opsi self-host; data peta berasal dari OpenStreetMap (ODbL). Geocoding menggunakan server publik [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) yang memiliki batas penggunaan sendiri; bila skala pengguna naik, pindahkan geocoding ke proxy/cache atau host sendiri. Google Fonts CDN dipakai untuk font tampilan; alternatifnya menyimpan berkas font berlisensi terbuka di frontend. Model `frontend/public/models/presenter.glb` memiliki metadata **Ready Player Me**; sesuai arahan tim, avatar ini aset dummy yang akan diganti Voice Studio, sehingga jangan sertakan model tersebut dalam arsip submission kecuali tim memiliki izin redistribusi yang jelas. Tidak ada Upstash dalam aplikasi.

## Hasil pemindaian dependensi

Pada 12 Desember 2026, `npm audit` terhadap lockfile frontend menghasilkan **0 temuan** setelah PostCSS transitive dinaikkan ke 8.5.34 melalui override. Next.js tetap 15.x. Audit ulang requirements backend setelah Shapely ditambahkan, dengan `python -m pip_audit -r requirements.txt --progress-spinner off` dari direktori `backend/`, selesai dengan exit 0 dan keluaran **`No known vulnerabilities found`**. `pip-audit` 2.10.1 dijalankan dari alat audit lokal di `backend/.local/audit-deps`; direktori itu diabaikan Git. Jalankan ulang kedua audit dan lampirkan hasilnya saat pengumpulan karena basis advisory dapat berubah.

## Sebelum pengumpulan

Jalankan `python backend/check_submission.py` untuk memeriksa folder kerja, atau `python backend/check_submission.py --archive <berkas-submission.zip>` untuk memeriksa ZIP yang benar-benar akan dikirim. Saat ini pemeriksaan folder kerja sengaja **gagal** karena `.env`, Collection JSON, dan SQLite token/cache masih ada. Keluarkan ketiganya dari **paket pengumpulan**; database yang masih diperlukan backend untuk demo boleh tetap berada di folder kerja lokal. Jangan masukkan log sensitif. Catat penggunaan asisten AI dalam dokumentasi final sesuai halaman 8 PDF.
