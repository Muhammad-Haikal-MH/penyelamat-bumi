# Menghubungkan Voice Studio ke Presenter

Presenter virtual SuaraBumi mencoba **Voice Studio lokal** lebih dulu. Jika Voice Studio tidak diatur atau tidak merespons, presenter otomatis memakai suara browser (Web Speech API), lalu subtitle bertimer. Lencana di panel presenter menunjukkan mode yang aktif: `VOICESTUDIO`, `TTS ID`, atau `SUBTITLE`.

Browser tidak pernah memanggil Voice Studio langsung. Alurnya: browser → backend SuaraBumi (`POST /api/tts/narrate`) → Voice Studio lokal. Backend hanya menerima alamat lokal atau jaringan privat (loopback, `192.168.x.x`, `10.x.x.x`, `localhost`), tidak mengikuti redirect, membatasi teks 1.500 karakter dan audio 15 MB, serta menyimpan hasil narasi di memori agar teks yang sama tidak disintesis ulang.

## Suara lokal natural bawaan (Piper), tanpa Voice Studio

Selama Voice Studio tim belum tersedia, proyek ini membawa layanan suara lokal berbasis **Piper** dengan model suara pembaca berita bahasa Indonesia (`id_ID-news_tts-medium`). Layanan ini berjalan di lingkungan Python terpisah (`tts/.venv`) agar tidak bercampur dengan backend, dan hanya mendengarkan `127.0.0.1`.

Menjalankan (di terminal ketiga, selain backend dan frontend):

```bash
cd /c/xampp/htdocs/hackathon
tts/.venv/Scripts/python tts/piper_server.py
```

Backend sudah diarahkan ke layanan ini lewat `backend/.env` (`VOICESTUDIO_BASE_URL=http://127.0.0.1:5002`). Jika layanan ini tidak dijalankan, presenter otomatis memakai suara browser. Cek: http://127.0.0.1:5002/health.

Yang membuat suara lebih natural, bukan sekadar mesinnya:

- **Normalisasi teks** (`backend/tts_text.py`, aktif untuk mesin apa pun): "Level 3" dibaca "level tiga", "1.320 mdpl" dibaca "seribu tiga ratus dua puluh meter di atas permukaan laut", "M 5,6" dibaca "magnitudo lima koma enam", "13.30 WIB" dibaca "pukul tiga belas lewat tiga puluh menit Wib", tanggal ISO dibaca "dua belas Desember dua ribu dua puluh enam", dan singkatan seperti PVMBG dieja "pe ve em be ge". Matikan dengan `VOICESTUDIO_NORMALIZE_TEXT=false` bila Voice Studio Anda sudah melakukannya sendiri.
- **Sintesis per kalimat dengan jeda**: 0,32 detik setelah titik dan 0,16 detik setelah koma, sehingga ritmenya seperti pembaca berita.
- **Pengolahan audio** (`tts/audio_polish.py`): hening di awal dan akhir tiap kalimat dipotong, ujung kalimat diberi *fade* agar tidak berderak, jeda diisi desis latar sangat halus (hening digital total terdengar tidak alami), kalimat disambung dengan *crossfade*, lalu kenyaringan disamakan ke sekitar −17 dBFS RMS dengan pembatas lembut. Hasil ukur pada narasi uji: tanpa bunyi klik, puncak sekitar −2 dBFS.
- **Parameter ekspresi** yang bisa Anda setel saat menjalankan layanan: `--length-scale` (kecepatan; 1,05 sedikit lebih lambat dari bawaan), `--noise-scale` (variasi nada; naikkan agar kurang datar), `--noise-w` (variasi irama), `--sentence-pause`, `--comma-pause`. Nilai bawaan saat ini: kecepatan 1,05, `--noise-scale 0.6`, `--noise-w 0.45`.

Contoh menyetel lebih lambat dan lebih ekspresif:

```bash
tts/.venv/Scripts/python tts/piper_server.py --length-scale 1.12 --noise-scale 0.7 --noise-w 0.7
```

### Batasan yang jujur

- Saya tidak dapat mendengar hasilnya; yang bisa saya ukur hanya hal teknis (kenyaringan, bunyi klik, jeda). Penilaian "natural atau tidak" harus Anda lakukan sendiri dengan telinga, misalnya lewat perintah `curl` di bagian "Menguji tanpa browser".
- Piper kualitas *medium* terdengar jelas lebih baik daripada suara robot klasik, tetapi tetap sintetis dan hanya punya satu suara (pria/wanita tidak bisa dipilih). Suara cloud neural atau model besar yang dilatih ekspresif umumnya lebih natural. Voice Studio tim bila lebih bagus tinggal dipasang menggantikannya.
- Model ini dilatih dari data yang berlisensi **CC BY-NC-SA 4.0 (non-komersial, share-alike)**. Di Hugging Face model diberi tag "MIT", tetapi kartu modelnya menyebut lisensi data latih itu. Untuk lomba non-komersial pemakaiannya wajar, namun tidak boleh dianggap bebas dipakai komersial. Jangan sertakan berkas model di paket pengumpulan tanpa menyebut lisensinya; berkas model sudah dikecualikan dari Git. Kartu modelnya disimpan di `data/models/piper-id/MODEL_CARD.txt`.
- Piper (paket `piper-tts` 1.9.1) berlisensi GPL-3.0. Karena dijalankan sebagai proses terpisah lewat HTTP dan tidak ditautkan ke kode backend, aplikasi tidak terikat GPL, tetapi paket ini harus dicatat sebagai komponen pihak ketiga.

