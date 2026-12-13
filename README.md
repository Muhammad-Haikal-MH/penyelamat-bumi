# SuaraBumi — Peta Informasi Bencana & Berita Suara

SuaraBumi adalah aplikasi web yang membantu masyarakat memantau informasi **gunung api** dan **gempa bumi** di Indonesia secara visual dan mudah dipahami. Aplikasi ini menggabungkan peta interaktif 3D, petunjuk rute evakuasi yang lebih aman, serta **presenter berita virtual** yang membacakan informasi bencana dengan suara berbahasa Indonesia dan teks layar (subtitle).

> **Catatan Penting:**
> Data aktivitas gunung api bersumber dari **MAGMA Indonesia (PVMBG)**. Fitur prakiraan aktivitas gunung api, arah sebaran abu, dan simulasi rute evakuasi di aplikasi ini adalah **alat bantu informasi/simulasi**, bukan kanal peringatan resmi dari pemerintah.

---

## 1. Penjelasan Sistem

Banyak portal informasi bencana menampilkan data dalam bentuk tabel atau istilah teknis yang sulit dipahami oleh warga biasa, lansia, atau penyandang disabilitas. SuaraBumi hadir untuk menjawab pertanyaan paling penting bagi masyarakat saat terjadi bencana:
1. **Apakah lokasi saya saat ini aman?**
2. **Apa yang sedang terjadi di gunung api atau wilayah gempa terdekat?**
3. **Ke mana saya harus pergi jika perlu mengungsi?**

Untuk menjawab kebutuhan tersebut, SuaraBumi menyediakan beberapa fitur utama:
- **Peta Bencana 3D:** Menampilkan gunung api di Indonesia beserta tingkat status resminya (*Level I Normal*, *Level II Waspada*, *Level III Siaga*, *Level IV Awas*), lokasi gempa bumi, serta perkiraan sebaran abu vulkanik berdasarkan arah angin.
- **Presenter Berita Virtual 3D:** Karakter pembawa berita di layar yang membacakan ringkasan kondisi terkini dengan suara yang jelas dan dilengkapi teks subtitle agar mudah diikuti semua usia.
- **Rute Evakuasi Aman:** Membantu mencarikan jalan keluar dari zona bahaya dengan menghindari area yang berisiko tinggi, bukan sekadar mencari jalan terpendek.
- **Prakiraan Aktivitas Gunung Api (Simulasi):** Memberikan gambaran perkiraan tren kegempaan vulkanik 24 jam ke depan untuk membantu analisis kesiapsiagaan.
- **Fitur Aksesibilitas Lengkap:** Tombol khusus di pojok kiri bawah untuk memperbesar ukuran tulisan, mengaktifkan mode kontras tinggi, mode ramah disleksia, mengurangi animasi, membacakan informasi dengan suara, dan menerima perintah suara berbahasa Indonesia.

---

## 2. Arsitektur Sistem (Cara Kerja Aplikasi)

Secara sederhana, SuaraBumi bekerja seperti sebuah stasiun berita dan pusat informasi yang terbagi menjadi empat bagian utama:

```text
[ Pengguna di Browser ]
          |
          v
1. Tampilan Web (frontend/)
   - Menampilkan peta 3D, presenter virtual, tombol suara, dan panel info
          |
          v  (meminta data terbaru)
2. Server Penghubung / Otak Aplikasi (backend/)
   - Mengambil data dari MAGMA Indonesia, BMKG, USGS, dan Open-Meteo
   - Menyimpan sementara (cache) agar akses cepat & hemat kuota API
   - Menghitung rute evakuasi aman & menyiapkan naskah berita suara
          |
          +-----------------------------+
          |                             |
          v                             v
3. Gudang Data (docker/postgres/)   4. Modul Prediksi & Suara (ai/, tts/)
   - Menyimpan peta jalan,             - Melatih model prakiraan gunung api
     riwayat laporan, & cache          - Mengubah teks berita menjadi suara
```

