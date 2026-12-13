# Panduan Ringan: Menjalankan di VPS

Semua angka di bawah diukur di laptop pengembangan pada 13 Desember 2026. CPU VPS umumnya lebih lambat per inti, jadi anggap waktu sintesis suara bisa 2–3 kali lebih lama.

## Yang perlu dan tidak perlu diunggah

| Komponen | Perlu di VPS? | Ukuran / beban terukur |
| --- | --- | --- |
| Frontend | Ya, sebagai **situs statis** | 7,9 MB (34 berkas), termasuk avatar 4,5 MB. Tanpa proses Node |
| Backend FastAPI | Ya | RAM sekitar 32 MB saat diam, venv 135 MB |
| PostgreSQL + PostGIS + pgvector | Ya | RAM sekitar 150 MB, image 734 MB, isi basis data sekitar 124 MB (graf jalan Cianjur 215 ribu ruas, ShakeMap, cache, data harian gempa) |
| Layanan suara Piper | Opsional (suara browser tetap jadi cadangan) | **RAM sekitar 360 MB**, venv 166 MB, model 60 MB. Bagian paling berat |
| pgAdmin | Tidak | 263 MB RAM; hanya untuk pengembangan |
| `ai/.venv` (PyTorch) | Tidak | 689 MB; hanya untuk melatih ulang model. Model hasil latih (`ai/artifacts/`) cukup |
| `data/datasets/` | Tidak | 79 MB bahan mentah; jangan ikut dikirim |
| `frontend/node_modules` dan server dev Next.js | Tidak | Dev server memakai sekitar 1,6 GB RAM; produksi tidak memerlukannya |

Total yang berjalan terus: sekitar 0,6 GB RAM dengan suara Piper, sekitar 0,25 GB tanpanya. **VPS 2 vCPU dan 2 GB RAM cukup**; 1 GB hanya cukup bila Piper dimatikan.

## Beban sintesis suara

Pada satu inti CPU laptop, menyintesis 18,7 detik narasi memakan sekitar 1,7 detik (sekitar 10 kali lebih cepat dari waktu nyata). Pada vCPU VPS, perkirakan 3–5 kali waktu nyata, jadi narasi 30 detik butuh sekitar 6–10 detik untuk pertama kali. Hasil disimpan di memori (24 entri) sehingga pemutaran ulang langsung. Pengamanan yang sudah ada: maksimal 2 sintesis bersamaan, teks dibatasi 1.500 karakter. Endpoint `/api/tts/narrate` memakai CPU, jadi di VPS publik beri batas laju di Nginx (contoh di bawah).

## Frontend sebagai situs statis

```bash
cd frontend
NEXT_PUBLIC_SUARABUMI_API_BASE_URL="" NEXT_EXPORT=1 npm run build
# hasil statis ada di frontend/.next-prod (index.html, _next, models)
```
Nilai kosong membuat browser memanggil `/api/...` pada alamat yang sama dengan situsnya, sehingga tidak ada masalah CORS. Salin isi `.next-prod` (tanpa `cache` dan `server`) ke `/var/www/suarabumi`.

## Nginx (HTTPS wajib untuk demo daring)

```nginx
limit_req_zone $binary_remote_addr zone=tts:5m rate=6r/m;

server {
    listen 443 ssl http2;
    server_name contoh.domain.id;
    # ssl_certificate ... (misalnya Let's Encrypt)

    root /var/www/suarabumi;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_read_timeout 90s;
    }
    location = /api/tts/narrate {
        limit_req zone=tts burst=6 nodelay;
        proxy_pass http://127.0.0.1:8000;
        proxy_read_timeout 90s;
    }
    location / { try_files $uri $uri/ /index.html; }
}
```

## Menjalankan layanan

