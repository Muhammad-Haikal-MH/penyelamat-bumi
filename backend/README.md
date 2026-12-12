# Integrasi MAGMA SuaraBumi

Sumber spesifikasi: Postman Collection **MAGMA - OPEN API v2 (Public)** yang disediakan untuk proyek ini, mengacu pada [dokumentasi MAGMA](https://documenter.getpostman.com/view/8106830/2sBY4Mu1rW). Base URL terverifikasi: `https://vsi.esdm.go.id/data`. Semua akses MAGMA melewati FastAPI; frontend hanya mengakses `/api/magma/*` milik SuaraBumi.

## Menjalankan

1. Pasang `pip install -r requirements.txt` dari direktori `backend`.
2. Simpan satu pasang kredensial tim sebagai `MAGMA_APP_ID` dan `MAGMA_SECRET_KEY` di `backend/.env` (lihat `.env.example`). Jangan gunakan `NEXT_PUBLIC_` untuk keduanya.
3. Jalankan `uvicorn main:app --reload` dari direktori `backend`. Jalankan frontend Next.js dengan `NEXT_PUBLIC_SUARABUMI_API_BASE_URL=http://localhost:8000`.
4. Cek `GET /api/health` dan `GET /api/magma/status`.

Token disimpan terenkripsi di `backend/.state/magma.sqlite3` dan dipakai ulang lintas request/restart. **Satu jam adalah batas frekuensi login, bukan masa berlaku token.** Collection menyatakan token berlaku selama langganan App ID; `expired_at` menandai hari terakhir berlaku dan penonaktifan kredensial dapat mengakhirinya lebih cepat. Percobaan login, termasuk yang gagal, dibatasi satu kali per 3600 detik oleh backend. Jangan menghapus state token saat restart.

Cache dan penghitung kuota juga disimpan dalam SQLite yang sama sehingga dibagi oleh proses pada satu host. Batas resmi `/api/v2` adalah 60 request/menit dan 5.000/hari (reset 00.00 UTC); anggaran default aplikasi 50/menit dan 4.000/hari memberi ruang bagi penggunaan lain dengan kredensial tim. Request mendapat timeout 25 detik. Kegagalan upstream memakai cache hanya selama jendela fallback dan selalu mengembalikan `stale: true`; data yang melewati jendela itu menghasilkan 503. Frontend memeriksa feed tiap 5 menit dan data lain tiap 10 menit, jauh di atas batas polling minimum 3 detik. Untuk beberapa host, SQLite lokal tidak cukup: gunakan store bersama transaksional sebelum menambah replika.

## Inventaris endpoint relevan

Semua path di bawah relatif terhadap base URL. Endpoint `/api/v2` memakai bearer; CAP publik tidak memerlukan token. Hanya path yang tercantum di Collection yang didaftarkan.

| Endpoint resmi | Bentuk dan data utama | SuaraBumi / batasan |
| --- | --- | --- |
| `POST /api/login/stakeholder?app_id=…&secret_key=…` | `token`, `type`, `days_remaining`, `expired_at` | Modul autentikasi backend saja; tidak pernah dikirim ke frontend. |
| `GET /api/v2/volcano/list` | Array tanpa pagination: kode, nama, koordinat, elevasi, level `ga_status`, `since.date` | Marker/status gunung api. `since.date` adalah tanggal level ditetapkan, bukan waktu pengambilan data. |
| `GET /api/v2/volcano/list/status-date` | Empat level, jumlah, nama gunung, tanggal berlaku | Ringkasan level resmi. Tidak mengubah label/status resmi. |
| `GET /api/v2/volcano/var` | Array laporan terkini per gunung: visual, deskripsi gempa vulkanik, rekomendasi, tanggal | Detail observasi resmi. `gempa.deskripsi` berupa teks, bukan deret angka untuk LSTM. |
| `GET /api/v2/volcano/ven?page=1` | `data`, `links`, `meta`; 15 kejadian/halaman, waktu UTC/lokal, koordinat, deskripsi, rekomendasi | Daftar erupsi. Pagination hanya `page`; kolom abu tidak dijamin tersedia di respons VEN. |
| `GET /api/v2/volcano/vona?page=1` | `data`, `links`, `meta`; 15 VONA/halaman, warna penerbangan, `vch_summit`, `vch_asl`, koordinat | Tinggi abu dan informasi penerbangan. Angka di atas puncak dan di atas permukaan laut harus dibedakan. |
| `GET /api/v2/earthquake-tsunami?page=1` | `data`, `links`, `meta`; 15 kajian/halaman, magnitudo, kedalaman, koordinat, intensitas, potensi tsunami, rekomendasi | Kajian gempa terasa atau magnitudo >5, bukan katalog seluruh gempa. |
| `GET /api/public/cap/feed` | Atom XML, 50 entri terakhir VEN/VONA pada uji aktual | Feed resmi di frontend, dengan sumber, timestamp dan disclaimer. Cache 5 menit. |
| `GET /api/public/cap/ven/{uuid}` | CAP XML: status, waktu berlaku, rekomendasi (`instruction`), `ash_height_m`, amplitudo/durasi | Kartu erupsi resmi di frontend. `active` dihitung dari `expires`; status CAP asli tetap utuh. |

Collection juga memuat endpoint detail/filter/latest untuk VAR, VEN, VONA dan kajian gempa; press release; visual/CCTV; helicorder; gerakan tanah; dashboard; wilayah administratif; geospatial/WMS; dan CAP VONA. Semua itu belum diaktifkan karena fitur tahap ini tidak memerlukannya. MAGMA tidak menyediakan prediksi LSTM, trajektori abu 24 jam, data angin, atau rute evakuasi pada endpoint yang dipakai. Fitur simulasi tersebut tetap berlabel demo.

## API internal dan pemetaan frontend

| Internal | Upstream | Pemakaian |
| --- | --- | --- |
| `/api/magma/volcanoes` | `/api/v2/volcano/list` | Marker level/koordinat resmi saat respons fresh. |
| `/api/magma/status-levels` | `/api/v2/volcano/list/status-date` | Ringkasan jumlah dan label level resmi di direktori. |
| `/api/magma/reports` | `/api/v2/volcano/var` | Aktivitas kegempaan vulkanik dan rekomendasi di direktori. |
| `/api/magma/eruptions?page=1` | `/api/v2/volcano/ven` | Laporan erupsi di direktori; peta erupsi masih simulasi. |
| `/api/magma/aviation?page=1` | `/api/v2/volcano/vona` | Tinggi abu dan kode penerbangan di direktori. |
| `/api/magma/earthquakes?page=1` | `/api/v2/earthquake-tsunami` | Marker kajian gempa resmi saat respons fresh dan daftar di direktori. |
| `/api/magma/cap-feed` | CAP feed publik | Chyron frontend; selalu menampilkan waktu kejadian dan sumber. |
| `/api/magma/cap-eruptions/{uuid}` | CAP VEN publik | Kartu laporan erupsi resmi, rekomendasi, status, tinggi abu, waktu berlaku. |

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
