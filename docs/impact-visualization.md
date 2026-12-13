# Visualisasi dampak kejadian terpilih

Implementasi diuji ulang 13 Desember 2026. Peta dan sidebar memakai `impactEvent` yang sama di Zustand. Memilih marker/kejadian lain membersihkan layer dan konteks sebelumnya. Riwayat gunung memakai `ga_code` gunung terpilih untuk filter VAR/VEN; gempa regional memakai koordinat gunung dan katalog USGS/BMKG. VAR adalah agregat kegempaan vulkanik, bukan daftar gempa individual.

## Alur data

| Demo | Sumber utama | Fallback | Yang terlihat di peta |
| --- | --- | --- | --- |
| Gempa USGS | `/api/impact/usgs-contours/{event_id}` mengambil `cont_mi.json` atau `cont_mmi.json` dari produk ShakeMap event yang tepat | Episentrum bila kontur tidak ada | Garis kontur MMI, legenda, versi produk dan waktu pembaruan |
| Gempa MAGMA/BMKG | `/api/impact/matched-usgs-contours` mencari event USGS dalam ±3 menit/50 km/±0,5 M, lalu menerima hanya kecocokan ≤120 detik, ≤30 km, ≤0,4 M | BMKG `/api/impact/bmkg-felt-regions` berdasarkan ID di feed `gempadirasakan.json`; jika tak ada, episentrum saja | Kontur USGS bila cocok, atau marker MMI dengan label wilayah resmi |
| Erupsi VEN | `/api/weather/eruption-trajectory` memakai waktu, koordinat, elevasi dan tinggi kolom laporan VEN; Open-Meteo Historical Forecast untuk arsip atau Forecast untuk kejadian baru | Arah abu teramati di VEN tanpa jarak | Kolom 3D skematis dengan tinggi laporan (lebar simbol bukan sebaran abu), lintasan adveksi 4 jam, penanda posisi dan slider waktu; atau panah arah teramati |

Kontur USGS adalah estimasi guncangan ShakeMap. Marker BMKG berada pada titik acuan kabupaten/kota dari dataset Laravel Nusa/Peta Nusa berlisensi MIT; marker tidak menyatakan luas wilayah atau pusat intensitas. Teks `Dirasakan` yang tidak cocok secara tunggal tetap ditampilkan sebagai teks dan tidak digambar. Contoh: `III Bima` ambigu antara kabupaten dan kota.

Saat Demo kejadian dimulai, rute dan simulasi lokasi yang sebelumnya aktif dibersihkan. Jika pengguna membuka analisis lokasi pada kejadian terpilih, panel menjelaskan bahwa data saat ini belum cukup untuk menetapkan paparan abu atau MMI tepat di titik pengguna; panel tidak memakai hasil skenario lama sebagai hasil kejadian resmi.

Lintasan erupsi menghitung adveksi parcel pada ketinggian puncak kolom yang dilaporkan, interpolasi komponen angin timur/utara di antara jam dan ketinggian geopotensial, lalu mengambil ulang grid model di setiap posisi per jam selama empat jam. Model Open-Meteo `Best Match` tidak dipin; perubahan ketinggian abu, turbulensi, deposisi, konsentrasi dan area pasti terdampak tidak dimodelkan. Jika lapisan tidak mengapit ketinggian puncak atau sumber gagal, backend mengembalikan 503 dan UI memakai arah pengamatan VEN bila ada.

## Pemeriksaan aktual dan batas

