# Desain Integrasi Penuh Data MAGMA & Penataan Ulang UI SuaraBumi

**Tanggal:** 12 Desember 2026  
**Status:** Disetujui saat *brainstorming* untuk masuk ke tahap perencanaan implementasi  
**Lingkup:** Backend FastAPI (`backend/`) & Frontend Next.js (`frontend/`)

---

## 1. Tujuan & Latar Belakang

SuaraBumi saat ini sudah memiliki fondasi backend FastAPI + SQLite + HTTPX yang aman untuk 8 endpoint MAGMA dan tampilan kokpit peta 3D di Next.js. Namun, sebagian besar isi halaman (Panel Detail Gunung/Gempa, naskah Presenter 3D, Info Terkini, Cek Lokasi GPS, dan Direktori) masih mengandalkan data dummy skenario Anak Krakatau September 2026, sementara banyak data resmi relevan dari `MAGMA - OPEN API v2 (Public)` belum dimanfaatkan.

Perubahan ini bertujuan untuk:
1. Menjadikan **data resmi MAGMA Indonesia, PVMBG** sebagai sumber informasi utama di Peta, Panel Detail, Cek Lokasi, Info Terkini, Direktori, dan naskah Virtual Presenter 3D.
2. Menghadirkan tampilan **satu mode umum** (menghapus toggle *Warga / Analis*) yang ramah masyarakat awam, ringkas, dan mudah dipahami.
3. Mempertahankan **seluruh fitur frontend tanpa backend** (LSTM 24 jam, simulasi trajektori & timeline abu 24 jam, partikel 3D & ShakeMap MMI, zona warna inaRISK, rute evakuasi Dijkstra vs Shortest Path, Virtual Presenter 3D + Web Speech TTS, dan Widget Aksesibilitas), kecuali **ikon dan daftar bandara yang dihapus**.
4. Mematuhi 100% aturan **MAGMA API Hackathon 2026** (tercatat di [AGENTS.md](../../../AGENTS.md)).

---

## 2. Keputusan Desain yang Disepakati

| Aspek | Keputusan |
| --- | --- |
| **Pendekatan Penyajian (Opsi A)** | Data resmi MAGMA tampil sebagai informasi utama. Fitur simulasi/prediksi demo diakses melalui **tombol simulasi khusus** di panel/chyron serta sub-tab **Simulasi Riset & Abu (Demo)** di Direktori agar tidak tercampur dengan data resmi. |
| **Domain Bencana** | Tetap fokus pada fitur yang sudah ada: **Gunung Api (Erupsi & Sebaran Abu)**, **Gempa Bumi**, dan **Cek Lokasi / Rute Evakuasi**. Bencana Gerakan Tanah tidak ditambahkan ke peta maupun direktori (hanya tampil sebagai informasi tambahan bila muncul pada hasil resmi *Location Awareness* di koordinat pengguna). |
| **Mode Tampilan** | **Tanpa toggle Warga / Analis.** Satu tampilan umum dengan bahasa Indonesia yang jelas dan mudah dipahami masyarakat. |
| **Posisi Virtual Presenter 3D + TTS** | Selalu diletakkan **di posisi paling atas**, di atas seluruh teks penjelasan pada Panel Kanan, halaman Info Terkini, dan Direktori. Naskah dibentuk dinamis dari data resmi yang sedang dibuka (atau skenario simulasi saat simulasi aktif). |
| **Ikon Bandara** | Dihapus dari peta, direktori, dan narasi/TTS. Fitur non-backend lainnya dipertahankan seluruhnya. |
| **Tombol Simulasi Adaptif di Panel Gunung Api** | Karena API MAGMA tidak menyediakan ramalan waktu erupsi/gempa di masa depan, panel membaca rekaman aktivitas aktual gunung (status Level, `has_vona`, rekaman letusan/hembusan vs gempa vulkanik di VAR) untuk menampilkan **tombol Simulasi Demo yang relevan** (simulasi erupsi & abu, simulasi gempa vulkanik, keduanya, atau keterangan stabil normal), tetap berlabel **Demo Simulasi**. |
| **Menu Info Terkini (Berita)** | Mengutamakan berita & peringatan resmi yang **sedang aktif / terbaru** dari MAGMA: Feed CAP & CAP VEN (Aktif vs Arsip), Kejadian Letusan (VEN), VONA, Kajian Gempa Bumi, **Laporan Khusus & Klarifikasi Hoaks (Press Release)**, serta statistik ringkas; dilengkapi tab/filter terpisah untuk **Simulasi Prediksi (Demo)**. |

---

## 3. Batasan & Kepatuhan Wajib (`AGENTS.md`)

