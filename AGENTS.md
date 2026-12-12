# Aturan Wajib Agen — MAGMA API Hackathon 2026 (SuaraBumi)

Dokumen ini mengikat seluruh agen/asisten yang bekerja di repositori ini berdasarkan **Peraturan dan Ketentuan** serta **Ketentuan Teknis dan Keamanan MAGMA API Hackathon 2026** (PVMBG - Badan Geologi - Kementerian ESDM). Aturan ini tidak boleh dilanggar dalam kondisi apa pun.

## 1. Kredensial, Token & Arsitektur Server-Side
- Gunakan hanya **1 pasang kredensial tim** (`MAGMA_APP_ID` dan `MAGMA_SECRET_KEY`) di `backend/.env`.
- **DILARANG** menaruh `Secret Key`, `App ID`, atau `Bearer Token` di kode sumber, riwayat Git, repositori publik, atau sisi klien (`frontend/`, `NEXT_PUBLIC_*`, browser).
- Seluruh panggilan login dan API MAGMA wajib melalui server backend (`FastAPI`), tidak pernah langsung dari browser/client.
- `Bearer Token` berlaku hingga masa langganan berakhir/dinonaktifkan. **Wajib disimpan persisten & terenkripsi** di sisi server (SQLite) dan dipakai ulang lintas request/restart.
- Permintaan login (`POST /api/login/stakeholder`) dibatasi paling banyak **1 kali per jam (3600 detik)**, termasuk jika gagal.
- Sediakan `.env.example` dan pastikan `.env`, `*.sqlite3*`, `*.postman_collection.json`, serta `*.log` tidak pernah ter-commit atau masuk ke arsip pengumpulan final.

## 2. Batas Penggunaan API, Cache & Larangan Pengujian
- **Wajib menerapkan cache** di backend dan menjaga interval polling **>= 3 detik** (jangan membebani layanan API MAGMA secara tidak wajar).
- Patuhi kuota resmi dan batas anggaran aman backend (default 50 req/menit dan 4.000 req/hari di bawah batas resmi 60/menit dan 5.000/hari).
- **Allowlist ketat:** Hanya akses endpoint dan parameter yang tercantum resmi dalam Postman Collection `MAGMA - OPEN API v2 (Public)`.
- **DILARANG** melakukan *scanning*, *fuzzing*, *brute force*, *penetration testing*, bypass autentikasi/otorisasi/rate-limit, atau tindakan DoS terhadap API MAGMA / sistem PVMBG.

## 3. Keamanan Aplikasi & Pengumpulan
- Demo daring (jika dideploy) **wajib menggunakan HTTPS**.
- Validasi seluruh input pengguna (serta tipe & ukuran berkas bila ada upload). Jangan sediakan fitur unggah berkas atau admin tanpa autentikasi.
- Pastikan seluruh dependensi bersih/teraudit (`npm audit` & `pip-audit`) dan catat komponen pihak ketiga beserta nama, versi, sumber, serta lisensinya.
- Catat penggunaan asisten AI beserta kegunaannya untuk dokumentasi pengumpulan final (batas pengumpulan: **sebelum 14 Desember 2026**).

## 4. Akurasi, Atribusi & Etika Informasi Kebencanaan
- Setiap tampilan informasi kebencanaan dari MAGMA **WAJIB** mencantumkan:
  1. Sumber informasi: `"MAGMA Indonesia, PVMBG"`
  2. Waktu informasi diterbitkan atau terakhir diperbarui
  3. Keterangan bahwa aplikasi **bukan merupakan kanal peringatan resmi PVMBG**
- Status dan tingkat aktivitas gunung api **wajib 100% sesuai** dengan sumber resmi MAGMA. **DILARANG** mengubah, menafsirkan ulang, atau memprakirakan status/tingkat aktivitas gunung api lalu menyajikannya sebagai status resmi.
- Data cache cadangan (`stale: true`) **wajib menampilkan waktu pembaruan dan status data lama/arsip**; dilarang ditampilkan sebagai data terkini.
- **DILARANG** menggunakan logo PVMBG, Badan Geologi, atau Kementerian ESDM dengan cara yang memberi kesan bahwa SuaraBumi adalah layanan resmi pemerintah.
- Fitur simulasi/prediksi/demo (LSTM, trajektori abu, inaRISK mock, rute Dijkstra demo) harus dipisahkan dan diberi label simulasi/demo secara eksplisit agar tidak menyesatkan.

## 5. Komponen Open Source
- Seluruh library, framework, SDK, runtime, basis data, dan dataset yang dijalankan aplikasi wajib berbasis **open source** berlisensi jelas (kecuali komponen wajib OS/platform atau layanan runtime proprietary yang punya alternatif open source pengganti / izin tertulis panitia).
