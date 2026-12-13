# Integrasi MAGMA SuaraBumi

Sumber spesifikasi: Postman Collection **MAGMA - OPEN API v2 (Public)** yang disediakan untuk proyek ini, mengacu pada [dokumentasi MAGMA](https://documenter.getpostman.com/view/8106830/2sBY4Mu1rW). Base URL terverifikasi: `https://vsi.esdm.go.id/data`. Semua akses MAGMA melewati FastAPI; frontend hanya mengakses `/api/magma/*` milik SuaraBumi.

## Menjalankan

1. Pasang `pip install -r requirements.txt` dari direktori `backend`.
2. Bangun dan jalankan PostgreSQL dengan PostGIS dan pgvector (Dockerfile di `docker/postgres/`):
   ```bash
   docker build -t suarabumi-postgis-pgvector:pg17 docker/postgres
   docker run -d --name suarabumi-pg --restart unless-stopped -e POSTGRES_USER=suarabumi -e POSTGRES_PASSWORD=<sandi> -e POSTGRES_DB=suarabumi -p 127.0.0.1:5432:5432 -v suarabumi_pgdata:/var/lib/postgresql/data suarabumi-postgis-pgvector:pg17
   docker exec suarabumi-pg psql -U suarabumi -d suarabumi -c "CREATE EXTENSION IF NOT EXISTS postgis; CREATE EXTENSION IF NOT EXISTS vector;"
   ```
   Isi `DATABASE_URL` di `backend/.env`.
3. Simpan satu pasang kredensial tim sebagai `MAGMA_APP_ID` dan `MAGMA_SECRET_KEY` di `backend/.env` (lihat `.env.example`). Jangan gunakan `NEXT_PUBLIC_` untuk keduanya.
4. Jalankan `uvicorn main:app --reload` dari direktori `backend`. Jalankan frontend Next.js dengan `NEXT_PUBLIC_SUARABUMI_API_BASE_URL=http://localhost:8000`.
5. Cek `GET /api/health` dan `GET /api/magma/status`.

Token disimpan terenkripsi di PostgreSQL (tabel `auth`, `DATABASE_URL`) dan dipakai ulang lintas request/restart. **Satu jam adalah batas frekuensi login, bukan masa berlaku token.** Collection menyatakan token berlaku selama langganan App ID; `expired_at` menandai hari terakhir berlaku dan penonaktifan kredensial dapat mengakhirinya lebih cepat. Percobaan login, termasuk yang gagal, dibatasi satu kali per 3600 detik oleh backend. Jangan menghapus state token saat restart.

Cache dan penghitung kuota juga disimpan dalam database PostgreSQL yang sama sehingga dibagi oleh proses pada satu host. Batas resmi `/api/v2` adalah 60 request/menit dan 5.000/hari (reset 00.00 UTC); anggaran default aplikasi 50/menit dan 4.000/hari memberi ruang bagi penggunaan lain dengan kredensial tim. Request mendapat timeout 25 detik. Kegagalan upstream memakai cache hanya selama jendela fallback dan selalu mengembalikan `stale: true`; data yang melewati jendela itu menghasilkan 503. Frontend memeriksa feed tiap 5 menit dan data lain tiap 10 menit, jauh di atas batas polling minimum 3 detik. Untuk beberapa host, SQLite lokal tidak cukup: gunakan store bersama transaksional sebelum menambah replika.

## Fitur simulasi dan model (berlabel, bukan data resmi)

| Endpoint | Fungsi | Dokumen |
| --- | --- | --- |
| `GET /api/forecast/volcanic-seismicity?code=KRA` | Prakiraan jumlah kejadian gempa vulkanik 24 jam berikutnya (LSTM Poisson, inferensi numpy) beserta rentang 80%, pembanding, dan hasil uji | [docs/evaluasi-lstm.md](../docs/evaluasi-lstm.md) |
| `GET /api/forecast/model-info` | Metadata dan metrik model | sama |
| `GET /api/routing/risk-demo/scenarios`, `POST /api/routing/risk-demo` | Rute pascagempa berbasis risiko (Dijkstra) dibanding Shortest Path, dari ShakeMap USGS dan jalan OSM di PostGIS | [docs/evaluasi-routing.md](../docs/evaluasi-routing.md) |

| `GET /api/tts/status`, `POST /api/tts/narrate` | Narasi presenter lewat Voice Studio lokal (opsional; cadangan suara browser) | [docs/panduan-voicestudio.md](../docs/panduan-voicestudio.md) |

Semua respons membawa `simulation: true` dan label yang tidak boleh dihapus di antarmuka. Prakiraan tidak mengubah atau menafsirkan ulang status resmi MAGMA.

Pipeline model (folder `ai/`, lingkungan Python terpisah `ai/.venv` dengan PyTorch CPU):

```bash
backend/.venv/Scripts/python ai/collect_magma_var.py --start 2025-01-01 --resume   # laporan VAR harian MAGMA ke tabel seismic_daily (lewat backend, kuota berlaku)
ai/.venv/Scripts/python ai/train_lstm.py                                          # latih, evaluasi, ekspor bobot ke ai/artifacts/
```

Sumber data dan referensi: [docs/sumber-data-dan-referensi.md](../docs/sumber-data-dan-referensi.md).

## Inventaris endpoint relevan

Semua path di bawah relatif terhadap base URL. Endpoint `/api/v2` memakai bearer; CAP publik tidak memerlukan token. Hanya path yang tercantum di Collection yang didaftarkan.

| Endpoint resmi | Bentuk dan data utama | SuaraBumi / batasan |
| --- | --- | --- |
| `POST /api/login/stakeholder?app_id=…&secret_key=…` | `token`, `type`, `days_remaining`, `expired_at` | Modul autentikasi backend saja; tidak pernah dikirim ke frontend. |
| `GET /api/v2/volcano/list` | Array tanpa pagination: kode, nama, koordinat, elevasi, level `ga_status`, `since.date` | Marker/status gunung api. `since.date` adalah tanggal level ditetapkan, bukan waktu pengambilan data. |
| `GET /api/v2/volcano/list/status-date` | Empat level, jumlah, nama gunung, tanggal berlaku | Ringkasan level resmi. Tidak mengubah label/status resmi. |
| `GET /api/v2/volcano/var` | Array laporan terkini per gunung: visual, deskripsi gempa vulkanik, rekomendasi, tanggal | Detail observasi resmi. `gempa.deskripsi` berupa teks, bukan deret angka untuk LSTM. |
| `GET /api/v2/volcano/ven?page=1` | `data`, `links`, `meta`; 15 kejadian/halaman, waktu UTC/lokal, koordinat, deskripsi, rekomendasi | Daftar erupsi. Pagination hanya `page`; kolom abu tidak dijamin tersedia di respons VEN. Filter tanggal menerima `code`, `start_date`, `end_date`. |
| `GET /api/v2/volcano/vona?page=1` | `data`, `links`, `meta`; 15 VONA/halaman, warna penerbangan, `vch_summit`, `vch_asl`, koordinat | Gunakan teks `description`/`vch_other` untuk konteks tinggi dan arah. Nilai numerik `vch_*` pada sampel aktual tidak konsisten semantiknya dengan uraian; jangan beri label tinggi hanya dari angka sebelum definisinya dikonfirmasi. Filter menerima `code`, `start_date`, `end_date`. |
| `GET /api/v2/earthquake-tsunami?page=1` | `data`, `links`, `meta`; 15 kajian/halaman, magnitudo, kedalaman, koordinat, intensitas, potensi tsunami, rekomendasi | Kajian gempa terasa atau magnitudo >5, bukan katalog seluruh gempa. |
| `GET /api/v2/volcano/var/filter` | Filter VAR dengan `code`, `start_date`, `end_date` | Penelusuran laporan pada rentang tanggal; rentang internal maksimal 366 hari. |
| `GET /api/v2/earthquake-tsunami/filter` | Filter dengan `start_date`, `end_date`, `search`, `page` | Pencocokan event historis; parameter mengikuti contoh Collection. |
| `GET /api/public/cap/feed` | Atom XML, 50 entri terakhir VEN/VONA pada uji aktual | Feed resmi di frontend, dengan sumber, timestamp dan disclaimer. Cache 5 menit. |
| `GET /api/public/cap/ven/{uuid}` | CAP XML: status, waktu berlaku, rekomendasi (`instruction`), `ash_height_m`, amplitudo/durasi | Kartu erupsi resmi di frontend. `active` dihitung dari `expires`; status CAP asli tetap utuh. |

Collection juga memuat endpoint detail/latest untuk VAR, VEN, VONA, press release; visual/CCTV; helicorder; gerakan tanah; dashboard; wilayah administratif; geospatial/WMS; dan CAP VONA. Endpoint tersebut belum diaktifkan. MAGMA tidak menyediakan prediksi LSTM, trajektori abu 24 jam, data angin, atau rute evakuasi pada endpoint yang dipakai. Lihat [laporan feasibility](../docs/data-feasibility-report.md) untuk hasil data aktual, batas ShakeMap, dan angin historis.

## API internal dan pemetaan frontend

| Internal | Upstream | Pemakaian |
| --- | --- | --- |
| `/api/magma/volcanoes` | `/api/v2/volcano/list` | Marker level/koordinat resmi saat respons fresh. |
| `/api/magma/status-levels` | `/api/v2/volcano/list/status-date` | Ringkasan jumlah dan label level resmi di direktori. |
| `/api/magma/reports` | `/api/v2/volcano/var` | Aktivitas kegempaan vulkanik dan rekomendasi di direktori. |
| `/api/magma/eruptions?page=1` | `/api/v2/volcano/ven` | Laporan erupsi di direktori; peta erupsi masih simulasi. |
| `/api/magma/aviation?page=1` | `/api/v2/volcano/vona` | Tinggi abu dan kode penerbangan di direktori. |
| `/api/magma/earthquakes?page=1` | `/api/v2/earthquake-tsunami` | Marker kajian gempa resmi saat respons fresh dan daftar di direktori. |
| `/api/magma/eruptions/filter?code=SMR&start_date=...&end_date=...` | `/api/v2/volcano/ven/filter` | Uji VEN historis; tanggal dan kode divalidasi backend. |
| `/api/magma/aviation/filter?code=SMR&start_date=...&end_date=...` | `/api/v2/volcano/vona/filter` | VONA untuk menghubungkan waktu/arah/tinggi pengamatan ke VEN. |
| `/api/magma/earthquakes/filter?...` | `/api/v2/earthquake-tsunami/filter` | Filter untuk pencocokan event; hasil kosong tidak diganti data simulasi. |
| `/api/magma/cap-feed` | CAP feed publik | Chyron frontend; selalu menampilkan waktu kejadian dan sumber. |
| `/api/magma/cap-eruptions/{uuid}` | CAP VEN publik | Kartu laporan erupsi resmi, rekomendasi, status, tinggi abu, waktu berlaku. |
| `/api/weather/volcanic-wind?lat=…&lng=…` | Open-Meteo Forecast API | Profil angin prakiraan di lokasi gunung pada permukaan, 850 hPa, dan 700 hPa. Cache 15 menit + fallback 1 jam. Bukan model dispersi abu. |
| `/api/weather/historical-wind/semeru-2026-07-14` | Open-Meteo Historical Forecast API | Profil historis 600/500 hPa untuk erupsi Semeru; bukan prakiraan sekarang dan belum berupa lintasan abu. |
| `/api/weather/eruption-trajectory` | Open-Meteo Forecast/Historical Forecast API | Estimasi adveksi 4 jam untuk VEN terpilih; cache grid per posisi, waktu, dan sumber. Bukan deposisi/area dampak. |
| `/api/bmkg/earthquakes/latest`, `/recent`, `/felt` | Tiga feed JSON BMKG terdokumentasi | Koordinat/kedalaman/MMI dan filename ShakeMap; panel menautkan gambar BMKG jika tersedia. Cache 5 menit, stale 30 menit. |
| `/api/impact/bmkg-felt-regions` | BMKG Dirasakan + titik administrasi Laravel Nusa/Peta Nusa (MIT) | Pencocokan MMI wilayah berdasarkan event ID yang ada pada feed BMKG; nama ambigu tidak dipetakan. |
| `/api/impact/usgs-contours/{event_id}`, `/api/impact/matched-usgs-contours` | USGS FDSN dan ShakeMap | GeoJSON kontur MMI yang terverifikasi, dengan kecocokan event ketat untuk kejadian BMKG/MAGMA. |

Setiap respons data berisi `source`, `fetched_at`, `stale`, `disclaimer`, dan `data`. CAP VEN juga memiliki `active`. `fetched_at` adalah waktu cache diisi, bukan waktu kejadian. `stale: true` harus ditampilkan sebagai data lama; `active: false` sebagai arsip laporan.

## Hasil uji dan blocker

- CAP feed publik: HTTP 200, 50 entri, `updated_at` **2026-12-12 13:55:49 WIB** pada uji terakhir.
- Detail satu CAP VEN dari feed: HTTP 200, status resmi `Actual`, rekomendasi tersedia, parameter `ash_height_m` tersedia, `sent_at` dan `expires_at` tersedia.
- Bearer token tim yang sudah ada di `.env` lokal berhasil dipindahkan ke SQLite terenkripsi, dan salinan `MAGMA_TOKEN` di `.env` telah dihapus. Token yang sama dipakai untuk seluruh uji `/api/v2` tanpa login tambahan. Dua percobaan login sebelumnya gagal; login baru **belum terverifikasi langsung** dan tidak diulang selama bearer yang valid masih tersedia, sesuai aturan penggunaan ulang token. Kegagalan login berikutnya dapat dibedakan secara aman menurut status HTTP, timeout, kesalahan jaringan, atau skema respons.
- Uji aktual `/api/v2`: 69 gunung api, 4 ringkasan level, 69 laporan observasi, halaman pertama VEN 15 dari 21.813 entri, VONA 15 dari 16.679, dan kajian gempa 15 dari 761. Keenam endpoint internal mengembalikan HTTP 200, `source` yang benar, timestamp, dan `stale: false` dari cache segar. Semua permintaan menggunakan anggaran kuota backend.
- Respons aktual menunjukkan koordinat dan level gunung api, deskripsi kegempaan vulkanik serta rekomendasi, data tinggi kolom abu VONA, dan magnitudo/kedalaman/koordinat kajian gempa tersedia pada sampel yang diuji. Ketersediaan field lain atau halaman lain tidak diasumsikan dari sampel ini.
- Uji mock backend mencakup token persisten, batas login, pencabutan bearer, cache stale, kuota bersama, allowlist endpoint, dan parsing CAP.

## Sebelum pengumpulan

Hapus file ekspor Collection JSON dari paket pengumpulan, termasuk `backend/MAGMA - OPEN API v2 (Public).postman_collection.json`. `.gitignore` mencegahnya ter-commit, tetapi **tidak** menghapusnya dari ZIP yang dibuat dari seluruh folder. Jalankan `python backend/check_submission.py --archive <berkas-submission.zip>` pada arsip final; pemeriksaan harus lulus sebelum dikirim. Tanpa `--archive`, skrip memeriksa folder kerja dan akan tetap gagal selama `.env`/database lokal masih dipakai untuk demo. Periksa kembali `git status --short`, isi arsip pengumpulan, `.env`, token, database state, dan log. Jangan push kredensial. Jika kredensial pernah bocor, laporkan ke panitia/PVMBG dan minta penonaktifan/rotasi sesuai aturan kompetisi. Lihat juga [catatan kepatuhan](../docs/magma-compliance.md).