- `POST /api/login/stakeholder` tidak dipanggil selama pekerjaan ini. Panggilan MAGMA tetap lewat backend/cache/allowlist existing; token tidak dibaca atau ditulis di frontend.
- MAGMA menolak filter VAR/VEN dengan `end_date` pada hari yang sama (`422`, `Date must be before today`). UI kini mengakhiri rentang default pada hari sebelumnya dan backend memvalidasi syarat itu sebelum meneruskan permintaan. Kejadian hari ini tetap diperoleh dari feed terbaru tanpa filter tanggal.
- BMKG `gempadirasakan.json` untuk kejadian 11 Desember 2026 15:26 WIB melaporkan `III-IV Bener Meriah, III-IV Aceh Tengah`. Endpoint internal mengembalikan dua marker cocok dan `stale=false` saat diuji.
- USGS `us7000ir9t` memiliki 12 fitur kontur MMI GeoJSON pada produk ShakeMap yang diuji. Pencocokan ketat dari waktu 21 November 2022 06:21:07 UTC, koordinat -6.836/106.9968, M5.6 mengembalikan event yang sama dan 12 kontur. Ini kandidat demo gempa historis; produk USGS harus tetap diberi atribusi dan versi jika tersedia.
- Erupsi Semeru 14 Juli 2026 20:15 WIB, elevasi 3676 m dan kolom 1000 m dari VEN, menghasilkan lima sampel lintasan Open-Meteo Historical Forecast (awal + empat jam), `stale=false`, endpoint 200. Posisi akhir model 113.336755 BT. Arah lintasan model bisa berbeda dari arah abu teramati MAGMA; keduanya diberi label berbeda.
- Browser Chrome headless berhasil menguji klik marker Semeru, memilih tanggal 14 Juli 2026, menekan Demo Erupsi, dan melihat lintasan angin serta slider pada peta. Uji lain memilih marker M, membuka riwayat, menekan Demo Gempa, lalu membuka gempa BMKG Bener Meriah dari Info Terkini dan melihat marker MMI. Uji Cianjur melalui riwayat regional Tangkuban Parahu 2022 memperlihatkan 12 kontur MMI USGS pada MapLibre dan presenter membacakan gempa terpilih. Screenshot hasil uji tersimpan di folder temp lokal, di luar paket pengumpulan.
- Server Next.js lokal sempat macet saat headless Chrome pertama berjalan. Proses dev yang macet dimulai ulang dengan batas heap Node 1024 MB; halaman kembali HTTP 200 dan seluruh skenario klik lulus. Default URL backend frontend diarahkan ke `127.0.0.1` karena `localhost` pada mesin ini kadang tidak tersambung ke listener IPv4.

Sumber: [MAGMA Indonesia, PVMBG](https://magma.esdm.go.id/), [BMKG Data Gempa](https://www.bmkg.go.id/data/gempa-bumi), [USGS FDSN](https://earthquake.usgs.gov/fdsnws/event/1/), [USGS ShakeMap](https://ghsc.code-pages.usgs.gov/esi/shakemap/docs2020/manual4_0/ug_products.html), [Open-Meteo Historical Forecast](https://open-meteo.com/en/docs/historical-forecast-api), [dataset kabupaten/kota](https://github.com/AlfianAliM/Indonesia-GeoJSON).

SuaraBumi merupakan data rekomendasi saja, bukan kanal peringatan resmi PVMBG/BMKG. Jangan tampilkan data cache `stale: true` sebagai informasi terkini. Sebelum pengumpulan, keluarkan Postman Collection JSON, `.env`, SQLite state/token/cache, dan log dari ZIP.

Audit UI peta: ringkasan kejadian dipindah ke bawah navbar agar tidak menutup kontrol aksesibilitas/suara/legenda di kiri bawah. CTA sidebar mengarahkan pengguna ke riwayat dan tombol visualisasi kejadian. Visualisasi kejadian tetap memakai garis lintasan angin, kontur MMI USGS, atau marker wilayah BMKG sesuai data yang tersedia.

Pemeriksaan `python backend/check_submission.py` pada direktori kerja saat ini sengaja gagal karena `backend/.env`, ekspor Postman Collection, dan `backend/.state/magma.sqlite3` masih dipakai untuk pengembangan lokal. Ketiganya diabaikan Git, tetapi harus dikeluarkan dari arsip final. Jalankan `python backend/check_submission.py --archive <nama-arsip.zip>` sebelum menyerahkan ZIP.