```bash
# Basis data (satu kali bangun): docker build -t suarabumi-postgis-pgvector:pg17 docker/postgres
docker run -d --name suarabumi-pg --restart unless-stopped -e POSTGRES_USER=suarabumi -e POSTGRES_PASSWORD=<sandi-kuat> \
  -e POSTGRES_DB=suarabumi -p 127.0.0.1:5432:5432 -v suarabumi_pgdata:/var/lib/postgresql/data suarabumi-postgis-pgvector:pg17

# Backend (tanpa --reload di produksi)
cd backend && .venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8000 --workers 1

# Suara (opsional)
tts/.venv/bin/python tts/piper_server.py
```
Pada Linux, jalur venv adalah `bin/`, bukan `Scripts/`. Pasang ulang dependensi di VPS (`pip install -r requirements.txt`); jangan menyalin `.venv` dari Windows.

Isi `backend/.env` di VPS: `DATABASE_URL`, `MAGMA_APP_ID`, `MAGMA_SECRET_KEY`, `FRONTEND_ORIGIN=https://contoh.domain.id`, dan (bila memakai suara) `VOICESTUDIO_BASE_URL=http://127.0.0.1:5002`. Jangan unggah `.env` lokal Anda dan jangan masukkan kredensial ke repositori.

## Data yang harus ikut dipindahkan ke basis data VPS

Basis data VPS baru kosong. Pindahkan atau buat ulang:

- Token MAGMA dibuat sendiri saat login pertama. Ingat batas satu login per jam, dan kredensial kedaluwarsa 14 Desember 2026 pukul 07.00 WIB.
- Graf jalan, ShakeMap, dan data harian gempa: `pg_dump` dari basis data lokal lalu `psql` di VPS, atau jalankan ulang perintah impor di `docs/evaluasi-routing.md` dan skrip `ai/collect_magma_var.py`.
- Berkas model prakiraan: salin folder `ai/artifacts/` (tidak memerlukan PyTorch di VPS).

## Beban di sisi pengunjung

Halaman pertama memuat sekitar 0,5 MB JavaScript dan avatar 4,5 MB. Animasi presenter digambar di browser (WebGL dan kanvas 2D); laju gambar diturunkan saat presenter diam, saat tab tersembunyi, atau saat "kurangi gerakan" aktif. Pada ponsel lama, animasi bisa terasa berat; tombol "Ciutkan" pada presenter menghentikan penggambarannya.

## Pemasangan nyata di CloudPanel tanpa Docker (13 Desember 2026)

Akun situs CloudPanel tidak punya sudo atau Docker, jadi semuanya dipasang di rumah akun (`~/suarabumi`):

- **Basis data**: PostgreSQL 17 + PostGIS + pgvector dari conda-forge (micromamba), hanya `127.0.0.1:15432`. Kata sandi acak ada di `~/suarabumi/secrets.env` (izin 600).
- **Backend**: `uvicorn` di `127.0.0.1:8090`, port yang diteruskan CloudPanel. Dengan `STATIC_DIR` di `backend/.env`, backend sekaligus menyajikan situs statis, sehingga Vhost tidak perlu diubah. Rute `/api/*` selalu diutamakan.
- **Mode arsip**: `MAGMA_ARCHIVE_ONLY=1` dan tanpa `MAGMA_APP_ID/SECRET_KEY`. Endpoint ber-token memakai arsip PostgreSQL berlabel arsip. Endpoint publik tanpa token (feed CAP, cek lokasi) tetap menyegarkan data langsung, dengan batas 20 per menit dan 1.000 per hari.
- **Penjaga**: cron tiap menit dan saat reboot menjalankan `~/suarabumi/bin/ensure-running.sh` (database lalu backend).
- **Avatar**: `NEXT_PUBLIC_PRESENTER_MODEL_URL=""` saat build membuat panel presenter memakai audio dan subtitle saja, tanpa meminta `presenter.glb` (izin redistribusinya belum jelas).
- **Cek lokasi**: endpoint MAGMA `my-location` kadang menggantung. Backend mencoba hingga 3 kali dengan batas 7 detik, tiap percobaan dihitung ke kuota.
- **Memulai ulang**: gunakan `pkill -u suarabumi -f "[u]vicorn main:app"` (tanda kurung mencegah perintah mematikan sesinya sendiri), lalu jalankan `ensure-running.sh`.

Build statis untuk mode ini: `NEXT_PUBLIC_SUARABUMI_API_BASE_URL="" NEXT_PUBLIC_PRESENTER_MODEL_URL="" NEXT_EXPORT=1 npm run build`.