Penjelasan masing-masing bagian:
1. **Tampilan Web (`frontend/`):** Bagian yang dilihat langsung oleh pengguna melalui browser (HP atau komputer). Dibangun dengan teknologi web modern (Next.js, MapLibre GL untuk peta, dan Three.js untuk presenter 3D).
2. **Server Pengolah Data (`backend/`):** "Dapur utama" aplikasi yang berjalan di belakang layar menggunakan Python (FastAPI). Semua permintaan data ke pihak luar (seperti MAGMA Indonesia, BMKG, prakiraan angin Open-Meteo, dan peta gempa USGS) melewati server ini agar kredensial tetap aman dan data tersaring rapi sebelum tampil di layar pengguna.
3. **Gudang Penyimpanan (`docker/postgres/`):** Basis data PostgreSQL yang dilengkapi ekstensi peta (PostGIS). Fungsinya menyimpan data jaringan jalan untuk rute evakuasi, riwayat laporan, serta salinan data sementara (*cache*) supaya aplikasi tetap bisa diakses dengan cepat.
4. **Modul Prediksi & Suara (`ai/` dan `tts/`):**
   - Folder `ai/` berisi skrip untuk mengolah data historis dan melatih model prakiraan aktivitas gunung api.
   - Folder `tts/` berisi layanan pengubah teks menjadi suara (*Text-to-Speech*) berbahasa Indonesia untuk membantu narasi presenter.

---

## 3. Cara Penggunaan Aplikasi

### A. Untuk Pengguna Umum (Masyarakat)
1. **Buka Aplikasi:** Akses halaman web SuaraBumi melalui browser di HP atau laptop. Tampilan awal akan langsung memperlihatkan peta Indonesia yang bersih dan luas.
2. **Cek Lokasi Anda:** Gunakan kolom pencarian alamat di bagian atas atau tekan tombol **GPS** untuk melihat kondisi keamanan di sekitar posisi Anda saat ini.
3. **Pilih Topik di Menu Atas:**
   - **Erupsi:** Melihat daftar dan status gunung api di Indonesia beserta rekomendasi keselamatannya.
   - **Gempa Bumi:** Melihat informasi gempa terkini, kedalaman, dan wilayah yang merasakan guncangan.
   - **Sebaran Abu:** Melihat arah angin dan perkiraan jalur abu vulkanik saat terjadi letusan.
   - **Rute Evakuasi:** Melihat panduan jalan keluar menuju titik yang lebih aman lengkap dengan perkiraan waktu tempuh.
4. **Dengarkan Presenter Berita:** Klik tombol putar pada kotak presenter di panel samping untuk mendengarkan rangkuman berita secara otomatis lengkap dengan teks terjemahan/subtitle.
5. **Gunakan Fitur Aksesibilitas (Pojok Kiri Bawah):** Klik tombol biru di kiri bawah jika Anda ingin memperbesar huruf, mengubah warna menjadi lebih kontras, meminta aplikasi membacakan informasi yang sedang dibuka, atau memakai perintah suara.

---

### B. Untuk Menjalankan Aplikasi di Komputer (Panduan Pengelola)

Jika Anda ingin menjalankan sistem SuaraBumi dari awal di komputer lokal:

#### 1. Menyalakan Gudang Data (Database PostgreSQL + PostGIS)
Pastikan Docker sudah terpasang, lalu jalankan perintah berikut dari folder utama proyek:
```bash
docker build -t suarabumi-postgis-pgvector:pg17 docker/postgres
docker run -d --name suarabumi-pg --restart unless-stopped -e POSTGRES_USER=suarabumi -e POSTGRES_PASSWORD=sandi_anda -e POSTGRES_DB=suarabumi -p 127.0.0.1:5432:5432 -v suarabumi_pgdata:/var/lib/postgresql/data suarabumi-postgis-pgvector:pg17
docker exec suarabumi-pg psql -U suarabumi -d suarabumi -c "CREATE EXTENSION IF NOT EXISTS postgis; CREATE EXTENSION IF NOT EXISTS vector;"
```

#### 2. Menyiapkan Pengaturan Server Backend
1. Masuk ke folder `backend/`.
2. Salin file contoh `.env.example` menjadi `.env`, lalu isi `DATABASE_URL` serta kredensial `MAGMA_APP_ID` dan `MAGMA_SECRET_KEY` (jangan pernah membagikan atau menaruh kredensial ini di folder `frontend/`).
3. Pasang pustaka yang dibutuhkan:
   ```bash
   pip install -r requirements.txt
   ```
4. Jalankan server backend:
   ```bash
   uvicorn main:app --reload
   ```
   Jika berhasil, buka `http://localhost:8000/api/health` di browser dan pastikan muncul tulisan `{"status":"ok"}`.

#### 3. Menjalankan Tampilan Web (Frontend)
1. Buka terminal baru, lalu masuk ke folder `frontend/`.
2. Pastikan file `.env.local` mengarah ke alamat backend (`NEXT_PUBLIC_SUARABUMI_API_BASE_URL=http://localhost:8000`).
3. Jalankan aplikasi web:
   ```bash
   npm run dev
   ```
   (Atau `npm run start` jika menggunakan versi yang sudah di-build).
4. Buka browser dan kunjungi `http://localhost:3000`.