1. **Backend-Only & Allowlist Ketat:** Semua pemanggilan API MAGMA wajib melewati FastAPI, menggunakan 1 pasang `MAGMA_APP_ID` / `MAGMA_SECRET_KEY` di `backend/.env` dan bearer token terenkripsi persisten di SQLite. Hanya endpoint dan parameter yang tercantum di Postman Collection resmi yang boleh didaftarkan.
2. **Cache & Kuota:** Setiap endpoint baru wajib memakai cache SQLite dan `reserve_request` agar tetap di bawah batas 50 req/menit & 4.000 req/hari serta polling >= 3 detik.
3. **Atribusi & Integritas Status:** Setiap tampilan data resmi wajib menampilkan sumber `"MAGMA Indonesia, PVMBG"`, waktu terbit/pembaruan, status data (`Cache aktif` / `Cache lama, bukan data terkini` saat `stale: true`), dan disclaimer `"SuaraBumi bukan kanal peringatan resmi PVMBG."` Status gunung api dilarang diubah atau ditafsirkan ulang sebagai status resmi.
4. **Keamanan Konten:** Respons MAGMA yang berisi HTML (`press-release` `content`, `earthquake-tsunami` `deskripsi`/`rekomendasi`) wajib dibersihkan menjadi teks aman (*HTML stripping/sanitization*) di frontend tanpa `dangerouslySetInnerHTML`. Input parameter path/query divalidasi ketat di FastAPI.

---

## 4. Arsitektur Data & Endpoint Baru (Backend FastAPI)

Semua endpoint baru di `backend/` tetap mengembalikan envelope standar `{ source, fetched_at, stale, disclaimer, data }`:

1. **Geospatial Location Awareness (Publik):**
   - `GET /api/magma/my-location?lat={lat}&lng={lng}` → upstream `GET /api/public/geohazard/my-location` (validasi koordinat numerik, kunci cache dibulatkan 3 desimal `~110 m`, TTL 1800 dtk, stale 3600 dtk).
2. **Laporan Khusus & Klarifikasi Hoaks:**
   - `GET /api/magma/press-releases?page=1&limit=10&volcode=&search=` → upstream `GET /api/v2/press-release` (TTL 600 dtk, stale 3600 dtk).
   - `GET /api/magma/press-releases/{route}` → upstream `GET /api/v2/press-release/{route}` (validasi slug `^[a-z0-9-]+$`, TTL 3600 dtk, stale 86400 dtk).
3. **Visual Monitoring CCTV & Seismik Helicorder:**
   - `GET /api/magma/visuals` → upstream `GET /api/v2/volcano/visual` (TTL 600 dtk, stale 3600 dtk).
   - `GET /api/magma/helicorders` → upstream `GET /api/v2/volcano/helicorder` (TTL 600 dtk, stale 3600 dtk).
4. **Statistik Dashboard & Detail VAR per Gunung:**
   - `GET /api/magma/statistics?period=7` → upstream `GET /api/v2/geohazard-dashboard/statistics` (`period` dibatasi `1..30`, TTL 600 dtk, stale 3600 dtk).
   - `GET /api/magma/volcanoes/{code}/reports` → upstream `GET /api/v2/volcano/var/{code}` (validasi kode gunung `^[A-Z0-9]{2,6}$`, TTL 600 dtk, stale 3600 dtk).

---

## 5. Rancangan Antarmuka & Alur Pengguna (Frontend Next.js)

### 5.1 Navbar (`FloatingPillNavbar`)
- Tab navigasi: `Peta` | `Info Terkini` | `Erupsi & Gempa` | *(kondisional)* `Rute Evakuasi`.
- Kolom pencarian alamat (Nominatim OSM + preset lokasi) dan tombol `GPS`.
- **Dihapus:** sakelar `Warga / Analis`.

### 5.2 Peta Utama (`SuaraBumiMap`) & Legenda (`MapLegendWidget`)
- Saat load awal, peta menampilkan marker resmi **69 Gunung Api** dan **Kajian Gempa Bumi** dari MAGMA (fallback ke marker demo hanya jika backend tidak tersedia/error).
- **Dihapus:** marker bandara (`AFFECTED_AIRPORTS`, `createAirportMarkerNode`).
- Klik marker resmi Gunung Api atau Gempa Bumi menerbangkan kamera peta dan langsung membuka **UnifiedSidePanel** untuk objek resmi tersebut (bukan popup teks saja).
- Simulasi Three.js (kolom abu + partikel, gelombang seismik), poligon sebaran abu 24j, ShakeMap MMI, zona inaRISK, dan rute evakuasi Dijkstra tetap berjalan penuh saat user menekan tombol simulasi demo atau mengecek rute lokasi.