## Langkah

1. Jalankan Voice Studio di laptop ini dan catat alamatnya, misalnya `http://127.0.0.1:5002`.
2. Buka `backend/.env` dan isi bagian VoiceStudio. Minimal:
   ```
   VOICESTUDIO_BASE_URL=http://127.0.0.1:5002
   VOICESTUDIO_PATH=/tts
   ```
3. Simpan. Backend (`uvicorn --reload`) memuat ulang otomatis.
4. Cek: buka http://localhost:8000/api/tts/status. Hasilnya harus `"available": true`. Bila `false`, bidang `detail` menjelaskan penyebabnya.
5. Muat ulang halaman, buka Info Terkini atau Erupsi & Gempa, lalu klik **Putar Berita**. Lencana berubah menjadi `VOICESTUDIO`.

## Menyesuaikan dengan API Voice Studio Anda

Semua pengaturan ada di `backend/.env`. Cocokkan dengan cara Voice Studio Anda menerima permintaan dan membalas.

| Variabel | Arti | Contoh |
| --- | --- | --- |
| `VOICESTUDIO_BASE_URL` | Alamat dasar. Kosong berarti fitur mati | `http://127.0.0.1:5002` |
| `VOICESTUDIO_PATH` | Path endpoint sintesis | `/api/tts` |
| `VOICESTUDIO_METHOD` | `POST` atau `GET` | `POST` |
| `VOICESTUDIO_SEND_AS` | `json`, `form`, atau `query` | `json` |
| `VOICESTUDIO_TEXT_FIELD` | Nama bidang untuk teks | `text` atau `input` |
| `VOICESTUDIO_EXTRA_JSON` | Bidang tambahan yang selalu dikirim (JSON satu baris) | `{"language":"id","speaker":"ayu"}` |
| `VOICESTUDIO_RESPONSE` | `audio` bila balasannya langsung berkas audio; `json_base64` bila audio ada di JSON dalam base64; `json_url` bila JSON berisi tautan ke audio | `audio` |
| `VOICESTUDIO_AUDIO_FIELD` | Lokasi audio di JSON, dengan titik untuk bersarang | `result.audio` |
| `VOICESTUDIO_API_KEY`, `VOICESTUDIO_API_KEY_HEADER` | Bila Voice Studio memakai kunci. Header `Authorization` otomatis diberi awalan `Bearer ` | `X-API-Key` |
| `VOICESTUDIO_TIMEOUT_SECONDS` | Batas waktu sintesis | `60` |

Contoh untuk Voice Studio yang menerima `POST /api/tts` dengan `{"input": "...", "voice": "id-female"}` dan membalas JSON `{"data": {"wav": "<base64>"}}`:

```
VOICESTUDIO_BASE_URL=http://127.0.0.1:5002
VOICESTUDIO_PATH=/api/tts
VOICESTUDIO_TEXT_FIELD=input
VOICESTUDIO_EXTRA_JSON={"voice":"id-female"}
VOICESTUDIO_RESPONSE=json_base64
VOICESTUDIO_AUDIO_FIELD=data.wav
```

## Menguji tanpa browser

```bash
curl -X POST http://localhost:8000/api/tts/narrate -H "Content-Type: application/json" -d '{"text":"Uji suara SuaraBumi."}' -o uji.wav
```
Jika `uji.wav` bisa diputar, backend dan Voice Studio sudah cocok.

## Kalau tidak berhasil

- **`available: false`, "belum diatur"**: `VOICESTUDIO_BASE_URL` kosong atau `.env` belum tersimpan.
- **"harus mengarah ke mesin lokal"**: alamat bukan localhost atau jaringan privat. Ini disengaja demi keamanan.
- **503 "tidak dapat dijangkau atau membalas format tak dikenal"**: periksa port, path, nama bidang teks, dan `VOICESTUDIO_RESPONSE`. Cara cepat: panggil Voice Studio langsung dengan `curl` dan lihat bentuk balasannya.
- **503 "bukan berkas audio"**: balasan Voice Studio bukan WAV, MP3, OGG, atau FLAC (mungkin JSON). Ubah `VOICESTUDIO_RESPONSE`.
- Di Git Bash, jangan memberi nilai berawalan `/` lewat variabel lingkungan di baris perintah (misalnya `VOICESTUDIO_PATH=/tts uvicorn ...`), karena Git Bash mengubahnya menjadi path Windows. Pakai file `.env`.

## Status pengujian

Adaptor ini diuji dengan **Voice Studio tiruan** (server lokal sederhana) pada tiga mode balasan, penolakan alamat non-lokal, batas input, cache, dan alur presenter di browser. **Belum diuji terhadap Voice Studio asli tim**, karena spesifikasi API-nya belum tersedia. Jika bentuk permintaan atau balasannya berbeda dari variabel di atas, kirimkan contoh `curl` Voice Studio Anda dan adaptornya bisa disesuaikan.

Suara yang diperdengarkan tetap berisi teks dari data resmi yang tampil di layar. Narasi simulasi harus tetap berlabel simulasi.