### 5.3 Panel Samping Terpadu (`UnifiedSidePanel`)
Urutan konsisten dari atas ke bawah:
1. **Header Konteks:** Badge level/magnitudo + nama objek/lokasi + tombol tutup.
2. **Virtual Presenter 3D + TTS** *(selalu di paling atas sebelum teks penjelasan)*.
3. **Isi Kontekstual:**
   - **Gunung Api Resmi:** Kartu atribusi MAGMA + level & tanggal berlaku + ringkasan visual, arah angin (`klimatologi`), daftar kegempaan vulkanik (`gempa.deskripsi`), rekomendasi resmi, foto **CCTV Visual Monitoring** & thumbnail **Helicorder** (bila tersedia untuk kode gunung tersebut), serta tombol **Simulasi Demo Adaptif** (sesuai profil aktivitas gunung).
   - **Gempa Bumi Resmi:** Kartu atribusi MAGMA + magnitudo, kedalaman, lokasi, status potensi tsunami, ringkasan analisis geologi & rekomendasi (teks bersih hasil sanitasi HTML), serta tombol **Simulasi Zona Wilayah inaRISK & ShakeMap (Demo)**.
   - **Status Lokasi (GPS / Cari Alamat):** Hasil resmi **Location Awareness PVMBG** (provinsi/kabupaten, KRB Gunung Api, Kerentanan Gerakan Tanah, KRB Gempa MMI, KRB Tsunami) + jarak ke gunung aktif & kajian gempa terdekat + evaluasi terhadap simulasi aktif + tombol rute evakuasi demo.
   - **Rute Evakuasi (Demo):** Panduan *turn-by-turn* Dijkstra vs perbandingan *Shortest Path*, diberi penanda simulasi yang jelas.

### 5.4 Menu `Info Terkini` (Berita Kebencanaan User-Friendly)
Tata letak 2 kolom (desktop) / bertumpuk (mobile), dengan **Virtual Presenter 3D** sticky di kolom kanan (di atas penjelasan):
- **Bar Ringkasan Atas:** Statistik resmi MAGMA (jumlah laporan aktivitas VAR, kejadian letusan VEN, dan VONA terkini) + strip filter berita yang bersih.
- **Filter Kategori:** `Semua Resmi` | `Peringatan Aktif (CAP)` | `Letusan & Abu (VEN/VONA)` | `Gempa Bumi` | `Klarifikasi Hoaks & Laporan Khusus` | `Simulasi Prediksi (Demo)`.
- **Kartu Berita User-Friendly:**
  - *Peringatan Aktif:* Kartu sorotan dari `cap-feed` + `cap-eruptions` dengan label tegas `PERINGATAN AKTIF` vs `ARSIP LAPORAN` dan `DATA LAMA` bila stale.
  - *Kartu Kejadian (VEN, VONA, Gempa):* Hierarki visual jelas (badge jenis + waktu WIB + judul + lokasi + ringkasan bahasa sederhana + rekomendasi inti + tombol `Lihat di Peta`).
  - *Klarifikasi Hoaks & Laporan Khusus (`press-release`):* Kartu dengan label `KLARIFIKASI / LAPORAN KHUSUS`, nomor surat resmi, tanggal, dan tombol `Baca Selengkapnya` (memuat detail artikel lengkap secara aman).
  - *Simulasi Prediksi (Demo):* Terpisah di filternya sendiri berisi skenario simulasi & tombol `Demo Simulasi di Peta`.

### 5.5 Menu `Erupsi & Gempa` (Direktori)
Menggunakan 3 sub-tab sesuai Opsi A:
1. **`Gunung Api (MAGMA)`:** Ringkasan 4 level dari `status-levels`, filter per level, seluruh daftar gunung resmi dengan pencarian nama/provinsi, info arah angin & visual, tombol `Lihat di Peta` dan tombol simulasi demo adaptif.
2. **`Gempa Bumi (MAGMA)`:** Daftar kajian gempa resmi dengan badge magnitudo/kedalaman/tsunami, ringkasan & rekomendasi bersih, tombol `Lihat di Peta` dan tombol `Simulasi ShakeMap & inaRISK (Demo)`.
3. **`Simulasi Riset & Abu (Demo)`:** Menampung grafik **Prediksi Kegempaan LSTM 24j** (`LstmForecastChart`), **Timeline Sebaran Abu T+00..T+24j** (`AshTimelineChart`), dan daftar 15 kecamatan terdampak simulasi (tanpa bandara), dengan penanda tegas sebagai data simulasi.

---

## 6. Kriteria Keberhasilan & Verifikasi

- Seluruh unit test backend lulus (`python -m unittest discover -s backend/tests`).
- Frontend bebas error TypeScript (`npx tsc --noEmit`), lint (`npm run lint`), dan build produksi (`npm run build`).
- Pemeriksaan kepatuhan manual: tidak ada kredensial di frontend, tidak ada `dangerouslySetInnerHTML`, semua blok MAGMA mencantumkan `"MAGMA Indonesia, PVMBG"`, timestamp, dan disclaimer, ikon bandara hilang, toggle Warga/Analis hilang, Presenter 3D selalu di atas teks penjelasan, dan seluruh fitur demo/simulasi tetap berfungsi.
